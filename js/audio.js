/* Music manager — configurable audio source with graceful
   fallbacks. Music only ever starts after a user gesture.
   Default source: assets/audio/snowman.mp3 (user-supplied).
   The visitor can also pick a file from their own device.
   ============================================================ */
(function () {
  'use strict';

  var DEFAULT_SRC = 'assets/audio/snowman.mp3';
  var INTRO_SRC = 'assets/audio/birds-chirp.wav';
  var TARGET_VOLUME = 0.8;
  var INTRO_FALLBACK_MS = 1800;
  // If the browser never reports back on the default file (no error, no canplay),
  // stop waiting for it after this long so the visitor is told, not left in silence.
  var LOAD_TIMEOUT_MS = 12000;
  var FILE_LOAD_TIMEOUT_MS = 20000;
  // The fade's safety net treats animation frames as stalled when none arrive
  // for twice this interval.
  var STUCK_FADE_MS = 150;

  var audio = new Audio();
  var introAudio = new Audio();
  var volumeSupported = true;
  var hasTrack = false;
  var loadFailed = false;
  var muted = false;
  var playPending = false;
  var buffering = false;
  var playSource = null;
  var playRequest = 0;
  var introActive = false;
  var introTimer = null;
  var introRequest = 0;
  var introMusicRequested = false;

  function useVolumeFallback(value) {
    // Some Android browsers/WebViews expose volume but ignore or reject
    // writes. In that case never leave the element at its initial zero.
    volumeSupported = false;
    try { audio.muted = muted || value <= 0; } catch (e) { /* use the browser default */ }
  }

  function setVolume(value) {
    if (!volumeSupported) {
      try { audio.muted = muted || value <= 0; } catch (e) { /* use the browser default */ }
      return false;
    }
    try {
      audio.volume = value;
      // A setter can silently do nothing on a mobile WebView.
      if (Math.abs(audio.volume - value) > 0.03) {
        useVolumeFallback(value);
        return false;
      }
      return true;
    } catch (e) {
      useVolumeFallback(value);
      return false;
    }
  }

  // Probe volume support once. If a mobile browser ignores or rejects volume
  // writes, use the standard muted flag and retain the browser's audible level.
  var initialVolume = audio.volume;
  try {
    audio.volume = 0.5;
    volumeSupported = Math.abs(audio.volume - 0.5) <= 0.03;
    audio.volume = initialVolume;
  } catch (e) {
    volumeSupported = false;
  }
  if (volumeSupported) {
    setVolume(0);
    try { audio.muted = false; } catch (e) { /* optional property */ }
  } else {
    try { audio.muted = true; } catch (e) { /* optional property */ }
  }

  // The journey is timed to one pass of the track. Looping would make the
  // story clock jump backwards when the song ends.
  audio.loop = false;
  audio.preload = 'auto';
  introAudio.loop = false;
  introAudio.preload = 'auto';
  try { introAudio.volume = 0.65; } catch (e) { /* use the browser default */ }
  try { introAudio.muted = muted; } catch (e) { /* optional property */ }
  var usingDefault = true;
  var objectUrl = null;
  var loadTimer = null;
  var reportedMissing = false;
  var abandonedSource = false;

  var listeners = { ready: [], missing: [], error: [], blocked: [], playing: [], introstart: [], introend: [], timeupdate: [], seeked: [], ended: [], durationchange: [] };

  function on(event, fn) {
    if (listeners[event] && typeof fn === 'function') listeners[event].push(fn);
  }

  function emit(event, value) {
    var list = listeners[event] || [];
    var args = Array.prototype.slice.call(arguments, 1);
    for (var i = 0; i < list.length; i++) {
      try { list[i].apply(null, args); } catch (e) { /* never break playback */ }
    }
  }

  function finiteNumber(value) {
    return typeof value === 'number' && isFinite(value) ? value : null;
  }

  function sourceName() {
    return objectUrl || DEFAULT_SRC;
  }

  function getCurrentTime() {
    var value = finiteNumber(audio.currentTime);
    return value === null ? 0 : Math.max(0, value);
  }

  function getDuration() {
    if (!hasTrack) return null;
    var value = finiteNumber(audio.duration);
    return value !== null && value > 0 ? value : null;
  }

  function isPlaying() {
    return hasTrack && !buffering && !audio.paused && !audio.ended;
  }

  function hasEnded() {
    return hasTrack && !!audio.ended;
  }

  function seek(seconds) {
    if (!hasTrack) return false;
    var duration = getDuration();
    var target = finiteNumber(seconds);
    if (target === null) return false;
    target = Math.max(0, duration === null ? target : Math.min(target, duration));
    try {
      audio.currentTime = target;
      return true;
    } catch (e) {
      return false;
    }
  }

  function desiredVolume() {
    return muted ? 0 : TARGET_VOLUME;
  }

  /* Volume fade. Driven by requestAnimationFrame while it is running smoothly,
     with a timer as a safety net: some browsers and webviews slow down or stop
     animation frames, and a fade must never leave the music silent or stuck.
     "Stuck" means frames have stopped firing altogether. */
  var fadeRaf = null;
  var fadeTimer = null;
  var fadeState = null;

  function stopFade() {
    if (fadeRaf !== null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(fadeRaf);
    if (fadeTimer !== null) clearTimeout(fadeTimer);
    fadeRaf = null;
    fadeTimer = null;
    fadeState = null;
  }

  function endFade() {
    if (!fadeState) return;
    var to = fadeState.to;
    stopFade();
    setVolume(to);
  }

  function fadeToVolume(target, durationMs) {
    stopFade();
    try { audio.muted = muted; } catch (e) { /* optional property */ }
    if (!volumeSupported) {
      // There is no usable volume slider on this browser. Mute/unmute is the
      // reliable Android fallback; in particular, do not get stuck at zero.
      useVolumeFallback(target);
      return;
    }
    var duration = Math.max(1, durationMs);
    var usesFrames = typeof requestAnimationFrame === 'function';
    fadeState = { from: audio.volume, to: target, start: performance.now(), duration: duration, framesSeen: 0 };
    var step = function (now) {
      if (!fadeState) return;
      fadeState.framesSeen += 1;
      var t = Math.min(1, (now - fadeState.start) / fadeState.duration);
      // Gentle ease-out curve.
      var eased = 1 - Math.pow(1 - t, 2);
      var nextVolume = fadeState.from + (fadeState.to - fadeState.from) * eased;
      if (!setVolume(nextVolume)) {
        endFade();
        return;
      }
      if (t < 1 && typeof requestAnimationFrame === 'function') {
        fadeRaf = requestAnimationFrame(step);
      } else {
        endFade();
      }
    };
    // Safety net: checks that frames are still arriving. If none arrive for a
    // full interval, it finishes the fade itself so the music is never stuck.
    var net = function () {
      if (!fadeState) return;
      var quiet = STUCK_FADE_MS * 2;
      var framesAlive = fadeState.framesSeen > 0;
      if (framesAlive && performance.now() - fadeState.start < fadeState.duration + quiet) {
        fadeState.framesSeen = 0;
        fadeTimer = setTimeout(net, quiet);
      } else {
        endFade();
      }
    };
    if (usesFrames) {
      fadeRaf = requestAnimationFrame(step);
      fadeTimer = setTimeout(net, STUCK_FADE_MS * 2);
    } else {
      fadeTimer = setTimeout(endFade, duration);
    }
  }

  function clearPlayRequest(request) {
    if (request !== playRequest) return;
    playPending = false;
    playSource = null;
  }

  function playFailed(source, request, error) {
    if (request !== playRequest || source !== sourceName()) return;
    playPending = false;
    playSource = null;
    // A rejected promise is not a damaged audio file. Android commonly
    // reports NotAllowedError when playback was requested too late; keep the
    // selected source so a later explicit tap can retry it.
    if (error && error.name === 'NotAllowedError') {
      emit('blocked', source, error);
    } else if (error && error.name === 'AbortError') {
      // Expected when pause() or a replacement invalidates this request.
    } else if (!objectUrl) {
      // The default asset failed while Start was waiting for it. Use the
      // same graceful missing-music path as the media error event.
      reportMissing();
    } else {
      emit('error', source, error);
    }
  }

  function attemptPlay(allowLoading, fadeDuration, force, silent) {
    var source = sourceName();
    if (introActive && !silent) return true;
    if (!force && playPending && playSource === source) return true;
    // Normally play() waits for canplay. A Start/file-picker gesture may also
    // call play() while the source is still loading: Android then keeps the
    // gesture's authorization while the media element buffers.
    if (!hasTrack && !(allowLoading && audio.src && !loadFailed)) return false;
    var request = ++playRequest;
    playPending = true;
    playSource = source;
    if (silent) {
      // Authorize playback in the Start gesture, but keep the song silent
      // until the bird intro has finished. Reset while paused, before play(),
      // so the later chirp handoff never has to seek a playing element.
      stopFade();
      try { audio.currentTime = 0; } catch (e) { /* metadata may not be ready */ }
      setVolume(0);
      try { audio.muted = true; } catch (e) { /* optional property */ }
    } else {
      try { audio.muted = muted; } catch (e) { /* optional property */ }
    }
    var p;
    try {
      p = audio.play();
    } catch (e) {
      playFailed(source, request, e);
      return false;
    }
    if (p && typeof p.then === 'function') {
      p.then(function () { clearPlayRequest(request); }, function (error) {
        playFailed(source, request, error);
      });
    } else if (p && typeof p.catch === 'function') {
      p.catch(function (error) { playFailed(source, request, error); });
    } else {
      // Older browsers do not return a promise. The playing event clears this
      // flag if necessary; do not leave a permanent pending lock behind.
      playPending = false;
      playSource = null;
    }
    if (!silent) {
      if (fadeDuration > 0) {
        fadeToVolume(desiredVolume(), fadeDuration);
      } else {
        // The intro handoff must never depend on animation frames or a second
        // gesture. Restore the audible level immediately.
        stopFade();
        setVolume(desiredVolume());
        try { audio.muted = muted; } catch (e) { /* optional property */ }
      }
    }
    return true;
  }

  function play(allowLoading) {
    return attemptPlay(!!allowLoading, 2500, false);
  }

  function playFromGesture() {
    // Force a fresh request on an explicit tap, including when a previous
    // loading request is still pending. No playback is initiated here unless
    // the controller has already authorized audio with Start.
    return attemptPlay(true, 2500, true);
  }

  function stopIntro() {
    introRequest += 1;
    introActive = false;
    introMusicRequested = false;
    if (introTimer !== null) clearTimeout(introTimer);
    introTimer = null;
    if (introAudio && !introAudio.paused) introAudio.pause();
  }

  function finishIntro() {
    if (!introActive) return;
    introActive = false;
    introRequest += 1;
    if (introTimer !== null) clearTimeout(introTimer);
    introTimer = null;
    if (!introAudio.paused) introAudio.pause();
    if (introMusicRequested) {
      // The song was authorized in the Start gesture and has been advancing
      // silently during the chirp. Do not seek or call play() again here:
      // mobile browsers can reject a non-gesture play() and leave silence.
      stopFade();
      if (audio.paused && !playPending) {
        // Only retry from the beginning if the original request actually
        // paused or failed. A buffering request is still alive and must not
        // be aborted by a seek.
        try { audio.currentTime = 0; } catch (e) { /* metadata may not be ready */ }
        attemptPlay(true, 0, true, false);
      } else {
        // A playing or buffering element only needs its audible level restored.
        setVolume(desiredVolume());
        try { audio.muted = muted; } catch (e) { /* optional property */ }
      }
    }
    introMusicRequested = false;
    emit('introend');
  }

  function playIntroFromGesture() {
    stopIntro();
    introActive = true;
    var request = ++introRequest;
    introMusicRequested = attemptPlay(true, 0, true, true);
    introTimer = setTimeout(function () {
      if (request === introRequest) finishIntro();
    }, INTRO_FALLBACK_MS);
    try {
      introAudio.currentTime = 0;
      introAudio.muted = muted;
      introAudio._introRequest = request;
      var p = introAudio.play();
      if (p && typeof p.catch === 'function') {
        p.catch(function () {
          // A missing or blocked chirp should never prevent the story starting.
          if (request === introRequest) setTimeout(finishIntro, 0);
        });
      }
    } catch (e) {
      if (request === introRequest) setTimeout(finishIntro, 0);
    }
    emit('introstart');
    return introMusicRequested;
  }

  function pause() {
    playRequest += 1;
    playPending = false;
    playSource = null;
    buffering = false;
    if (!audio.paused) audio.pause();
  }

  function resume() {
    if (hasTrack && audio.paused) attemptPlay(false, 1200, true);
  }

  function setMuted(m) {
    muted = !!m;
    try { introAudio.muted = muted; } catch (e) { /* optional property */ }
    if (introActive) {
      // Keep the song silent during the pre-roll even if the visitor changes
      // the sound setting while the chirp is playing.
      stopFade();
      setVolume(0);
      try { audio.muted = true; } catch (e) { /* optional property */ }
    } else if (!audio.paused && hasTrack) {
      fadeToVolume(desiredVolume(), 600);
    } else {
      stopFade();
      setVolume(desiredVolume());
    }
  }

  function isMuted() { return muted; }

  function clearLoadTimer() {
    if (loadTimer !== null) clearTimeout(loadTimer);
    loadTimer = null;
  }

  function reportMissing() {
    hasTrack = false;
    loadFailed = true;
    playRequest += 1;
    playPending = false;
    playSource = null;
    clearLoadTimer();
    if (!reportedMissing) {
      reportedMissing = true;
      emit('missing', sourceName());
    }
  }

  function setSourceFromFile(file) {
    if (!file) return null;
    stopIntro();
    var previous = objectUrl;
    objectUrl = URL.createObjectURL(file);
    usingDefault = false;
    hasTrack = false;
    buffering = false;
    abandonedSource = false;
    loadFailed = false;
    reportedMissing = false;
    clearLoadTimer();
    stopFade();
    playRequest += 1;
    playPending = false;
    playSource = null;
    audio.pause();
    try { audio.currentTime = 0; } catch (e) { /* metadata may not be available yet */ }
    setVolume(0);
    audio.src = objectUrl;
    if (previous) {
      try { URL.revokeObjectURL(previous); } catch (e) { /* already released */ }
    }
    audio.load();
    // Some media providers never send either canplay or error. Release the
    // story clock if a selected file stops responding during loading.
    var selectedUrl = objectUrl;
    if (!hasTrack) loadTimer = setTimeout(function () {
      if (objectUrl !== selectedUrl || hasTrack) return;
      abandonedSource = true;
      loadFailed = true;
      pause();
      clearLoadTimer();
      emit('error', selectedUrl);
    }, FILE_LOAD_TIMEOUT_MS);
    return objectUrl;
  }

  function trackReady() { return hasTrack; }

  audio.addEventListener('canplay', function () {
    if (abandonedSource) return;
    clearLoadTimer();
    loadFailed = false;
    if (!hasTrack) {
      hasTrack = true;
      reportedMissing = false;
      emit('ready', sourceName());
    }
  });

  audio.addEventListener('playing', function () {
    buffering = false;
    if (!playSource || playSource === sourceName()) {
      playPending = false;
      playSource = null;
    }
    emit('playing', sourceName());
  });

  // A media element can remain unpaused while waiting for more data.
  // Let the story clock use its fallback until playback actually resumes.
  audio.addEventListener('waiting', function () {
    if (!audio.paused && !audio.ended) buffering = true;
  });

  audio.addEventListener('pause', function () {
    buffering = false;
  });

  audio.addEventListener('error', function () {
    if (abandonedSource) return;
    clearLoadTimer();
    hasTrack = false;
    buffering = false;
    loadFailed = true;
    playRequest += 1;
    playPending = false;
    playSource = null;
    if (usingDefault && !objectUrl) {
      reportMissing();
    } else {
      emit('error', sourceName());
    }
  });

  introAudio.addEventListener('ended', function () {
    if (introActive && introAudio._introRequest === introRequest) finishIntro();
  });
  introAudio.addEventListener('error', function () {
    if (introActive && introAudio._introRequest === introRequest) {
      // The story must still begin if the small effect cannot be decoded.
      setTimeout(finishIntro, 0);
    }
  });

  audio.addEventListener('timeupdate', function () {
    emit('timeupdate', getCurrentTime());
  });
  audio.addEventListener('seeked', function () {
    emit('seeked', getCurrentTime());
  });
  audio.addEventListener('durationchange', function () {
    // Tag metadata events with their source too, so a delayed event from an
    // older file cannot rebase a replacement that is still loading.
    emit('durationchange', sourceName());
  });
  audio.addEventListener('ended', function () {
    emit('ended', sourceName());
  });

  // Begin watching the default asset and the tiny local intro effect. Neither
  // element is played until the visitor explicitly presses Start.
  audio.src = DEFAULT_SRC;
  introAudio.src = INTRO_SRC;
  loadTimer = setTimeout(function () {
    if (usingDefault && !hasTrack) reportMissing();
  }, LOAD_TIMEOUT_MS);

  window.Music = {
    on: on,
    play: play,
    playFromGesture: playFromGesture,
    playIntroFromGesture: playIntroFromGesture,
    stopIntro: stopIntro,
    pause: pause,
    resume: resume,
    setMuted: setMuted,
    isMuted: isMuted,
    setSourceFromFile: setSourceFromFile,
    trackReady: trackReady,
    isPlayPending: function () { return playPending && playSource === sourceName(); },
    getCurrentTime: getCurrentTime,
    getDuration: getDuration,
    isPlaying: isPlaying,
    hasEnded: hasEnded,
    seek: seek
  };
})();
