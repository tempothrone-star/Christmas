/* ============================================================
   Snowfall engine — lightweight Canvas snow.
   DPR-aware (capped), area-based particle budget, pausable,
   supports a temporary "burst" for the finale, and a static
   mode for prefers-reduced-motion.
   ============================================================ */
(function () {
  'use strict';

  var canvas = null;
  var ctx = null;
  var flakes = [];
  var burstFlakes = [];
  var rafId = null;
  var running = false;
  var W = 0;
  var H = 0;
  var lastTime = 0;
  var windTime = 0;
  var reducedMotion = false;
  var burstUntil = 0;
  // Touch devices get a smaller drawing surface and a 30 fps snowfall budget.
  var touchDisplay = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  var lastDraw = 0;
  // Some embedded webviews have no requestAnimationFrame. Without it the snow
  // simply stays still (and visible) instead of stopping the whole experience.
  var canAnimate = typeof requestAnimationFrame === 'function';

  function baseCount() {
    var n = Math.floor((W * H) / 4500);
    if (n < 40) n = 40;
    if (n > (touchDisplay ? 90 : 180)) n = touchDisplay ? 90 : 180;
    return n;
  }

  function makeFlake(seedY) {
    // Depth controls size, speed and brightness together.
    var depth = Math.random();
    return {
      x: Math.random() * W,
      y: seedY ? Math.random() * H : -12,
      r: 0.7 + depth * 2.3,
      speed: 18 + depth * 48, // px per second
      swayPhase: Math.random() * Math.PI * 2,
      swaySpeed: 0.4 + Math.random() * 0.9,
      swayAmp: 12 + Math.random() * 26,
      opacity: 0.3 + depth * 0.6,
      drift: 0.35 + depth * 0.65
    };
  }

  function resize() {
    if (!canvas) return;
    var dpr = Math.min(window.devicePixelRatio || 1, touchDisplay ? 1.5 : 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var target = baseCount();
    while (flakes.length < target) flakes.push(makeFlake(true));
    if (flakes.length > target) flakes.length = target;
    if (reducedMotion || !canAnimate) drawStatic();
  }

  function drawStatic() {
    if (!ctx) return;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#ffffff';
    for (var i = 0; i < flakes.length; i++) {
      var f = flakes[i];
      ctx.globalAlpha = f.opacity;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function frame(now) {
    if (!running) return;
    if (touchDisplay && now - lastDraw < 32) {
      rafId = requestAnimationFrame(frame);
      return;
    }
    lastDraw = now;
    var dt = Math.max(0, Math.min((now - lastTime) / 1000, 0.08));
    lastTime = now;
    windTime += dt;
    var wind = Math.sin(windTime * 0.55) * 15 + Math.sin(windTime * 0.21) * 9;

    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#ffffff';

    var i, f;
    for (i = 0; i < flakes.length; i++) {
      f = flakes[i];
      f.swayPhase += f.swaySpeed * dt;
      f.y += f.speed * dt;
      f.x += wind * f.drift * dt;
      if (f.x < -40) f.x = W + 40;
      if (f.x > W + 40) f.x = -40;
      if (f.y > H + 12) {
        f.y = -12;
        f.x = Math.random() * W;
      }
      var x = f.x + Math.sin(f.swayPhase) * f.swayAmp * 0.4;
      ctx.globalAlpha = f.opacity;
      ctx.beginPath();
      ctx.arc(x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Finale burst flakes fade out after their lifetime.
    if (burstFlakes.length) {
      for (i = burstFlakes.length - 1; i >= 0; i--) {
        f = burstFlakes[i];
        f.life -= dt;
        if (f.life <= 0) {
          burstFlakes.splice(i, 1);
          continue;
        }
        f.swayPhase += f.swaySpeed * dt;
        f.y += f.speed * dt;
        if (f.y > H + 12) f.y = -12;
        ctx.globalAlpha = f.opacity * Math.min(1, f.life);
        ctx.beginPath();
        ctx.arc(f.x + Math.sin(f.swayPhase) * f.swayAmp * 0.4, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.globalAlpha = 1;
    rafId = requestAnimationFrame(frame);
  }

  function start() {
    if (running || reducedMotion || !canAnimate || !ctx) return;
    running = true;
    lastDraw = 0;
    lastTime = performance.now();
    rafId = requestAnimationFrame(frame);
  }

  function stop() {
    running = false;
    if (rafId !== null) cancelAnimationFrame(rafId);
    rafId = null;
  }

  function burst() {
    var now = performance.now();
    if (now < burstUntil) return;
    burstUntil = now + 4500;
    for (var i = 0; i < 70; i++) {
      var f = makeFlake(false);
      f.life = 3.5 + Math.random() * 1.5;
      f.speed *= 1.5;
      burstFlakes.push(f);
    }
    if (!running && !reducedMotion) start();
  }

  function setReducedMotion(on) {
    reducedMotion = on;
    if (on || !canAnimate) {
      stop();
      drawStatic();
    }
  }

  function init(el) {
    canvas = el;
    ctx = canvas && typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
    if (!ctx) {
      canAnimate = false;
      return;
    }
    resize();
    var resizeTimer = null;
    function scheduleResize() {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(resize, 120);
    }
    // Android fires resize for address-bar changes and orientation changes;
    // visualViewport also covers browsers that report those separately.
    window.addEventListener('resize', scheduleResize);
    window.addEventListener('orientationchange', scheduleResize);
    window.addEventListener('pageshow', scheduleResize);
    if (window.visualViewport && typeof window.visualViewport.addEventListener === 'function') {
      window.visualViewport.addEventListener('resize', scheduleResize);
    }
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        stop();
      } else if (!reducedMotion && !document.body.classList.contains('paused')) {
        start();
      }
    });
  }

  window.Snow = {
    init: init,
    start: start,
    stop: stop,
    burst: burst,
    setReducedMotion: setReducedMotion
  };
})();
