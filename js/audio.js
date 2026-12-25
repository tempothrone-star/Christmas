/* ============================================================
   Music manager — configurable audio source with graceful
   fallbacks. Music only ever starts after a user gesture.
   Default source: assets/audio/snowman.mp3 (user-supplied).
   The visitor can also pick a file from their own device.
   ============================================================ */
(function () {
  'use strict';

  var DEFAULT_SRC = 'assets/audio/snowman.mp3';
  var TARGET_VOLUME = 0.8;

  var audio = new Audio();
  audio.loop = true;
  audio.preload = 'auto';
  audio.volume = 0;

  var hasTrack = false;
  var muted = false;
  var usingDefault = true;
  var objectUrl = null;
  var fadeRaf = null;
  var fadeFrom = 0;
  var fadeTo = 0;
  var fadeStart = 0;
  var fadeDuration = 0;

  var listeners = { ready: [], missing: [], error: [] };

  function on(event, fn) {
    if (listeners[event]) listeners[event].push(fn);
  }

  function emit(event) {
    var list = listeners[event] || [];
    for (var i = 0; i < list.length; i++) {
      try { list[i](); } catch (e) { /* never break playback */ }
    }
  }

  function fadeToVolume(target, durationMs) {
    if (fadeRaf !== null) cancelAnimationFrame(fadeRaf);
    fadeFrom = audio.volume;
    fadeTo = target;
    fadeDuration = Math.max(1, durationMs);
    fadeStart = performance.now();
    var step = function (now) {
      var t = Math.min(1, (now - fadeStart) / fadeDuration);
      // Gentle ease-out curve.
      var eased = 1 - Math.pow(1 - t, 2);
      audio.volume = fadeFrom + (fadeTo - fadeFrom) * eased;
      if (t < 1) {
        fadeRaf = requestAnimationFrame(step);
      } else {
        fadeRaf = null;
        audio.volume = fadeTo;
      }
    };
    fadeRaf = requestAnimationFrame(step);
  }

  function desiredVolume() {
    return muted ? 0 : TARGET_VOLUME;
  }

  // Attempt playback. Must be called from (or after) a user gesture.
  function play() {
    if (!hasTrack) return false;
    var p = audio.play();
    if (p && typeof p.catch === 'function') {
      p.catch(function () {
        // Autoplay policies or device issues: stay silent, no crash.
        emit('error');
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
      var p = audio.play();
      if (p && typeof p.catch === 'function') p.catch(function () {});
      fadeToVolume(desiredVolume(), 1200);
    }
  }

  function setMuted(m) {
    muted = !!m;
    if (!audio.paused && hasTrack) {
      fadeToVolume(desiredVolume(), 600);
    } else {
      audio.volume = desiredVolume();
    }
  }

  function isMuted() { return muted; }

  function setSourceFromFile(file) {
    if (!file) return;
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = URL.createObjectURL(file);
    usingDefault = false;
    hasTrack = false;
    audio.src = objectUrl;
    audio.load();
  }

  function trackReady() { return hasTrack; }

  audio.addEventListener('canplay', function () {
    if (!hasTrack) {
      hasTrack = true;
      emit('ready');
    }
  });

  audio.addEventListener('error', function () {
    if (usingDefault && !objectUrl) {
      hasTrack = false;
      emit('missing');
    } else {
      hasTrack = false;
      emit('error');
    }
  }, true);

  // Begin watching the default asset.
  audio.src = DEFAULT_SRC;

  window.Music = {
    on: on,
    play: play,
    pause: pause,
    resume: resume,
    setMuted: setMuted,
    isMuted: isMuted,
    setSourceFromFile: setSourceFromFile,
    trackReady: trackReady
  };
})();
