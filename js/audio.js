/* Music manager — configurable audio source with graceful
   fallbacks. Music only ever starts after a user gesture.
   Default source: assets/audio/snowman.mp3 (user-supplied).
   The visitor can also pick a file from their own device.
   ============================================================ */
(function () {
  'use strict';

  var DEFAULT_SRC = 'assets/audio/snowman.mp3';
  var TARGET_VOLUME = 0.8;
  // If the browser never reports back on the default file (no error, no canplay),
  // stop waiting for it after this long so the visitor is told, not left in silence.
  var LOAD_TIMEOUT_MS = 12000;
  // The fade's safety net treats animation frames as stalled when none arrive
  // for twice this interval.
  var STUCK_FADE_MS = 150;

  var audio = new Audio();
  // The journey is timed to one pass of the track. Looping would make the
  // story clock jump backwards when the song ends.
  audio.loop = false;
  audio.preload = 'auto';
  audio.volume = 0;

  var hasTrack = false;
  var muted = false;
  var usingDefault = true;
  var objectUrl = null;
  var loadTimer = null;
  var reportedMissing = false;

  var listeners = { ready: [], missing: [], error: [], timeupdate: [], seeked: [], ended: [], durationchange: [] };

  function on(event, fn) {
    if (listeners[event] && typeof fn === 'function') listeners[event].push(fn);
  }

  function emit(event, value) {
    var list = listeners[event] || [];
    for (var i = 0; i < list.length; i++) {
      try { list[i](value); } catch (e) { /* never break playback */ }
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
    return hasTrack && !audio.paused && !audio.ended;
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
    audio.volume = to;
  }

  function fadeToVolume(target, durationMs) {
    stopFade();
    var duration = Math.max(1, durationMs);
    var usesFrames = typeof requestAnimationFrame === 'function';
    fadeState = { from: audio.volume, to: target, start: performance.now(), duration: duration, framesSeen: 0 };
    var step = function (now) {
      if (!fadeState) return;
      fadeState.framesSeen += 1;
      var t = Math.min(1, (now - fadeState.start) / fadeState.duration);
      // Gentle ease-out curve.
      var eased = 1 - Math.pow(1 - t, 2);
      audio.volume = fadeState.from + (fadeState.to - fadeState.from) * eased;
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

  // Attempt playback. Must be called from (or after) a user gesture.
  function play() {
    if (!hasTrack) return false;
    var source = sourceName();
    var p;
    try {
      p = audio.play();
    } catch (e) {
      emit('error', source);
      return false;
    }
    if (p && typeof p.catch === 'function') {
      p.catch(function () {
        // Autoplay policies or device issues: stay silent, no crash.
        emit('error', source);
      });
    }
    fadeToVolume(desiredVolume(), 2500);
    return true;
  }

  function pause() {
    if (!audio.paused) audio.pause();
  }

  function resume() {
    if (hasTrack && audio.paused) {
      var source = sourceName();
      var p;
      try {
        p = audio.play();
      } catch (e) {
        emit('error', source);
        return;
      }
      if (p && typeof p.catch === 'function') {
        p.catch(function () { emit('error', source); });
      }
      fadeToVolume(desiredVolume(), 1200);
    }
  }

  function setMuted(m) {
    muted = !!m;
    if (!audio.paused && hasTrack) {
      fadeToVolume(desiredVolume(), 600);
    } else {
      stopFade();
      audio.volume = desiredVolume();
    }
  }

  function isMuted() { return muted; }

  function clearLoadTimer() {
    if (loadTimer !== null) clearTimeout(loadTimer);
    loadTimer = null;
  }

  function reportMissing() {
    hasTrack = false;
    clearLoadTimer();
    if (!reportedMissing) {
      reportedMissing = true;
      emit('missing', sourceName());
    }
  }

  function setSourceFromFile(file) {
    if (!file) return null;
    var previous = objectUrl;
    objectUrl = URL.createObjectURL(file);
    usingDefault = false;
    hasTrack = false;
    reportedMissing = false;
    clearLoadTimer();
    stopFade();
    audio.pause();
    try { audio.currentTime = 0; } catch (e) { /* metadata may not be available yet */ }
    audio.volume = 0;
    audio.src = objectUrl;
    if (previous) {
      try { URL.revokeObjectURL(previous); } catch (e) { /* already released */ }
    }
    audio.load();
    return objectUrl;
  }

  function trackReady() { return hasTrack; }

  audio.addEventListener('canplay', function () {
    clearLoadTimer();
    if (!hasTrack) {
      hasTrack = true;
      reportedMissing = false;
      emit('ready', sourceName());
    }
  });

  audio.addEventListener('error', function () {
    clearLoadTimer();
    hasTrack = false;
    if (usingDefault && !objectUrl) {
      reportMissing();
    } else {
      emit('error', sourceName());
    }
  });

  audio.addEventListener('timeupdate', function () {
    emit('timeupdate', getCurrentTime());
  });
  audio.addEventListener('seeked', function () {
    emit('seeked', getCurrentTime());
  });
  audio.addEventListener('durationchange', function () {
    emit('durationchange', getDuration());
  });
  audio.addEventListener('ended', function () {
    emit('ended', sourceName());
  });

  // Begin watching the default asset.
  audio.src = DEFAULT_SRC;
  loadTimer = setTimeout(function () {
    if (usingDefault && !hasTrack) reportMissing();
  }, LOAD_TIMEOUT_MS);

  window.Music = {
    on: on,
    play: play,
    pause: pause,
    resume: resume,
    setMuted: setMuted,
    isMuted: isMuted,
    setSourceFromFile: setSourceFromFile,
    trackReady: trackReady,
    getCurrentTime: getCurrentTime,
    getDuration: getDuration,
    isPlaying: isPlaying,
    hasEnded: hasEnded,
    seek: seek
  };
})();
