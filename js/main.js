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
  var trainMove = scene3.querySelector('.train-move');
  var trainFar = scene3.querySelector('.layer-far > svg');
  var trainMid = scene3.querySelector('.layer-mid > svg');
  var trainForeground = scene3.querySelector('.foreground-strip');
  var trainWheels = Array.prototype.slice.call(scene3.querySelectorAll('.wheel'));
  var trainSteam = Array.prototype.slice.call(scene3.querySelectorAll('.steam'));
  var scene4 = $('scene-4');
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
  function updatePausedUI() {
    document.body.classList.toggle('paused', paused || autoPaused);
    btnPause.classList.toggle('paused', paused);
    btnPause.setAttribute('aria-pressed', String(paused));
    btnPause.setAttribute('aria-label', paused ? 'Resume experience' : 'Pause experience');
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

  /* ---------- Scene 2: story ----------
     The original 16 captions (304 words) are retained. Their start times
     are distributed by word count across the 116-second story section,
     giving a comfortable interactive reading pace of about 157 wpm. */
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
      setup: function () { charFox.classList.add('in'); }
    },
    {
      text: 'Every Christmas Eve its star shone over the forest. But this year, the star had gone dark.',
      setup: function () {}
    },
    {
      text: 'So Lumi set out through the snow, carrying nothing but a question: how does one small fox bring back the light?',
      setup: function () { scene2.classList.add('walking'); }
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
      setup: function () { scene2.classList.add('beat-5'); }
    },
    {
      text: 'Deep in the pines, Lumi met a snowman who had stood watch all winter, hoping that someone would come.',
      setup: function () { charSnowman.classList.add('in'); }
    },
    {
      text: '“The star is dark,” said the snowman. “Will the village still celebrate?” Lumi smiled. “Then we shall bring the light to them.”',
      setup: function () {}
    },
    {
      text: 'A tiny bird landed on the snowman’s hat and sang the sweetest winter song, a song about home.',
      setup: function () { charBird.classList.add('in'); }
    },
    {
      text: 'A little bunny hopped out of the snow. “Wait for me!” For some journeys are better together.',
      setup: function () { charBunny.classList.add('in'); }
    },
    {
      text: 'Then came a traveller who had lost their way, cold, tired, and far from home.',
      setup: function () { charTraveller.classList.add('in'); }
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
      setup: function () { scene2.classList.add('walking'); }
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

  var storyWordTotal = beats.reduce(function (sum, beat) {
    return sum + wordCount(beat.text);
  }, 0);
  var storyCursor = 0;
  beats.forEach(function (beat) {
    beat.at = storyCursor;
    storyCursor += wordCount(beat.text) / storyWordTotal * STORY_END;
  });

  function showBeat(i) {
    beatIndex = i;
    if (current !== 1) goToScene(1);
    showCaption(beats[i].text);
    beats[i].setup();
    if (restTitle && storyChapters[i]) restTitle.textContent = storyChapters[i];
  }

  /* ---------- Scene 3: train ---------- */
  function enterTrain() {
    scene3.classList.add('running');
    if (restTitle) restTitle.textContent = 'The winter train';
    // Reduced-motion visitors choose the pace instead of waiting for a
    // moving train. The same absolute seek is used by the button.
    if (reducedMotion) showCTA('Continue', function () { seekTo(TRAIN_END); });
  }

  /* ---------- Scene 4: celebration ---------- */
  function enterCelebration() {
    scene4.classList.add('celebration-on');
    if (restTitle) restTitle.textContent = 'The light comes home';
    if (reducedMotion) showCTA('Continue', function () { seekTo(CELEBRATION_END); });
  }

  /* ---------- Scene 5: greeting ---------- */
  var greetingTimes = [];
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
  function revealGreetingLine(i) {
    // Seeking forwards also makes earlier lines visible.
    for (var j = 0; j < i; j++) greetLines[j].classList.add('in');
    var line = greetLines[i];
    if (!line) return;
    line.classList.add('in');
    if (reducedMotion) line.classList.add('instant');
    greetIndex = i + 1;
    scrollGreetingToEnd();
  }
  function scrollGreetingToEnd() {
    if (greeting && typeof greeting.scrollTo === 'function') {
      greeting.scrollTo({ top: greeting.scrollHeight, behavior: reducedMotion ? 'auto' : 'smooth' });
    }
  }
  function showFinale() {
    var wasShown = finale.classList.contains('show');
    finale.classList.add('show');
    greetIndex = greetLines.length;
    scrollGreetingToEnd();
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
    if (restTitle) restTitle.textContent = 'A wish for you';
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
    if (current !== 2 || !scene3.classList.contains('running')) return;
    var duration = Music.getDuration();
    var scale = duration ? duration / REFERENCE_DURATION : 1;
    var elapsed = Math.max(0, timelineTime - STORY_END);
    setTrainTiming(trainMove, 17, 0, elapsed, scale);
    setTrainTiming(trainFar, 20, 0, elapsed, scale);
    setTrainTiming(trainMid, 20, 0, elapsed, scale);
    setTrainTiming(trainForeground, 11, 0, elapsed, scale);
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
      clearContinuousAnimations();
    }
    if (i === 3) {
      scene4.classList.remove('celebration-on');
      scene4.querySelectorAll('.orn.lit, .tree-star.lit').forEach(function (el) {
        el.classList.remove('lit');
      });
    }
    if (i === 4) {
      greetLines.forEach(function (line) { line.classList.remove('in', 'instant'); });
      finale.classList.remove('show');
      finaleBurst = false;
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
    if (current !== i) {
      cleanupScene(current);
      current = i;
      scenes.forEach(function (scene, j) {
        scene.classList.toggle('active', j === i);
      });
      var enter = [null, null, enterTrain, enterCelebration, enterGreeting][i];
      if (enter) enter();
      var heading = scenes[i].querySelector('[tabindex="-1"]');
      if (heading) heading.focus({ preventScroll: true });
    }
    updateProgress(i);
    btnSkip.setAttribute('aria-label', (skipLabels[i] || 'Skip') + ' — go to next scene');
  }

  function resetVisuals() {
    hideCaption();
    hideCTA();
    captionText.textContent = '';
    scenes.forEach(function (scene) { scene.classList.remove('active'); });
    current = 0;
    scenes[0].classList.add('active');
    updateProgress(0);
    scene2.classList.remove('beat-5', 'beat-12', 'beat-14', 'walking');
    [charFox, charSnowman, charBird, charTraveller, charLantern, charBunny, charOwl].forEach(function (el) {
      el.classList.remove('in');
    });
    charTraveller.classList.remove('happy');
    charLantern.classList.remove('shared');
    scene3.classList.remove('running');
    clearContinuousAnimations();
    scene4.classList.remove('celebration-on');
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

    // Scene changes happen before captions at the same timestamp.
    add(STORY_END, 0, function () { goToScene(2); });
    add(STORY_END + 1.5, 2, function () {
      showCaption('Far away, a winter train raced through the snow — carrying everyone home for Christmas.');
    });
    add(STORY_END + 6.2, 2, function () {
      showCaption('Some journeys are remembered not because of where they take us, but because of the wonder we find along the way.');
    });
    add(TRAIN_END - 3.0, 2, function () {
      showCTA('Continue', function () { seekTo(TRAIN_END); });
    });
    add(TRAIN_END, 0, function () { goToScene(3); });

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
    add(TRAIN_END + 4.0, 2, function () {
      showCaption('And one by one, its branches began to glow… brighter than any star had ever shone.');
    });
    add(TRAIN_END + 7.2, 2, function () {
      showCaption('No one walked alone, and no light was wasted. That is how Christmas found its way back.');
    });
    add(CELEBRATION_END - 3.0, 2, function () {
      showCTA('Continue', function () { seekTo(CELEBRATION_END); });
    });
    add(CELEBRATION_END, 0, function () { goToScene(4); });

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
    processEvents(time);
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
    if (Music.hasEnded() && !reducedMotion) return REFERENCE_DURATION;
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
    if (clockRunning || pendingReplacement || !started || paused || autoPaused || reducedMotion || completed) return;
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
    if (!clockRunning || paused || autoPaused || reducedMotion || completed) return;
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
    if (Music.isPlaying()) Music.pause();
    btnPause.hidden = true;
    btnSkip.hidden = true;
  }

  function seekTo(time) {
    if (!started) return;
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
        if (!moved && Music.isPlaying()) Music.pause();
      }
    }
    seeking = false;
    if (time >= REFERENCE_DURATION) {
      completeJourney(true);
      return;
    }
    if (!paused && !autoPaused && !reducedMotion) startClock();
  }

  /* ---------- Advance / skip / replay ---------- */
  function advance() {
    if (current === 1) {
      var next = beatIndex + 1;
      if (next < beats.length) seekTo(beats[next].at);
      else seekTo(STORY_END);
    } else if (current === 2) {
      seekTo(TRAIN_END);
    } else if (current === 3) {
      seekTo(CELEBRATION_END);
    } else if (current === 4) {
      if (greetIndex < greetingTimes.length) seekTo(greetingTimes[greetIndex]);
      else if (!finale.classList.contains('show')) seekTo(FINALE_AT);
      else if (cta.hidden) seekTo(REPLAY_CTA_AT);
    }
  }
  function skip() {
    if (current === 1) seekTo(STORY_END);
    else if (current === 2) seekTo(TRAIN_END);
    else if (current === 3) seekTo(CELEBRATION_END);
    else if (current === 4) {
      seekTo(REFERENCE_DURATION);
      revealAll();
    }
  }
  function replay() {
    stopClock();
    started = false;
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
    tapHint.classList.remove('hide');
  }

  /* ---------- Pause / resume ---------- */
  function setPaused(p) {
    if (!started || completed || p === paused) return;
    if (p) {
      if (clockRunning) tick();
      if (completed) return;
      paused = true;
      updatePausedUI();
      stopClock();
      Snow.stop();
      Music.pause();
    } else {
      paused = false;
      if (pendingReplacement) {
        pendingReplacement.shouldPlay = started && !autoPaused && !completed;
      }
      updatePausedUI();
      if (!reducedMotion) Snow.start();
      if (Music.trackReady() && !Music.hasEnded()) Music.resume();
      resetFallback(timelineTime);
      startClock();
    }
  }

  /* ---------- Controls ---------- */
  btnBegin.addEventListener('click', function () {
    if (started) return;
    started = true;
    completed = false;
    btnPause.hidden = false;
    btnSkip.hidden = false;
    renderAt(0);
    Music.play(); // no-op if no track; never throws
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
    if (started && clockRunning && !paused && !autoPaused && !reducedMotion) tick();
    var progress = started ? timelineTime / REFERENCE_DURATION : 0;
    pendingReplacement = {
      progress: progress,
      shouldPlay: started && !paused && !autoPaused && !completed
    };
    stopClock();
    var source = Music.setSourceFromFile(f);
    if (pendingReplacement) pendingReplacement.source = source;
    musicNote.hidden = true;
    showToast('♪ Loading your music…');
  });

  function musicReady(source) {
    var replacement = pendingReplacement;
    // Ignore a canplay from a track that has already been replaced.
    if (replacement && replacement.source && source && source !== replacement.source) return;
    pendingReplacement = null;
    musicNote.hidden = true;
    var duration = Music.getDuration();
    if (!started) return;

    if (replacement) {
      // Preserve fractional journey progress, then map it onto the new
      // track's duration. This is the proportional visitor-music fit.
      var target = clampTime(replacement.progress * REFERENCE_DURATION);
      stopClock();
      renderAt(target);
      if (duration) Music.seek(replacement.progress * duration);
      resetFallback(target);
      if (target >= REFERENCE_DURATION) completeJourney(true);
      else if (replacement.shouldPlay && !paused && !autoPaused && !completed) {
        Music.play();
        startClock();
      }
    } else {
      // The default file may finish loading after Begin. Join it at the
      // current fallback position rather than restarting the story.
      if (duration && timelineTime > 0.05 && !Music.isPlaying()) {
        seeking = true;
        Music.seek(timelineTime * duration / REFERENCE_DURATION);
        seeking = false;
      }
      resetFallback(timelineTime);
      if (!paused && !autoPaused && !completed) {
        if (!Music.isPlaying()) Music.play();
        startClock();
      }
    }
    showToast('♪ Music ready');
  }
  Music.on('ready', musicReady);
  Music.on('missing', function (source) {
    if (pendingReplacement && pendingReplacement.source && source && source !== pendingReplacement.source) return;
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
    pendingReplacement = null;
    showToast('That file could not be played.');
    if (started && !paused && !autoPaused && !completed) {
      resetFallback(timelineTime);
      startClock();
    }
  });
  Music.on('timeupdate', function () {
    if (started && clockRunning && !paused && !autoPaused && !reducedMotion && !seeking) tick();
  });
  Music.on('durationchange', function () {
    if (!started) return;
    // Metadata can arrive after canplay. Rebase the fallback and let the
    // next audio tick join the new duration without a visual jump.
    resetFallback(timelineTime);
    syncContinuousAnimations();
  });
  Music.on('ended', function (source) {
    if (pendingReplacement && pendingReplacement.source && source && source !== pendingReplacement.source) return;
    if (!started || reducedMotion || paused || autoPaused || completed) return;
    stopClock();
    completeJourney();
  });

  btnPause.addEventListener('click', function () { setPaused(!paused); });
  btnSkip.addEventListener('click', skip);
  cta.addEventListener('click', function () { if (ctaCallback) ctaCallback(); });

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
  document.addEventListener('visibilitychange', function () {
    // snow.js has its own visibility listener; do not let it restart snow
    // while the visitor (or the journey) has explicitly paused everything.
    if (!document.hidden && (paused || autoPaused)) Snow.stop();
    if (document.hidden) {
      if (!paused && started && !autoPaused && !completed) {
        if (clockRunning) tick();
        if (completed) return;
        autoPaused = true;
        updatePausedUI();
        stopClock();
        Snow.stop();
        Music.pause();
      }
    } else if (autoPaused) {
      autoPaused = false;
      updatePausedUI();
      if (started && !paused && !completed) {
        if (!reducedMotion) Snow.start();
        if (Music.trackReady() && !Music.hasEnded()) Music.resume();
        resetFallback(timelineTime);
        startClock();
      }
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
  buildTimeline();
  updateProgress(0);
})();
