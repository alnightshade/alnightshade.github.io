/* A.L. Nightshade — rainy-night mode
   One tap: falling rain, a warm lamplight glow, and soft rain sound.
   Self-contained: no libraries, no trackers. Audio starts only on the
   reader's tap and stops with the same toggle. Readers who prefer
   reduced motion get the glow and sound, but no falling rain. */
(function () {
  "use strict";

  var button = document.getElementById("rainy-night-toggle");
  if (!button) return;

  var reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  var on = false;

  /* --- soft rain sound, synthesized in the browser (no audio file) ---
     Filtered noise: a low, warm rain body with a faint patter on top and
     a slow swell, like rain easing and returning. Starts only on a tap. */
  var audioCtx = null;
  var rainGain = null;
  var rainNodes = null;

  function buildRain() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    if (!audioCtx) {
      audioCtx = new AC();
      rainGain = audioCtx.createGain();
      rainGain.gain.value = 0;
      rainGain.connect(audioCtx.destination);
    }
    if (rainNodes) return true;
    var seconds = 4;
    var buffer = audioCtx.createBuffer(1, audioCtx.sampleRate * seconds, audioCtx.sampleRate);
    var data = buffer.getChannelData(0);
    var last = 0;
    for (var i = 0; i < data.length; i++) {
      var white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02; /* pink-ish */
      data[i] = last * 3.2;
    }
    var body = audioCtx.createBufferSource();
    body.buffer = buffer;
    body.loop = true;
    var bodyFilter = audioCtx.createBiquadFilter();
    bodyFilter.type = "lowpass";
    bodyFilter.frequency.value = 900;
    var patter = audioCtx.createBufferSource();
    patter.buffer = buffer;
    patter.loop = true;
    patter.playbackRate.value = 1.7;
    var patterFilter = audioCtx.createBiquadFilter();
    patterFilter.type = "bandpass";
    patterFilter.frequency.value = 3200;
    var patterGain = audioCtx.createGain();
    patterGain.gain.value = 0.05;
    var swell = audioCtx.createOscillator();
    swell.frequency.value = 1 / 15;
    var swellGain = audioCtx.createGain();
    swellGain.gain.value = 0.04;
    swell.connect(swellGain);
    body.connect(bodyFilter).connect(rainGain);
    patter.connect(patterFilter).connect(patterGain).connect(rainGain);
    swellGain.connect(rainGain.gain);
    body.start();
    patter.start();
    swell.start();
    rainNodes = { body: body, patter: patter, swell: swell };
    return true;
  }

  function startAudio() {
    try {
      if (!buildRain()) return;
      if (audioCtx.state === "suspended") audioCtx.resume();
      var t = audioCtx.currentTime;
      rainGain.gain.cancelScheduledValues(t);
      rainGain.gain.setValueAtTime(rainGain.gain.value, t);
      rainGain.gain.linearRampToValueAtTime(0.5, t + 1.2);
    } catch (e) { /* sound unavailable; rain and glow still work */ }
  }

  function stopAudio() {
    if (!audioCtx || !rainGain) return;
    var t = audioCtx.currentTime;
    rainGain.gain.cancelScheduledValues(t);
    rainGain.gain.setValueAtTime(rainGain.gain.value, t);
    rainGain.gain.linearRampToValueAtTime(0, t + 0.8);
  }

  /* --- falling rain (canvas overlay, never blocks clicks) --- */
  var canvas = null;
  var ctx = null;
  var drops = [];
  var rafId = null;
  var lastTime = 0;

  function makeDrop(width, height, anywhere) {
    return {
      x: Math.random() * (width + 60) - 30,
      y: anywhere ? Math.random() * height : -30 - Math.random() * 60,
      len: 12 + Math.random() * 16,
      speed: 520 + Math.random() * 380,
      drift: -70 - Math.random() * 40,
      alpha: 0.12 + Math.random() * 0.3
    };
  }

  function sizeCanvas() {
    if (!canvas) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var count = Math.round(Math.min(130, Math.max(45, window.innerWidth / 11)));
    drops = [];
    for (var i = 0; i < count; i++) {
      drops.push(makeDrop(window.innerWidth, window.innerHeight, true));
    }
  }

  function drawRain(now) {
    if (!on) return;
    var dt = Math.min(0.05, (now - lastTime) / 1000 || 0.016);
    lastTime = now;
    var w = window.innerWidth;
    var h = window.innerHeight;
    ctx.clearRect(0, 0, w, h);
    ctx.lineWidth = 1;
    ctx.lineCap = "round";
    for (var i = 0; i < drops.length; i++) {
      var d = drops[i];
      d.y += d.speed * dt;
      d.x += d.drift * dt;
      if (d.y - d.len > h) drops[i] = d = makeDrop(w, h, false);
      ctx.strokeStyle = "rgba(170, 200, 255, " + d.alpha.toFixed(3) + ")";
      ctx.beginPath();
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x - d.drift * 0.022, d.y - d.len);
      ctx.stroke();
    }
    rafId = window.requestAnimationFrame(drawRain);
  }

  function startRain() {
    if (reducedMotion.matches) return;
    if (!canvas) {
      canvas = document.createElement("canvas");
      canvas.className = "rain-canvas";
      canvas.setAttribute("aria-hidden", "true");
      document.body.appendChild(canvas);
      ctx = canvas.getContext("2d");
      window.addEventListener("resize", sizeCanvas);
    }
    sizeCanvas();
    canvas.classList.add("visible");
    lastTime = 0;
    window.cancelAnimationFrame(rafId);
    rafId = window.requestAnimationFrame(drawRain);
  }

  function stopRain() {
    window.cancelAnimationFrame(rafId);
    rafId = null;
    if (canvas) {
      canvas.classList.remove("visible");
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    }
  }

  /* Pause the animation while the tab is hidden; resume if still on. */
  document.addEventListener("visibilitychange", function () {
    if (!on) return;
    if (document.hidden) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    } else if (!reducedMotion.matches && canvas) {
      lastTime = 0;
      rafId = window.requestAnimationFrame(drawRain);
    }
  });

  /* If the reader turns reduced motion on mid-rain, stop the rain. */
  if (typeof reducedMotion.addEventListener === "function") {
    reducedMotion.addEventListener("change", function () {
      if (on && reducedMotion.matches) stopRain();
      else if (on) startRain();
    });
  }

  /* --- the toggle itself --- */
  function setMode(next) {
    on = next;
    document.body.classList.toggle("rainy-night", on);
    button.setAttribute("aria-pressed", on ? "true" : "false");
    button.innerHTML = on
      ? "&#9728;&#65038; Turn off the rain"
      : "&#127783;&#65038; Rainy-night mode";
    if (on) {
      startRain();
      startAudio();
    } else {
      stopRain();
      stopAudio();
    }
  }

  button.addEventListener("click", function () { setMode(!on); });
})();
