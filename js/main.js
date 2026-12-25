/* ============================================================
   A Little Christmas Journey — experience controller.
   One absolute reference timeline drives every scene, caption and
   effect. Music playback time is the master clock when a track is
   playing; a pausable wall-clock scheduler is the no-audio fallback.
   ============================================================ */
(function () {
  'use strict';

  /* ---------- Reference timeline (seconds) ----------
     snowman.mp3 decodes to 172.269 seconds. These are story cues, not
     claimed lyric timecodes: the signal anchors were inspected, but the
     recording could not be heard in the development environment. */
  var REFERENCE_DURATION = 172.269;
  var STORY_END = 116.0;
  var TRAIN_END = 128.0;
  var CELEBRATION_END = 140.0;
  var FINALE_AT = 168.0;
  var REPLAY_CTA_AT = 169.2;

  /* ---------- Environment ---------- */
  var motionPreference = typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var reducedMotion = !!(motionPreference && motionPreference.matches);
  // The QA harness can disable the pre-roll for legacy timing tests; the
  // deployed site leaves this flag unset and always uses the bird intro.
  var introEnabled = window.__christmasIntro !== 'disabled';

  /* ---------- Element cache ---------- */
  function $(id) { return document.getElementById(id); }
  var scenes = Array.prototype.slice.call(document.querySelectorAll('.scene'));
  var sceneNames = [
    'The Arrival',
    'The Dark Star',
    'The Lantern Glade',
    "The Snowman's Clearing",
    "The Friends' Trail",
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
  var stages = Array.prototype.slice.call(document.querySelectorAll('.stage'));
  var scene2 = $('scene-2');
  var sceneLantern = $('scene-lantern');
  var sceneSnowman = $('scene-snowman');
  var sceneFriends = $('scene-friends');
  var scene3 = $('scene-3');
  var trainMove = scene3.querySelector('.train-move');
  var trainFar = scene3.querySelector('.layer-far > svg');
  var trainMid = scene3.querySelector('.layer-mid > svg');
  var trainForeground = scene3.querySelector('.foreground-strip');
  var trainWheels = Array.prototype.slice.call(scene3.querySelectorAll('.wheel'));
  var trainSteam = Array.prototype.slice.call(scene3.querySelectorAll('.steam'));
  var scene4 = $('scene-4');
  var scene5 = $('scene-5');
  var TRAIN_INDEX = scenes.findIndex(function (scene) { return scene.id === 'scene-3'; });
  var CELEBRATION_INDEX = scenes.findIndex(function (scene) { return scene.id === 'scene-4'; });
  var GREETING_INDEX = scenes.findIndex(function (scene) { return scene.id === 'scene-5'; });
  var STORY_SCENE_IDS = ['scene-2', 'scene-lantern', 'scene-snowman', 'scene-friends'];
  var STORY_INDEXES = STORY_SCENE_IDS.map(function (id) {
    return scenes.findIndex(function (scene) { return scene.id === id; });
  });
  function sceneIndex(id) {
    return scenes.findIndex(function (scene) { return scene.id === id; });
  }
  function isStoryScene(index) {
    return STORY_INDEXES.indexOf(index) !== -1;
  }
  var finale = $('finale');
  var greeting = $('greeting-text');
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
  // Audio permission is separate from the story clock: only the Start button
  // (or a resume after that Start) may start playback.
  var audioStartRequested = false;
  var audioBlocked = false;
  var introActive = false;
  var paused = false;
  var autoPaused = false;
  var completed = false;
  var beatIndex = -1;
  var greetIndex = 0;
  var ctaCallback = null;
  var toastTimer = null;
  var seeking = false;
  var finaleBurst = false;

  /* ---------- Shared clock state ---------- */
  var timelineTime = 0;       // reference seconds
  var eventCursor = 0;
  var events = [];
  var clockTimer = null;
  var clockRunning = false;
  var fallbackBase = 0;       // reference seconds at fallbackStartedAt
  var fallbackStartedAt = 0;  // performance.now()
  var audioClockActive = false;
  var pendingReplacement = null;

  /* ---------- Helpers ---------- */
  function clampTime(value) {
    return Math.max(0, Math.min(REFERENCE_DURATION, value));
  }
  function wordCount(text) {
    return text.trim().split(/\s+/).length;
  }
  function updateCaptionClearance() {
    if (!caption.classList.contains('show')) return;
    var bottom = parseFloat(window.getComputedStyle(caption).bottom) || 0;
    var height = caption.offsetHeight;
    if (height) {
      document.body.style.setProperty('--caption-clearance', (height + bottom + 8) + 'px');
      document.body.style.setProperty('--top-caption-clearance', (caption.getBoundingClientRect().bottom + 8) + 'px');
    }
  }
  function showCaption(text) {
    captionText.textContent = text;
    caption.classList.add('show');
    caption.classList.remove('swap', 'rest');
    void caption.offsetWidth; // restart animation
    caption.classList.add('swap');
    updateCaptionClearance();
  }
  function hideCaption() {
    caption.classList.remove('show');
    document.body.style.removeProperty('--caption-clearance');
    document.body.style.removeProperty('--top-caption-clearance');
  }
  function showCTA(label, cb) {
    cta.textContent = label;
    ctaCallback = cb;
    cta.hidden = false;
    document.body.classList.add('cta-visible');
    // The replay button has its own space below the greeting. Story captions
    // are hidden in the greeting, so they never compete with this button.
    caption.classList.remove('rest');
    if (restTitle) restTitle.classList.remove('show');
  }
  function hideCTA() {
    cta.hidden = true;
    ctaCallback = null;
    document.body.classList.remove('cta-visible');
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
    document.body.classList.toggle('train-active', i === TRAIN_INDEX);
    document.body.classList.toggle('celebration-active', i === CELEBRATION_INDEX);
    dots.forEach(function (d, j) {
      d.classList.toggle('active', j === i);
      d.classList.toggle('done', j < i);
    });
    sceneStatus.textContent = 'Scene ' + (i + 1) + ' of ' + scenes.length + ': ' + sceneNames[i];
    document.body.classList.toggle('greeting-active', i === GREETING_INDEX);
    document.body.classList.toggle('finale-active', i === GREETING_INDEX && finale.classList.contains('show'));
  }
  var heldTransitions = [];
  function syncTransitionPause(shouldPause) {
    if (typeof document.getAnimations !== 'function') return;
    if (shouldPause) {
      document.getAnimations().forEach(function (animation) {
        if ('transitionProperty' in animation && animation.playState === 'running') {
          animation.pause();
          heldTransitions.push(animation);
        }
      });
    } else {
      heldTransitions.forEach(function (animation) {
        if (animation.playState === 'paused') animation.play();
      });
      heldTransitions = [];
    }
  }
  function updatePausedUI() {
    var retryAudio = audioBlocked && started && !paused && !autoPaused && !completed;
    document.body.classList.toggle('paused', paused || autoPaused);
    syncTransitionPause(paused || autoPaused);
    btnPause.classList.toggle('paused', paused);
    btnPause.classList.toggle('audio-retry', retryAudio);
    btnPause.setAttribute('aria-pressed', String(paused));
    btnPause.setAttribute('aria-label', retryAudio ? 'Retry music' : (paused ? 'Resume experience' : 'Pause experience'));
  }

  function cancelIntro() {
    if (!introActive) return;
    introActive = false;
    document.body.classList.remove('intro-active');
    if (typeof Music.stopIntro === 'function') Music.stopIntro();
    if (started && !completed) {
      btnPause.hidden = false;
      btnSkip.hidden = false;
    }
  }

  function introTimelineTime() {
    var duration = Music.getDuration();
    if (!duration) return 0;
    return clampTime(Music.getCurrentTime() * REFERENCE_DURATION / duration);
  }

  function completeIntro() {
    if (!introActive) return;
    introActive = false;
    document.body.classList.remove('intro-active');
    btnPause.hidden = completed;
    btnSkip.hidden = completed;
    // The song has advanced silently during the chirp. Join the story at that
    // same position instead of seeking the audio backwards on the first tick.
    var startTime = introTimelineTime();
    if (pendingReplacement) pendingReplacement.progress = startTime / REFERENCE_DURATION;
    renderAt(startTime);
    if (pendingReplacement && Music.trackReady()) {
      // A file chosen before Start may have finished loading during the chirp.
      musicReady(pendingReplacement.source);
    } else {
      if (!pendingReplacement && Music.trackReady() && !Music.isPlaying() && !Music.isPlayPending() && !audioBlocked) {
        Music.play();
      }
      startClock();
    }
    updatePausedUI();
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

  /* ---------- Story chapters ----------
     Twenty beats now move through four distinct locations. Their start
     times remain word-weighted across the same 116-second story section,
     so adding scenes does not change the committed track's total length. */
  var chapterTitles = {
    forest: 'The dark star',
    glade: 'The lantern glade',
    clearing: "The snowman's clearing",
    trail: "The friends' trail"
  };

  function revealChar(id) {
    var el = $(id);
    if (el) el.classList.add('in');
  }

  var beats = [
    {
      scene: 'scene-2', chapter: 'forest',
      text: 'In a forest wrapped in snow, there lived a little fox named Lumi, who had never seen the village’s great Christmas tree.',
      setup: function () { revealChar('char-fox'); }
    },
    {
      scene: 'scene-2', chapter: 'forest',
      text: 'Every Christmas Eve its star shone over the forest. But this year, the star had gone dark.',
      setup: function () {}
    },
    {
      scene: 'scene-2', chapter: 'forest',
      text: 'So Lumi set out through the snow, carrying nothing but a question: how does one small fox bring back the light?',
      setup: function () { scene2.classList.add('walking'); }
    },
    {
      scene: 'scene-lantern', chapter: 'glade',
      text: 'Halfway through the forest, Lumi found a tiny lantern glowing in the snow, left behind by a traveller long ago.',
      setup: function () {
        revealChar('glade-fox');
        revealChar('glade-lantern');
        sceneLantern.classList.add('discovered');
      }
    },
    {
      scene: 'scene-lantern', chapter: 'glade',
      text: 'It was small and fragile. Lumi stepped closer to its warm light.',
      setup: function () { sceneLantern.classList.add('glowing'); }
    },
    {
      scene: 'scene-lantern', chapter: 'glade',
      text: 'Lumi carefully lifted the lantern. Silver sparks danced across the frozen stream.',
      setup: function () { sceneLantern.classList.add('glowing', 'picked-up'); }
    },
    {
      scene: 'scene-snowman', chapter: 'clearing',
      text: 'Deep in the pines, Lumi met a snowman who had stood watch all winter, hoping that someone would come.',
      setup: function () {
        revealChar('clearing-fox');
        revealChar('clearing-snowman');
        sceneSnowman.classList.add('met');
      }
    },
    {
      scene: 'scene-snowman', chapter: 'clearing',
      text: '“The star is dark,” said the snowman. “Will the village still celebrate?” Lumi smiled. “Then we shall bring the light to them.”',
      setup: function () { sceneSnowman.classList.add('talking'); }
    },
    {
      scene: 'scene-snowman', chapter: 'clearing',
      text: 'A tiny bird landed on the snowman’s hat and sang the sweetest winter song, a song about home.',
      setup: function () {
        revealChar('clearing-bird');
        sceneSnowman.classList.add('singing');
      }
    },
    {
      scene: 'scene-snowman', chapter: 'clearing',
      text: 'The snowman kindly shared his scarf with everyone.',
      setup: function () {
        sceneSnowman.classList.add('together');
      }
    },
    {
      scene: 'scene-snowman', chapter: 'clearing',
      text: 'A little bunny hopped out of the snow. “Wait for me!” For some journeys are better together.',
      setup: function () {
        revealChar('clearing-bunny');
        sceneSnowman.classList.add('together');
      }
    },
    {
      scene: 'scene-friends', chapter: 'trail',
      text: 'Then came a traveller who had lost their way, cold, tired, and far from home.',
      setup: function () {
        revealChar('trail-fox');
        revealChar('trail-traveller');
        sceneFriends.classList.add('arrived');
      }
    },
    {
      scene: 'scene-friends', chapter: 'trail',
      text: '“I followed a light that kept fading,” the traveller whispered. “I don’t think I’ll make it home for Christmas.”',
      setup: function () { sceneFriends.classList.add('listening'); }
    },
    {
      scene: 'scene-friends', chapter: 'trail',
      text: 'The owl drew a map through the snow.',
      setup: function () {
        revealChar('trail-owl');
        sceneFriends.classList.add('listening');
      }
    },
    {
      scene: 'scene-friends', chapter: 'trail',
      text: 'Lumi held up the lantern. “Then walk with us. No one should walk alone in the dark.”',
      setup: function () {
        revealChar('trail-snowman');
        revealChar('trail-bird');
        revealChar('trail-bunny');
        revealChar('trail-traveller');
        var traveller = $('trail-traveller');
        if (traveller) traveller.classList.add('happy');
        sceneFriends.classList.add('together');
      }
    },
    {
      scene: 'scene-friends', chapter: 'trail',
      text: 'So they walked on, the fox, the snowman, the bird, the bunny, and the traveller, sharing one small light.',
      setup: function () { sceneFriends.classList.add('walking', 'together'); }
    },
    {
      scene: 'scene-friends', chapter: 'trail',
      text: 'The light grew brighter, not because the lantern had changed, but because it was shared. High above, a little owl smiled.',
      setup: function () {
        sceneFriends.classList.remove('walking');
        sceneFriends.classList.add('glowing');
        revealChar('trail-owl');
      }
    },
    {
      scene: 'scene-friends', chapter: 'trail',
      text: 'From the hill, the village saw the light coming, and remembered that Christmas was never about the star. It was about each other.',
      setup: function () { sceneFriends.classList.add('home'); }
    },
    {
      scene: 'scene-friends', chapter: 'trail',
      text: 'The conductor lifted the lantern toward the village.',
      setup: function () {
        revealChar('trail-conductor');
        sceneFriends.classList.add('home');
      }
    },
    {
      scene: 'scene-friends', chapter: 'trail',
      text: 'Sometimes the smallest light makes the darkest journey brighter. And the greatest gift is simply being there for someone.',
      setup: function () { sceneFriends.classList.add('home', 'glowing'); }
    }
  ];

  var storyWordTotal = beats.reduce(function (sum, beat) {
    return sum + wordCount(beat.text);
  }, 0);
  var storyCursor = 0;
  beats.forEach(function (beat) {
    beat.at = storyCursor;
    storyCursor += wordCount(beat.text) / storyWordTotal * STORY_END;
  });

  function showBeat(i) {
    var beat = beats[i];
    var target = sceneIndex(beat.scene);
    if (current !== target) goToScene(target);
    // Scene cleanup resets the beat cursor; set it after entering a new
    // chapter so the next tap advances from this beat, not back to beat 1.
    beatIndex = i;
    showCaption(beat.text);
    beat.setup();
    if (restTitle) restTitle.textContent = chapterTitles[beat.chapter] || '';
  }

  /* ---------- Scene 6: train ---------- */
  function enterTrain() {
    scene3.classList.add('running');
    if (restTitle) restTitle.textContent = 'The winter train';
    // The transparent scene stage lets reduced-motion visitors move on by
    // tapping, without another full-size action button.
  }

  /* ---------- Scene 4: celebration ---------- */
  function enterCelebration() {
    scene4.classList.add('celebration-on');
    if (restTitle) restTitle.textContent = 'The light comes home';
    // As with the train, tapping the scene advances in reduced-motion mode.
  }

  /* ---------- Scene 5: greeting ---------- */
  var greetingTimes = [];
  var rebuildingVisuals = false;
  function splitGreeting() {
    greetLines.forEach(function (line) {
      var words = line.textContent.trim().split(/\s+/);
      line.textContent = '';
      words.forEach(function (w, idx) {
        var span = document.createElement('span');
        span.textContent = w;
        span.style.setProperty('--word-delay', Math.min(idx * 22, 360) + 'ms');
        line.appendChild(span);
        line.appendChild(document.createTextNode(' '));
      });
    });
  }
  function revealGreetingLine(i) {
    var following = greeting.scrollHeight - greeting.scrollTop - greeting.clientHeight < 48;
    // Seeking forwards also makes earlier lines visible.
    for (var j = 0; j < i; j++) greetLines[j].classList.add('in');
    var line = greetLines[i];
    if (!line) return;
    line.classList.add('in');
    if (reducedMotion || rebuildingVisuals) line.classList.add('instant');
    greetIndex = i + 1;
    if (!rebuildingVisuals && following) scrollGreetingToEnd();
  }
  function scrollGreetingToEnd(instant) {
    if (instant) {
      greeting.scrollTop = greeting.scrollHeight;
      return;
    }
    if (greeting && typeof greeting.scrollTo === 'function') {
      greeting.scrollTo({ top: greeting.scrollHeight, behavior: reducedMotion ? 'auto' : 'smooth' });
    }
  }
  function showFinale() {
    var wasShown = finale.classList.contains('show');
    finale.classList.add('show');
    hideCaption();
    document.body.classList.add('finale-active');
    if (restTitle) restTitle.classList.remove('show');
    if (reducedMotion) showCTA('Experience Again', replay);
    greetIndex = greetLines.length;
    if (!rebuildingVisuals) scrollGreetingToEnd();
    if (!wasShown && !finaleBurst) {
      finaleBurst = true;
      // Also fire when a skip or seek lands on the finale; this preserves
      // the original snowfall burst without making it a timer side effect.
      // Never restart the canvas while the visitor has paused everything.
      if (!paused && !autoPaused) Snow.burst();
    }
  }
  function revealAll() {
    greetLines.forEach(function (line) { line.classList.add('in', 'instant'); });
    greetIndex = greetLines.length;
    showFinale();
    showCTA('Experience Again', replay);
  }
  function enterGreeting() {
    greetIndex = 0;
    hideCaption();
    if (restTitle) {
      restTitle.textContent = 'A wish for you';
      restTitle.classList.remove('show');
    }
  }

  /* ---------- Continuous train animation timing ----------
     CSS animations otherwise run on wall time and would drift after a seek
     or a differently sized visitor track. Negative delays put each animation
     at the phase implied by the shared reference clock. Durations use the
     same actual-seconds-per-reference-second ratio as the audio mapping. */
  function setTrainTiming(el, baseDuration, originalDelay, elapsed, scale) {
    if (!el) return;
    el.style.animationDuration = (baseDuration * scale) + 's';
    el.style.animationDelay = ((originalDelay - elapsed) * scale) + 's';
  }
  function syncContinuousAnimations() {
    if (current !== TRAIN_INDEX || !scene3.classList.contains('running')) return;
    var duration = Music.getDuration();
    var scale = duration ? duration / REFERENCE_DURATION : 1;
    var elapsed = Math.max(0, timelineTime - STORY_END);
    var trainLength = TRAIN_END - STORY_END;
    setTrainTiming(trainMove, trainLength, 0, elapsed, scale);
    setTrainTiming(trainFar, trainLength, 0, elapsed, scale);
    setTrainTiming(trainMid, trainLength, 0, elapsed, scale);
    setTrainTiming(trainForeground, trainLength, 0, elapsed, scale);
    trainWheels.forEach(function (wheel) {
      setTrainTiming(wheel, 1.1, 0, elapsed, scale);
    });
    trainSteam.forEach(function (steam) {
      var originalDelay = steam.classList.contains('s2') ? 1 : (steam.classList.contains('s3') ? 2 : 0);
      setTrainTiming(steam, 3, originalDelay, elapsed, scale);
    });
  }
  function clearContinuousAnimations() {
    [trainMove, trainFar, trainMid, trainForeground].concat(trainWheels, trainSteam).forEach(function (el) {
      if (!el) return;
      el.style.animationDuration = '';
      el.style.animationDelay = '';
    });
  }

  /* ---------- Scene management ---------- */
  var storyDynamicClasses = [
    'walking', 'beat-5', 'beat-12', 'beat-14', 'discovered', 'glowing', 'picked-up',
    'met', 'talking', 'singing', 'together', 'arrived', 'listening', 'home'
  ];

  function resetStoryScene(scene) {
    if (!scene) return;
    scene.classList.remove.apply(scene.classList, storyDynamicClasses);
    scene.querySelectorAll('.char').forEach(function (el) {
      el.classList.remove('in', 'happy', 'shared');
    });
  }

  function cleanupScene(i) {
    var scene = scenes[i];
    hideCaption();
    hideCTA();
    captionText.textContent = '';
    if (!scene) return;
    if (isStoryScene(i)) {
      beatIndex = -1;
      resetStoryScene(scene);
    }
    if (scene.id === 'scene-3') {
      scene.classList.remove('running');
      clearContinuousAnimations();
    }
    if (scene.id === 'scene-4') {
      scene.classList.remove('celebration-on', 'friends-dance', 'village-glow');
      scene.querySelectorAll('.orn.lit, .tree-star.lit').forEach(function (el) {
        el.classList.remove('lit');
      });
    }
    if (scene.id === 'scene-5') {
      greetLines.forEach(function (line) { line.classList.remove('in', 'instant'); });
      finale.classList.remove('show');
      finaleBurst = false;
      greetIndex = 0;
    }
  }

  function skipLabel(i) {
    if (isStoryScene(i)) return 'Skip chapter';
    if (i === TRAIN_INDEX) return 'Skip train ride';
    if (i === CELEBRATION_INDEX) return 'Skip celebration';
    if (i === GREETING_INDEX) return 'Skip to the end';
    return 'Skip';
  }

  function goToScene(i) {
    if (i < 0 || i >= scenes.length) return;
    if (current !== i) {
      cleanupScene(current);
      current = i;
      scenes.forEach(function (scene, j) {
        scene.classList.toggle('active', j === i);
      });
      if (i === TRAIN_INDEX) enterTrain();
      else if (i === CELEBRATION_INDEX) enterCelebration();
      else if (i === GREETING_INDEX) enterGreeting();
      var heading = scenes[i].querySelector('[tabindex="-1"]');
      if (heading) heading.focus({ preventScroll: true });
    }
    updateProgress(i);
    btnSkip.setAttribute('aria-label', skipLabel(i) + ' — go to next scene');
  }

  function resetVisuals() {
    hideCaption();
    hideCTA();
    captionText.textContent = '';
    scenes.forEach(function (scene, i) {
      scene.classList.remove('active');
      if (isStoryScene(i)) resetStoryScene(scene);
    });
    current = 0;
    scenes[0].classList.add('active');
    updateProgress(0);
    scene3.classList.remove('running');
    clearContinuousAnimations();
    scene4.classList.remove('celebration-on', 'friends-dance', 'village-glow');
    scene4.querySelectorAll('.orn.lit, .tree-star.lit').forEach(function (el) {
      el.classList.remove('lit');
    });
    greetLines.forEach(function (line) { line.classList.remove('in', 'instant'); });
    finale.classList.remove('show');
    finaleBurst = false;
    beatIndex = -1;
    greetIndex = 0;
    if (restTitle) {
      restTitle.textContent = '';
      restTitle.classList.remove('show');
    }
  }

  /* ---------- Absolute timeline events ---------- */
  function buildTimeline() {
    events = [];
    var sequence = 0;
    function add(at, order, fn) {
      if (at >= 0 && at <= REFERENCE_DURATION) {
        events.push({ at: at, order: order, fn: fn, sequence: sequence++ });
      }
    }

    add(0, 0, function () { goToScene(1); });
    beats.forEach(function (beat, i) {
      add(beat.at, 1, function () { showBeat(i); });
    });

    // Major scene changes happen before captions at the same timestamp.
    add(STORY_END, 0, function () { goToScene(TRAIN_INDEX); });
    add(STORY_END + 0.8, 2, function () {
      showCaption('The conductor called, “Next stop: the village!”');
    });
    add(STORY_END + 4.0, 2, function () {
      showCaption('Outside, the frozen hills became a ribbon of silver.');
    });
    add(STORY_END + 7.0, 2, function () {
      showCaption('Inside, the friends shared stories from their journey.');
    });
    add(TRAIN_END, 0, function () { goToScene(CELEBRATION_INDEX); });

    // Celebration effects are tied to the same reference clock as the text.
    var orns = scene4.querySelectorAll('.orn');
    orns.forEach(function (orn, i) {
      add(TRAIN_END + 0.6 + i * 0.14, 2, function () { orn.classList.add('lit'); });
    });
    add(TRAIN_END + 0.6 + orns.length * 0.14 + 0.3, 2, function () {
      var star = scene4.querySelector('.tree-star');
      if (star) star.classList.add('lit');
    });
    add(TRAIN_END + 0.9, 2, function () {
      showCaption('The friends reached the village — and shared their little light with the dark tree.');
    });
    add(TRAIN_END + 3.8, 2, function () {
      showCaption('The bunny danced while the owl guided everyone to their places.');
    });
    add(TRAIN_END + 4.8, 2, function () { scene4.classList.add('friends-dance'); });
    add(TRAIN_END + 6.8, 2, function () {
      showCaption('One by one, its branches began to glow… brighter than any star had ever shone.');
    });
    add(TRAIN_END + 7.8, 2, function () { scene4.classList.add('village-glow'); });
    add(TRAIN_END + 8.8, 2, function () {
      showCaption('No one walked alone, and no light was wasted. That is how Christmas found its way back.');
    });
    add(CELEBRATION_END, 0, function () { goToScene(GREETING_INDEX); });

    // Preserve every greeting word. Word-weighted cue times leave the
    // longer wishes more time while the short lines remain brief.
    var greetingWordTotal = greetLines.reduce(function (sum, line) {
      return sum + wordCount(line.textContent);
    }, 0);
    var greetingCursor = CELEBRATION_END + 0.7;
    var greetingAvailable = FINALE_AT - greetingCursor;
    greetLines.forEach(function (line, i) {
      greetingTimes.push(greetingCursor);
      add(greetingCursor, 2, function () { revealGreetingLine(i); });
      greetingCursor += wordCount(line.textContent) / greetingWordTotal * greetingAvailable;
    });
    add(FINALE_AT, 2, showFinale);
    add(REPLAY_CTA_AT, 2, function () { showCTA('Experience Again', replay); });

    events.sort(function (a, b) {
      return a.at - b.at || a.order - b.order || a.sequence - b.sequence;
    });
  }

  function processEvents(time) {
    while (eventCursor < events.length && events[eventCursor].at <= time + 0.001) {
      var event = events[eventCursor++];
      event.fn();
    }
  }

  function renderAt(time) {
    time = clampTime(time);
    resetVisuals();
    eventCursor = 0;
    timelineTime = time;
    rebuildingVisuals = true;
    try { processEvents(time); } finally { rebuildingVisuals = false; }
    if (current === GREETING_INDEX) scrollGreetingToEnd(true);
    syncContinuousAnimations();
  }

  /* ---------- Audio master clock / scheduler fallback ---------- */
  function timelineScale() {
    var duration = Music.getDuration();
    return duration ? REFERENCE_DURATION / duration : 1;
  }
  function fallbackNow() {
    return fallbackBase + (performance.now() - fallbackStartedAt) / 1000 * timelineScale();
  }
  function resetFallback(time) {
    fallbackBase = time;
    fallbackStartedAt = performance.now();
    audioClockActive = false;
  }
  function currentTimelineTime() {
    // The ended event is normally sufficient, but media state is a safe
    // fallback if a browser delivers the event late or not at all.
    if (Music.hasEnded()) return REFERENCE_DURATION;
    var duration = Music.getDuration();
    if (Music.trackReady() && Music.isPlaying() && duration) {
      // Music.getCurrentTime() reads the HTMLAudioElement's audio.currentTime.
      var raw = Music.getCurrentTime() * REFERENCE_DURATION / duration;
      if (!audioClockActive) {
        var fallback = fallbackNow();
        // If loading or autoplay delayed playback, join the track at the
        // fallback position instead of making the story jump backwards.
        // Do not keep a permanent offset: it could leave the clock just
        // short of the track end. Retry on the fallback clock until the
        // media position is close enough to activate the audio clock.
        if (fallback > raw + 0.1) {
          seeking = true;
          var moved = Music.seek(fallback * duration / REFERENCE_DURATION);
          seeking = false;
          if (!moved) return fallback;
          raw = Music.getCurrentTime() * REFERENCE_DURATION / duration;
          if (Math.abs(raw - fallback) > 0.25) return fallback;
        }
        audioClockActive = true;
      }
      return raw;
    }
    if (audioClockActive) {
      // Playback stopped unexpectedly: continue silently from the last
      // rendered position rather than freezing the story.
      audioClockActive = false;
      fallbackBase = timelineTime;
      fallbackStartedAt = performance.now();
    }
    return fallbackNow();
  }
  function startClock() {
    if (clockRunning || pendingReplacement || introActive || !started || paused || autoPaused || completed) return;
    resetFallback(timelineTime);
    clockRunning = true;
    clockTimer = setInterval(tick, 50);
    tick();
  }
  function stopClock() {
    clockRunning = false;
    if (clockTimer !== null) clearInterval(clockTimer);
    clockTimer = null;
  }
  function tick() {
    if (!clockRunning || introActive || paused || autoPaused || completed) return;
    var time = currentTimelineTime();
    if (!isFinite(time)) return;
    if (time < timelineTime - 0.35) {
      // An external seek moved the audio backwards. Rebuild all visual
      // state instead of merely advancing a one-way event cursor.
      timelineTime = clampTime(time);
      renderAt(timelineTime);
      resetFallback(timelineTime);
      return;
    }
    timelineTime = Math.max(timelineTime, time);
    processEvents(timelineTime);
    syncContinuousAnimations();
    if (timelineTime >= REFERENCE_DURATION - 0.001) completeJourney();
  }
  function completeJourney(alreadyRendered) {
    if (!started || completed) return;
    completed = true;
    stopClock();
    timelineTime = REFERENCE_DURATION;
    if (!alreadyRendered) renderAt(REFERENCE_DURATION);
    // A buffering element is unpaused even though isPlaying() is false.
    Music.pause();
    btnPause.hidden = true;
    btnSkip.hidden = true;
  }

  function seekTo(time) {
    if (!started || introActive) return;
    time = clampTime(time);
    if (pendingReplacement) {
      // Keep the requested position with the loading track. The ready
      // handler will apply it to the new duration when metadata arrives.
      pendingReplacement.progress = time / REFERENCE_DURATION;
      pendingReplacement.shouldPlay = !paused && !autoPaused && !completed;
      renderAt(time);
      return;
    }
    seeking = true;
    stopClock();
    renderAt(time);
    if (Music.trackReady()) {
      var duration = Music.getDuration();
      if (duration) {
        var moved = Music.seek(time * duration / REFERENCE_DURATION);
        if (!moved) Music.pause();
      }
    }
    seeking = false;
    if (time >= REFERENCE_DURATION) {
      completeJourney(true);
      return;
    }
    if (!paused && !autoPaused) startClock();
  }

  /* ---------- Advance / skip / replay ---------- */
  function advance() {
    if (isStoryScene(current)) {
      var next = beatIndex + 1;
      if (next < beats.length) seekTo(beats[next].at);
      else seekTo(STORY_END);
    } else if (current === TRAIN_INDEX) {
      seekTo(TRAIN_END);
    } else if (current === CELEBRATION_INDEX) {
      seekTo(CELEBRATION_END);
    } else if (current === GREETING_INDEX) {
      if (greetIndex < greetingTimes.length) seekTo(greetingTimes[greetIndex]);
      else if (!finale.classList.contains('show')) seekTo(FINALE_AT);
      else if (cta.hidden) seekTo(REPLAY_CTA_AT);
    }
  }
  function skip() {
    if (isStoryScene(current)) {
      // Skip only the current chapter, then let the visitor continue into
      // the next new location instead of jumping over the whole story.
      var nextScene = null;
      for (var i = 0; i < STORY_INDEXES.length; i++) {
        if (STORY_INDEXES[i] > current) { nextScene = STORY_INDEXES[i]; break; }
      }
      if (nextScene !== null) {
        for (var j = 0; j < beats.length; j++) {
          if (sceneIndex(beats[j].scene) === nextScene) {
            seekTo(beats[j].at);
            return;
          }
        }
      }
      seekTo(STORY_END);
    } else if (current === TRAIN_INDEX) seekTo(TRAIN_END);
    else if (current === CELEBRATION_INDEX) seekTo(CELEBRATION_END);
    else if (current === GREETING_INDEX) {
      seekTo(REFERENCE_DURATION);
      revealAll();
    }
  }
  function replay() {
    cancelIntro();
    stopClock();
    started = false;
    audioStartRequested = false;
    audioBlocked = false;
    paused = false;
    autoPaused = false;
    completed = false;
    pendingReplacement = null;
    updatePausedUI();
    btnPause.hidden = true;
    btnSkip.hidden = true;
    Music.pause();
    if (Music.trackReady()) Music.seek(0);
    timelineTime = 0;
    resetFallback(0);
    resetVisuals();
  }

  /* ---------- Pause / resume ---------- */
  function setPaused(p) {
    if (!started || completed || p === paused) return;
    if (p && introActive) cancelIntro();
    if (p) {
      if (clockRunning) tick();
      if (completed) return;
      paused = true;
      audioBlocked = false;
      updatePausedUI();
      stopClock();
      Snow.stop();
      Music.pause();
    } else {
      paused = false;
      audioBlocked = false;
      if (pendingReplacement) {
        pendingReplacement.shouldPlay = started && audioStartRequested && !paused && !autoPaused && !completed;
      }
      updatePausedUI();
      if (!reducedMotion) Snow.start();
      if (audioStartRequested && !Music.hasEnded()) {
        // Resume is a tap too. If the source is still buffering, queue it in
        // this gesture instead of waiting for a later canplay callback.
        if (Music.trackReady() && !pendingReplacement) Music.resume();
        else Music.playFromGesture();
      }
      resetFallback(timelineTime);
      startClock();
    }
  }

  /* ---------- Controls ---------- */
  btnBegin.addEventListener('click', function () {
    if (started) return;
    started = true;
    audioStartRequested = true;
    audioBlocked = false;
    completed = false;
    if (pendingReplacement) {
      // A file chosen before Start may still be loading. Start authorizes
      // that pending file as well, rather than leaving it silent forever.
      pendingReplacement.shouldPlay = !paused && !autoPaused && !completed;
    }
    if (introEnabled && typeof Music.playIntroFromGesture === 'function') {
      introActive = true;
      document.body.classList.add('intro-active');
      btnPause.hidden = true;
      btnSkip.hidden = true;
      // This starts the song silently in the same gesture as the chirp. The
      // audio manager reveals it without restarting the song when the intro ends.
      Music.playIntroFromGesture();
      updatePausedUI();
      return;
    }
    btnPause.hidden = false;
    btnSkip.hidden = false;
    renderAt(0);
    // Call play() synchronously in the Start gesture, even if the MP3 or a
    // visitor-selected blob is still buffering. Android may otherwise reject
    // the later canplay callback as playback without user activation.
    Music.playFromGesture();
    updatePausedUI();
    startClock();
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

  btnMusic.addEventListener('click', function () { fileInput.click(); });
  fileInput.addEventListener('change', function () {
    var f = fileInput.files && fileInput.files[0];
    if (!f) return;
    // Allow selecting the same file again after a failed or interrupted load.
    fileInput.value = '';
    if (introActive) cancelIntro();
    audioBlocked = false;
    if (started && clockRunning && !paused && !autoPaused) tick();
    var progress = started ? timelineTime / REFERENCE_DURATION : 0;
    pendingReplacement = {
      progress: progress,
      shouldPlay: started && audioStartRequested && !paused && !autoPaused && !completed
    };
    stopClock();
    var source = Music.setSourceFromFile(f);
    if (pendingReplacement) pendingReplacement.source = source;
    // The file-picker change is another explicit gesture. Queue playback now,
    // rather than waiting for canplay on Android. Before Start shouldPlay is
    // false, so choosing a file still cannot autoplay music.
    if (pendingReplacement && pendingReplacement.shouldPlay) Music.playFromGesture();
    musicNote.hidden = true;
    showToast('♪ Loading your music…');
  });

  function musicReady(source) {
    var replacement = pendingReplacement;
    // Ignore a canplay from a track that has already been replaced.
    if (replacement && replacement.source && source && source !== replacement.source) return;
    // Keep the pre-roll pending. completeIntro() will finalize it after the
    // chirp, preserving a file that was chosen before Start.
    if (introActive) return;
    pendingReplacement = null;
    musicNote.hidden = true;
    var duration = Music.getDuration();
    // A ready event is not a user gesture. It may continue a playback that
    // was explicitly requested by Start, but it must never start audio alone.
    if (!started || !audioStartRequested) return;

    if (replacement) {
      // Preserve fractional journey progress, then map it onto the new
      // track's duration. This is the proportional visitor-music fit.
      var target = clampTime(replacement.progress * REFERENCE_DURATION);
      stopClock();
      renderAt(target);
      if (duration) {
        var targetAudioTime = replacement.progress * duration;
        // Do not interrupt an already synchronized pre-roll playback with an
        // unnecessary seek; that can abort Android's pending play() request.
        if (Math.abs(Music.getCurrentTime() - targetAudioTime) > 0.25) {
          Music.seek(targetAudioTime);
        }
      }
      resetFallback(target);
      if (target >= REFERENCE_DURATION) completeJourney(true);
      else if (replacement.shouldPlay && !paused && !autoPaused && !completed) {
        if (!Music.isPlaying() && !Music.isPlayPending()) Music.play();
        startClock();
      }
    } else {
      // The default file may finish loading after Begin. Join it at the
      // current fallback position rather than restarting the story.
      if (duration && timelineTime > 0.05 && !Music.isPlaying() && !Music.isPlayPending()) {
        seeking = true;
        Music.seek(timelineTime * duration / REFERENCE_DURATION);
        seeking = false;
      }
      resetFallback(timelineTime);
      if (!paused && !autoPaused && !completed) {
        if (!Music.isPlaying() && !Music.isPlayPending()) Music.play();
        startClock();
      }
    }
    if (!audioBlocked) showToast('♪ Music ready');
  }
  Music.on('ready', musicReady);
  Music.on('introend', completeIntro);
  Music.on('blocked', function (source) {
    if (pendingReplacement && pendingReplacement.source && source && source !== pendingReplacement.source) return;
    if (!started || !audioStartRequested || paused || autoPaused || completed) return;
    audioBlocked = true;
    updatePausedUI();
    showToast('Tap the play button to retry the music.');
  });
  Music.on('playing', function (source) {
    if (pendingReplacement && pendingReplacement.source && source && source !== pendingReplacement.source) return;
    if (!started || !audioStartRequested) return;
    audioBlocked = false;
    updatePausedUI();
  });
  Music.on('missing', function (source) {
    if (pendingReplacement && pendingReplacement.source && source && source !== pendingReplacement.source) return;
    audioBlocked = false;
    updatePausedUI();
    musicNote.hidden = false;
    pendingReplacement = null;
    if (started && !paused && !autoPaused && !completed) {
      resetFallback(timelineTime);
      startClock();
    }
  });
  Music.on('error', function (source) {
    // A rejected play() from the old track must not cancel a new file.
    if (pendingReplacement && pendingReplacement.source && source && source !== pendingReplacement.source) return;
    audioBlocked = false;
    updatePausedUI();
    pendingReplacement = null;
    musicNote.hidden = false;
    showToast('That file could not be played.');
    if (started && !paused && !autoPaused && !completed) {
      resetFallback(timelineTime);
      startClock();
    }
  });
  Music.on('timeupdate', function () {
    if (started && clockRunning && !paused && !autoPaused && !seeking) tick();
  });
  Music.on('durationchange', function (source) {
    if (pendingReplacement && pendingReplacement.source && source && source !== pendingReplacement.source) return;
    if (!started || introActive) return;
    // Metadata can arrive after canplay. Rebase the fallback and let the
    // next audio tick join the new duration without a visual jump.
    resetFallback(timelineTime);
    syncContinuousAnimations();
  });
  Music.on('ended', function (source) {
    if (pendingReplacement && pendingReplacement.source && source && source !== pendingReplacement.source) return;
    if (!started || introActive || paused || autoPaused || completed) return;
    stopClock();
    completeJourney();
  });

  btnPause.addEventListener('click', function () {
    if (audioBlocked && started && !paused && !autoPaused && !completed) {
      // This is a new user gesture, so it is safe to retry even if Android
      // rejected the original Start or file-picker request.
      audioBlocked = false;
      updatePausedUI();
      if (pendingReplacement) pendingReplacement.shouldPlay = true;
      if (!Music.playFromGesture()) showToast('Music is unavailable. Choose another file.');
      startClock();
      return;
    }
    setPaused(!paused);
  });
  btnSkip.addEventListener('click', skip);
  cta.addEventListener('click', function () { if (ctaCallback) ctaCallback(); });

  stages.forEach(function (stageEl) {
    stageEl.addEventListener('click', function () { advance(); });
    stageEl.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        advance();
      }
    });
  });
  // The greeting has no stage element; make its text tappable too.
  greeting.addEventListener('click', function (e) {
    if (e.target && e.target.closest && e.target.closest('button')) return;
    advance();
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
  function handleBackgroundChange(hidden) {
    // snow.js has its own visibility listener; do not let it restart snow
    // while the visitor (or the journey) has explicitly paused everything.
    if (!hidden && (paused || autoPaused)) Snow.stop();
    if (hidden) {
      Snow.stop();
      if (introActive) cancelIntro();
      if (!paused && started && !autoPaused && !completed) {
        if (clockRunning) tick();
        if (completed) return;
        autoPaused = true;
        updatePausedUI();
        stopClock();
        Snow.stop();
        Music.pause();
      }
    } else if (!started && !paused && !reducedMotion) {
      Snow.start();
    } else if (autoPaused) {
      autoPaused = false;
      updatePausedUI();
      if (started && !paused && !completed) {
        if (!reducedMotion) Snow.start();
        if (audioStartRequested && Music.trackReady() && !Music.hasEnded()) Music.resume();
        resetFallback(timelineTime);
        startClock();
      }
    }
  }
  document.addEventListener('visibilitychange', function () { handleBackgroundChange(document.hidden); });
  // Android may suspend or restore a tab through the back/forward cache.
  window.addEventListener('pagehide', function () { handleBackgroundChange(true); });
  window.addEventListener('pageshow', function () { if (!document.hidden) handleBackgroundChange(false); });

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
  document.body.classList.toggle('reduced-motion', reducedMotion);
  window.addEventListener('resize', updateCaptionClearance);
  if (window.visualViewport && typeof window.visualViewport.addEventListener === 'function') {
    window.visualViewport.addEventListener('resize', updateCaptionClearance);
  }
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(updateCaptionClearance).observe(caption);
  }
  Snow.init($('snow'));
  Snow.setReducedMotion(reducedMotion);
  if (!reducedMotion) Snow.start();
  function updateMotionPreference(event) {
    reducedMotion = !!event.matches;
    document.body.classList.toggle('reduced-motion', reducedMotion);
    Snow.setReducedMotion(reducedMotion);
    if (!reducedMotion && !paused && !autoPaused && !document.hidden) Snow.start();
    else Snow.stop();
  }
  if (motionPreference) {
    if (typeof motionPreference.addEventListener === 'function') {
      motionPreference.addEventListener('change', updateMotionPreference);
    } else if (typeof motionPreference.addListener === 'function') {
      motionPreference.addListener(updateMotionPreference);
    }
  }
  buildStars();
  splitGreeting();
  buildTimeline();
  updateProgress(0);
})();
