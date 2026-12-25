/* ============================================================
   A Little Christmas Journey — experience controller.
   Scene engine, story beats, celebration sequence, greeting
   reveal, controls, keyboard support, PWA registration.
   ============================================================ */
(function () {
  'use strict';

  /* ---------- Pausable scheduler ---------- */
  function Scheduler() {
    this.timers = new Map();
    this.paused = false;
    this.nextId = 1;
  }
  Scheduler.prototype.after = function (ms, fn) {
    var id = this.nextId++;
    var self = this;
    var t = { fn: fn, remaining: ms, startedAt: Date.now(), handle: null };
    if (!this.paused) {
      t.handle = setTimeout(function () {
        self.timers.delete(id);
        fn();
      }, ms);
    }
    this.timers.set(id, t);
    return id;
  };
  Scheduler.prototype.clear = function (id) {
    var t = this.timers.get(id);
    if (t) {
      if (t.handle !== null) clearTimeout(t.handle);
      this.timers.delete(id);
    }
  };
  Scheduler.prototype.clearAll = function () {
    var ids = Array.from(this.timers.keys());
    for (var i = 0; i < ids.length; i++) this.clear(ids[i]);
  };
  Scheduler.prototype.pause = function () {
    if (this.paused) return;
    this.paused = true;
    var now = Date.now();
    this.timers.forEach(function (t) {
      if (t.handle !== null) {
        clearTimeout(t.handle);
        t.handle = null;
        t.remaining -= now - t.startedAt;
        if (t.remaining < 0) t.remaining = 0;
      }
    });
  };
  Scheduler.prototype.resume = function () {
    if (!this.paused) return;
    this.paused = false;
    var now = Date.now();
    var self = this;
    this.timers.forEach(function (t, id) {
      t.startedAt = now;
      t.handle = setTimeout(function () {
        self.timers.delete(id);
        t.fn();
      }, t.remaining);
    });
  };

  var scheduler = new Scheduler();

  /* ---------- Environment ---------- */
  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Element cache ---------- */
  function $(id) { return document.getElementById(id); }
  var scenes = Array.prototype.slice.call(document.querySelectorAll('.scene'));
  var sceneNames = [
    'The Arrival',
    'The Christmas Story',
    'The Magical Winter Train',
    'The Christmas Celebration',
    'The Final Greeting'
  ];
  var caption = $('caption');
  var captionText = $('caption-text');
  var cta = $('cta');
  var toast = $('toast');
  var dots = Array.prototype.slice.call(document.querySelectorAll('.dot'));
  var sceneStatus = $('scene-status');
  var restTitle = $('rest-title');
  var btnBegin = $('btn-begin');
  var btnSound = $('btn-sound');
  var btnMusic = $('btn-music');
  var btnPause = $('btn-pause');
  var btnSkip = $('btn-skip');
  var fileInput = $('music-file');
  var musicNote = $('music-note');
  var stage = $('stage');
  var tapHint = $('tap-hint');
  var scene2 = $('scene-2');
  var scene3 = $('scene-3');
  var scene4 = $('scene-4');
  var finale = $('finale');
  var greetLines = Array.prototype.slice.call(document.querySelectorAll('[data-greet]'));

  var charFox = $('char-fox');
  var charSnowman = $('char-snowman');
  var charBird = $('char-bird');
  var charTraveller = $('char-traveller');
  var charLantern = $('char-lantern');
  var charBunny = $('char-bunny');
  var charOwl = $('char-owl');

  var current = 0;
  var started = false;
  var paused = false;
  var autoPaused = false;
  var beatIndex = -1;
  var greetIndex = 0;
  var ctaCallback = null;
  var toastTimer = null;

  /* ---------- Helpers ---------- */
  function showCaption(text) {
    captionText.textContent = text;
    caption.classList.add('show');
    caption.classList.remove('swap', 'rest');
    void caption.offsetWidth; // restart animation
    caption.classList.add('swap');
  }
  function hideCaption() {
    caption.classList.remove('show');
  }
  function showCTA(label, cb) {
    cta.textContent = label;
    ctaCallback = cb;
    cta.hidden = false;
    // Keep the last line of the story on screen, lifted above the button.
    if (captionText.textContent) caption.classList.add('rest');
    if (restTitle && restTitle.textContent) restTitle.classList.add('show');
  }
  function hideCTA() {
    cta.hidden = true;
    ctaCallback = null;
    caption.classList.remove('rest');
    if (restTitle) restTitle.classList.remove('show');
  }
  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toast.classList.remove('show');
    }, 4000);
  }
  function updateProgress(i) {
    dots.forEach(function (d, j) {
      d.classList.toggle('active', j === i);
      d.classList.toggle('done', j < i);
    });
    sceneStatus.textContent = 'Scene ' + (i + 1) + ' of 5: ' + sceneNames[i];
  }

  /* ---------- Stars ---------- */
  function buildStars() {
    var NS = 'http://www.w3.org/2000/svg';
    document.querySelectorAll('.stars').forEach(function (group) {
      var count = parseInt(group.getAttribute('data-stars') || '50', 10);
      var svg = group.ownerSVGElement;
      var vb = svg && svg.viewBox ? svg.viewBox.baseVal : null;
      var w = vb && vb.width ? vb.width : 1200;
      var h = vb && vb.height ? vb.height : 675;
      for (var i = 0; i < count; i++) {
        var c = document.createElementNS(NS, 'circle');
        c.setAttribute('cx', (Math.random() * w).toFixed(1));
        c.setAttribute('cy', (Math.random() * h * 0.62).toFixed(1));
        c.setAttribute('r', (0.8 + Math.random() * 1.6).toFixed(2));
        c.setAttribute('fill', '#ffffff');
        c.setAttribute('class', 'star');
        c.style.animationDelay = (Math.random() * 3).toFixed(2) + 's';
        group.appendChild(c);
      }
    });
  }

  /* ---------- Scene 2: story beats (~1 min 40 s) ---------- */
  /* Chapter titles shown while a scene waits on its button. */
  var storyChapters = [
    'The dark star', 'The dark star', 'The dark star',
    'A tiny lantern', 'A tiny lantern',
    'The waiting snowman', 'The waiting snowman',
    'A song about home', '“Wait for me!”',
    'The lost traveller', 'The lost traveller',
    'No one walks alone', 'One small light',
    'The light that was shared', 'The village remembers',
    'The meaning of Christmas'
  ];

  var beats = [
    {
      text: 'In a forest wrapped in snow, there lived a little fox named Lumi, who had never seen the village’s great Christmas tree.',
      setup: function () {
        charFox.classList.add('in');
      }
    },
    {
      text: 'Every Christmas Eve its star shone over the forest. But this year, the star had gone dark.',
      setup: function () {}
    },
    {
      text: 'So Lumi set out through the snow, carrying nothing but a question: how does one small fox bring back the light?',
      setup: function () {
        scene2.classList.add('walking');
      }
    },
    {
      text: 'Halfway through the forest, Lumi found a tiny lantern glowing in the snow, left behind by a traveller long ago.',
      setup: function () {
        charLantern.classList.add('in');
        scene2.classList.remove('walking');
      }
    },
    {
      text: 'It was small. It was fragile. But it was warm. And sometimes, that is enough.',
      setup: function () {
        scene2.classList.add('beat-5');
      }
    },
    {
      text: 'Deep in the pines, Lumi met a snowman who had stood watch all winter, hoping that someone would come.',
      setup: function () {
        charSnowman.classList.add('in');
      }
    },
    {
      text: '“The star is dark,” said the snowman. “Will the village still celebrate?” Lumi smiled. “Then we shall bring the light to them.”',
      setup: function () {}
    },
    {
      text: 'A tiny bird landed on the snowman’s hat and sang the sweetest winter song, a song about home.',
      setup: function () {
        charBird.classList.add('in');
      }
    },
    {
      text: 'A little bunny hopped out of the snow. “Wait for me!” For some journeys are better together.',
      setup: function () {
        charBunny.classList.add('in');
      }
    },
    {
      text: 'Then came a traveller who had lost their way, cold, tired, and far from home.',
      setup: function () {
        charTraveller.classList.add('in');
      }
    },
    {
      text: '“I followed a light that kept fading,” the traveller whispered. “I don’t think I’ll make it home for Christmas.”',
      setup: function () {}
    },
    {
      text: 'Lumi held up the lantern. “Then walk with us. No one should walk alone in the dark.”',
      setup: function () {
        charTraveller.classList.add('happy');
        charLantern.classList.add('shared');
        scene2.classList.add('beat-12');
      }
    },
    {
      text: 'So they walked on, the fox, the snowman, the bird, the bunny, and the traveller, sharing one small light.',
      setup: function () {
        scene2.classList.add('walking');
      }
    },
    {
      text: 'The light grew brighter, not because the lantern had changed, but because it was shared. High above, a little owl smiled.',
      setup: function () {
        scene2.classList.remove('walking');
        charOwl.classList.add('in');
        scene2.classList.add('beat-14');
      }
    },
    {
      text: 'From the hill, the village saw the light coming, and remembered that Christmas was never about the star. It was about each other.',
      setup: function () {}
    },
    {
      text: 'Sometimes the smallest light makes the darkest journey brighter. And the greatest gift is simply being there for someone.',
      setup: function () {}
    }
  ];

  function beatDuration(text, last) {
    // Reading pace: a little over 4 words per second, with a comfortable
    // minimum, so every line can be read before the next one arrives.
    var words = text.trim().split(/\s+/).length;
    return Math.max(3500, words * 200 + 850) + (last ? 1200 : 0);
  }
  function showBeat(i) {
    beatIndex = i;
    showCaption(beats[i].text);
    beats[i].setup();
    if (restTitle && storyChapters[i]) restTitle.textContent = storyChapters[i];
    if (!reducedMotion) {
      scheduler.after(beatDuration(beats[i].text, i === beats.length - 1), nextBeat);
    }
  }
  function nextBeat() {
    if (beatIndex < beats.length - 1) {
      showBeat(beatIndex + 1);
    } else {
      goToScene(2);
    }
  }
  function enterStory() {
    showBeat(0);
  }

  /* ---------- Scene 3: train ---------- */
  function enterTrain() {
    scene3.classList.add('running');
    if (restTitle) restTitle.textContent = 'The winter train';
    scheduler.after(1500, function () {
      showCaption('Far away, a winter train raced through the snow — carrying everyone home for Christmas.');
    });
    scheduler.after(6200, function () {
      showCaption('Some journeys are remembered not because of where they take us, but because of the wonder we find along the way.');
    });
    scheduler.after(11000, function () {
      showCTA('Continue', function () { goToScene(3); });
    });
    if (!reducedMotion) {
      scheduler.after(15000, function () { goToScene(3); });
    }
  }

  /* ---------- Scene 4: celebration ---------- */
  function enterCelebration() {
    scene4.classList.add('celebration-on');
    if (restTitle) restTitle.textContent = 'The light comes home';
    var orns = scene4.querySelectorAll('.orn');
    orns.forEach(function (orn, i) {
      scheduler.after(600 + i * 140, function () {
        orn.classList.add('lit');
      });
    });
    scheduler.after(600 + orns.length * 140 + 300, function () {
      var star = scene4.querySelector('.tree-star');
      if (star) star.classList.add('lit');
    });
    scheduler.after(900, function () {
      showCaption('The friends reached the village — and shared their little light with the dark tree.');
    });
    scheduler.after(4600, function () {
      showCaption('And one by one, its branches began to glow… brighter than any star had ever shone.');
    });
    scheduler.after(7900, function () {
      showCaption('No one walked alone, and no light was wasted. That is how Christmas found its way back.');
    });
    scheduler.after(10400, function () {
      showCTA('Continue', function () { goToScene(4); });
    });
    if (!reducedMotion) {
      scheduler.after(13500, function () { goToScene(4); });
    }
  }

  /* ---------- Scene 5: greeting ---------- */
  function splitGreeting() {
    greetLines.forEach(function (line) {
      var words = line.textContent.trim().split(/\s+/);
      line.textContent = '';
      words.forEach(function (w, idx) {
        var span = document.createElement('span');
        span.textContent = w;
        span.style.transitionDelay = (idx * 40) + 'ms';
        line.appendChild(span);
        line.appendChild(document.createTextNode(' '));
      });
    });
  }
  function revealNextLine() {
    if (greetIndex >= greetLines.length) {
      showFinale();
      return;
    }
    var line = greetLines[greetIndex++];
    line.classList.add('in');
    var words = line.querySelectorAll('span').length;
    scheduler.after(words * 40 + 700, revealNextLine);
  }
  function scrollGreetingToEnd() {
    var el = $('greeting-text');
    if (el && typeof el.scrollTo === 'function') {
      el.scrollTo({ top: el.scrollHeight, behavior: reducedMotion ? 'auto' : 'smooth' });
    }
  }
  function showFinale() {
    finale.classList.add('show');
    scrollGreetingToEnd();
    Snow.burst();
    scheduler.after(1200, function () {
      showCTA('Experience Again', replay);
    });
  }
  function revealAll() {
    scheduler.clearAll();
    greetLines.forEach(function (l) { l.classList.add('instant'); });
    finale.classList.add('show');
    scrollGreetingToEnd();
    Snow.burst();
    showCTA('Experience Again', replay);
  }
  function enterGreeting() {
    greetIndex = 0;
    if (restTitle) restTitle.textContent = 'A wish for you';
    scheduler.after(700, revealNextLine);
  }

  /* ---------- Scene management ---------- */
  function cleanupScene(i) {
    hideCaption();
    hideCTA();
    captionText.textContent = '';
    if (i === 1) {
      beatIndex = -1;
      scene2.classList.remove('beat-5', 'beat-12', 'beat-14', 'walking');
      [charFox, charSnowman, charBird, charTraveller, charLantern, charBunny, charOwl].forEach(function (el) {
        el.classList.remove('in');
      });
      charTraveller.classList.remove('happy');
      charLantern.classList.remove('shared');
    }
    if (i === 2) {
      scene3.classList.remove('running');
    }
    if (i === 3) {
      scene4.classList.remove('celebration-on');
      scene4.querySelectorAll('.orn.lit, .tree-star.lit').forEach(function (el) {
        el.classList.remove('lit');
      });
    }
    if (i === 4) {
      greetLines.forEach(function (l) { l.classList.remove('in', 'instant'); });
      finale.classList.remove('show');
      greetIndex = 0;
    }
  }

  var skipLabels = {
    1: 'Skip story',
    2: 'Skip train ride',
    3: 'Skip celebration',
    4: 'Skip to the end'
  };

  function goToScene(i) {
    scheduler.clearAll();
    cleanupScene(current);
    current = i;
    scenes.forEach(function (s, j) {
      s.classList.toggle('active', j === i);
    });
    updateProgress(i);
    btnSkip.setAttribute('aria-label', (skipLabels[i] || 'Skip') + ' — go to next scene');
    var enter = [null, enterStory, enterTrain, enterCelebration, enterGreeting][i];
    if (enter) enter();
    var heading = scenes[i].querySelector('[tabindex="-1"]');
    if (heading) heading.focus({ preventScroll: true });
  }

  function replay() {
    if (paused) setPaused(false);
    goToScene(0);
  }

  /* ---------- Advance / skip ---------- */
  function advance() {
    if (current === 1) nextBeat();
    else if (current === 2) goToScene(3);
    else if (current === 3) goToScene(4);
    else if (current === 4) {
      if (greetIndex < greetLines.length) revealNextLine();
    }
  }
  function skip() {
    if (current === 1) goToScene(2);
    else if (current === 2) goToScene(3);
    else if (current === 3) goToScene(4);
    else if (current === 4) revealAll();
  }

  /* ---------- Pause / resume ---------- */
  function setPaused(p) {
    paused = p;
    document.body.classList.toggle('paused', p);
    btnPause.classList.toggle('paused', p);
    btnPause.setAttribute('aria-pressed', String(p));
    btnPause.setAttribute('aria-label', p ? 'Resume experience' : 'Pause experience');
    if (p) {
      scheduler.pause();
      Snow.stop();
      Music.pause();
    } else {
      scheduler.resume();
      if (!reducedMotion) Snow.start();
      Music.resume();
    }
  }

  /* ---------- Controls ---------- */
  btnBegin.addEventListener('click', function () {
    started = true;
    btnPause.hidden = false;
    btnSkip.hidden = false;
    Music.play(); // no-op if no track; never throws
    goToScene(1);
  });

  function toggleMute() {
    var m = !Music.isMuted();
    Music.setMuted(m);
    btnSound.classList.toggle('muted', m);
    btnSound.setAttribute('aria-pressed', String(m));
    btnSound.setAttribute('aria-label', m ? 'Unmute sound' : 'Mute sound');
    showToast(m ? 'Sound off' : 'Sound on');
  }
  btnSound.addEventListener('click', toggleMute);

  btnMusic.addEventListener('click', function () {
    fileInput.click();
  });
  fileInput.addEventListener('change', function () {
    var f = fileInput.files && fileInput.files[0];
    if (!f) return;
    Music.setSourceFromFile(f);
    musicNote.hidden = true;
    showToast('♪ Loading your music…');
  });
  Music.on('ready', function () {
    musicNote.hidden = true;
    if (started) {
      showToast('♪ Music ready');
      if (!Music.isMuted()) Music.play();
    }
  });
  Music.on('missing', function () {
    musicNote.hidden = false;
  });
  Music.on('error', function () {
    showToast('That file could not be played.');
  });

  btnPause.addEventListener('click', function () {
    setPaused(!paused);
  });
  btnSkip.addEventListener('click', skip);
  cta.addEventListener('click', function () {
    if (ctaCallback) ctaCallback();
  });

  stage.addEventListener('click', function () {
    tapHint.classList.add('hide');
    advance();
  });
  stage.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      tapHint.classList.add('hide');
      advance();
    }
  });

  document.addEventListener('keydown', function (e) {
    var tag = (e.target && e.target.tagName || '').toLowerCase();
    if (tag === 'button' || tag === 'input' || tag === 'textarea') return;
    if (e.target && e.target.classList && e.target.classList.contains('stage')) return;
    if (e.key === ' ') {
      e.preventDefault();
      advance();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      skip();
    } else if (e.key === 'm' || e.key === 'M') {
      toggleMute();
    }
  });

  /* ---------- Auto-pause when tab hidden ---------- */
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      if (!paused && started) {
        autoPaused = true;
        scheduler.pause();
        Snow.stop();
      }
    } else if (autoPaused) {
      autoPaused = false;
      scheduler.resume();
      if (!reducedMotion) Snow.start();
    }
  });

  /* ---------- PWA ---------- */
  if (navigator.serviceWorker && typeof navigator.serviceWorker.register === 'function' &&
      (location.protocol === 'https:' ||
       location.hostname === 'localhost' ||
       location.hostname === '127.0.0.1')) {
    window.addEventListener('load', function () {
      try {
        var reg = navigator.serviceWorker.register('sw.js');
        if (reg && typeof reg.catch === 'function') reg.catch(function () {});
      } catch (e) { /* private browsing or an unsupported host: the site works without it */ }
    });
  }

  /* ---------- Init ---------- */
  Snow.init($('snow'));
  Snow.setReducedMotion(reducedMotion);
  if (!reducedMotion) Snow.start();
  buildStars();
  splitGreeting();
  updateProgress(0);
})();
