document.addEventListener('DOMContentLoaded', () => {

  // ─── State ────────────────────────────────────────────────────────────────

  let isUnlocked = false;
  let mouseX = window.innerWidth / 2;
  let mouseY = window.innerHeight / 2;
  let pupilCurrentX = 0;
  let pupilCurrentY = 0;
  let irisCurrentX = 0;
  let irisCurrentY = 0;
  let isButtonHovered = false;
  let hoverOutTimer = null;
  let blinkTimer = null;
  let isMusicPlaying = false;
  let musicFadeRaf = null;
  let windFadeRaf = null;

  // ─── DOM References ───────────────────────────────────────────────────────

  const cursorContainer = document.getElementById('cursor-container');
  const contentWrapper = document.getElementById('content-wrapper');
  const overlay = document.getElementById('overlay');
  const clickText = document.getElementById('click-text');
  const clickLine = document.getElementById('click-line');
  const eyeWrapper = document.getElementById('eye-wrapper');
  const eyeIris = document.getElementById('eye-iris');
  const eyePupil = document.getElementById('eye-pupil');
  const eyelidContours = document.querySelectorAll('.eyelid-contour');
  const sciButtons = document.querySelectorAll('.sci-btn');
  const musicProgressFill = document.getElementById('music-progress-fill');
  const musicToggleBtn = document.getElementById('music-toggle-btn');
  const musicToggleText = document.getElementById('music-toggle-text');

  // ─── Audio Engine ─────────────────────────────────────────────────────────

  // An AudioContext is created on first user gesture to satisfy browser
  // autoplay policy. Actual playback uses HTMLAudioElement for simplicity.
  let audioCtx = null;

  function initAudioContext() {
    if (!audioCtx) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass) {
        audioCtx = new AudioContextClass();
      }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
  }

  // Background music: single track (no reverb/echo layers).
  const MUSIC_SRC = 'assets/audio/Pokemon SilverGoldCrystal - National Park.mp3';
  const TARGET_MUSIC_VOL = 0.45;
  const TARGET_WIND_VOL = 0.1;

  const bgMusic = new Audio(MUSIC_SRC);
  bgMusic.loop = true;
  bgMusic.volume = 0;

  const windAudio = new Audio('assets/audio/wind.mp3');
  windAudio.loop = true;
  windAudio.volume = 0;

  function fadeMusicIn(duration = 2000) {
    if (musicFadeRaf) cancelAnimationFrame(musicFadeRaf);

    bgMusic.play().catch(() => { });

    const startVol = bgMusic.volume;
    const startTime = performance.now();

    function step(now) {
      const progress = Math.min((now - startTime) / duration, 1);
      const eased = 1 - (1 - progress) * (1 - progress); // ease-out quad

      bgMusic.volume = Math.max(0, startVol + (TARGET_MUSIC_VOL - startVol) * eased);

      if (progress < 1) {
        musicFadeRaf = requestAnimationFrame(step);
      } else {
        bgMusic.volume = TARGET_MUSIC_VOL;
        musicFadeRaf = null;
      }
    }

    musicFadeRaf = requestAnimationFrame(step);
  }

  function fadeMusicOut(duration = 450) {
    if (musicFadeRaf) cancelAnimationFrame(musicFadeRaf);

    const startVol = bgMusic.volume;
    const startTime = performance.now();

    function step(now) {
      const progress = Math.min((now - startTime) / duration, 1);

      bgMusic.volume = Math.max(0, startVol * (1 - progress));

      if (progress < 1) {
        musicFadeRaf = requestAnimationFrame(step);
      } else {
        bgMusic.pause();
        bgMusic.volume = 0;
        musicFadeRaf = null;
      }
    }

    musicFadeRaf = requestAnimationFrame(step);
  }

  function fadeWindIn(duration = 750) {
    if (windFadeRaf) cancelAnimationFrame(windFadeRaf);

    windAudio.play().catch(() => { });
    const startVol = windAudio.volume;
    const startTime = performance.now();

    function step(now) {
      const progress = Math.min((now - startTime) / duration, 1);
      const eased = 1 - (1 - progress) * (1 - progress);

      windAudio.volume = Math.max(0, startVol + (TARGET_WIND_VOL - startVol) * eased);

      if (progress < 1) {
        windFadeRaf = requestAnimationFrame(step);
      } else {
        windAudio.volume = TARGET_WIND_VOL;
        windFadeRaf = null;
      }
    }

    windFadeRaf = requestAnimationFrame(step);
  }

  function fadeWindOut(duration = 450) {
    if (windFadeRaf) cancelAnimationFrame(windFadeRaf);

    const startVol = windAudio.volume;
    const startTime = performance.now();

    function step(now) {
      const progress = Math.min((now - startTime) / duration, 1);

      windAudio.volume = Math.max(0, startVol * (1 - progress));

      if (progress < 1) {
        windFadeRaf = requestAnimationFrame(step);
      } else {
        windAudio.pause();
        windAudio.volume = 0;
        windFadeRaf = null;
      }
    }

    windFadeRaf = requestAnimationFrame(step);
  }

  // One-shot sound effects: use a small pool to prevent clipping on rapid
  // hovers. Each slot is re-used round-robin instead of creating new instances.
  const HOVER_POOL_SIZE = 3;
  const hoverPool = Array.from({ length: HOVER_POOL_SIZE }, () => {
    const a = new Audio('assets/audio/hover.mp3');
    a.volume = 0.35;
    return a;
  });
  let hoverPoolIndex = 0;

  function playHoverSound() {
    try {
      const audio = hoverPool[hoverPoolIndex];
      hoverPoolIndex = (hoverPoolIndex + 1) % HOVER_POOL_SIZE;
      audio.currentTime = 0;
      audio.play().catch(() => { });
    } catch (_) { }
  }

  const enterAudio = new Audio('assets/audio/enter.mp3');
  enterAudio.volume = 0.45;

  function playEnterSound() {
    try {
      enterAudio.currentTime = 0;
      enterAudio.play().catch(() => { });
    } catch (_) { }
  }

  // ─── Dynamic DOM Setup ────────────────────────────────────────────────────

  // Live clock in the browser tab title.
  function updateTitleClock() {
    document.title = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });
  }
  updateTitleClock();
  setInterval(updateTitleClock, 1000);

  // Scatter effect: split "Click Anywhere" into individual <span> characters,
  // each pre-assigned randomised fling transform variables for use by CSS.
  function setupScatterLetters() {
    if (!clickText) return;

    const rawText = clickText.textContent.trim();
    clickText.textContent = '';

    for (let i = 0; i < rawText.length; i++) {
      const char = rawText[i];
      const span = document.createElement('span');
      span.className = 'scatter-char';

      if (char === ' ') {
        span.innerHTML = '&nbsp;';
        span.style.width = '0.35em';
      } else {
        span.textContent = char;
      }

      const angle = Math.random() * Math.PI * 2;
      const distance = 160 + Math.random() * 320;
      const tx = Math.round(Math.cos(angle) * distance);
      const ty = Math.round(Math.sin(angle) * distance);
      const rot = Math.round((Math.random() - 0.5) * 600);
      const scale = (0.2 + Math.random() * 1.3).toFixed(2);
      const duration = (0.7 + Math.random() * 0.35).toFixed(2);

      span.style.setProperty('--tx', `${tx}px`);
      span.style.setProperty('--ty', `${ty}px`);
      span.style.setProperty('--rot', `${rot}deg`);
      span.style.setProperty('--scale', scale);
      span.style.setProperty('--duration', `${duration}s`);

      clickText.appendChild(span);
    }
  }

  setupScatterLetters();

  // ─── Eye Tracking & Render Loop ───────────────────────────────────────────

  function updateEyeTracking() {
    if (!eyeWrapper || !eyePupil || !eyeIris) return;

    const rect = eyeWrapper.getBoundingClientRect();
    const eyeCenterX = rect.left + rect.width / 2;
    const eyeCenterY = rect.top + rect.height / 2;

    const dx = mouseX - eyeCenterX;
    const dy = mouseY - eyeCenterY;
    const angle = Math.atan2(dy, dx);
    const dampFactor = Math.min(Math.hypot(dx, dy) / 240, 1);

    // Iris follows with gentle lag (10% lerp per frame).
    const targetIrisX = Math.cos(angle) * 7 * dampFactor;
    const targetIrisY = Math.sin(angle) * 7 * dampFactor;
    irisCurrentX += (targetIrisX - irisCurrentX) * 0.10;
    irisCurrentY += (targetIrisY - irisCurrentY) * 0.10;

    eyeIris.setAttribute(
      'transform',
      `translate(${(100 + irisCurrentX).toFixed(2)}, ${(50 + irisCurrentY).toFixed(2)})`
    );

    // Pupil follows with slightly faster lag (14% lerp per frame) and wider range.
    const targetPupilX = Math.cos(angle) * 17 * dampFactor;
    const targetPupilY = Math.sin(angle) * 17 * dampFactor;
    pupilCurrentX += (targetPupilX - pupilCurrentX) * 0.14;
    pupilCurrentY += (targetPupilY - pupilCurrentY) * 0.14;

    eyePupil.setAttribute(
      'transform',
      `translate(${(100 + pupilCurrentX).toFixed(2)}, ${(50 + pupilCurrentY).toFixed(2)})`
    );
  }

  function render() {
    updateEyeTracking();

    if (musicProgressFill && bgMusic.duration) {
      musicProgressFill.style.width =
        `${((bgMusic.currentTime / bgMusic.duration) * 100).toFixed(2)}%`;
    }

    requestAnimationFrame(render);
  }

  requestAnimationFrame(render);

  // ─── Blink ────────────────────────────────────────────────────────────────

  function triggerBlink() {
    eyelidContours.forEach((contour) => {
      contour.classList.add('blink-anim');
    });

    setTimeout(() => {
      eyelidContours.forEach((contour) => {
        contour.classList.remove('blink-anim');
      });
    }, 480);
  }

  function resetBlinkTimer() {
    clearTimeout(blinkTimer);
    blinkTimer = setTimeout(() => {
      triggerBlink();
      resetBlinkTimer();
    }, isButtonHovered ? 7250 : 4000);
  }

  resetBlinkTimer();

  // ─── Device Orientation (mobile eye tracking) ─────────────────────────────

  function handleOrientation(e) {
    if (!eyeWrapper || (e.gamma === null && e.beta === null)) return;

    const rect = eyeWrapper.getBoundingClientRect();
    const eyeCenterX = rect.left + rect.width / 2;
    const eyeCenterY = rect.top + rect.height / 2;

    const tiltX = Math.max(-1, Math.min(1, (e.gamma || 0) / 25));
    const tiltY = Math.max(-1, Math.min(1, ((e.beta || 45) - 45) / 25));

    mouseX = eyeCenterX + tiltX * 180;
    mouseY = eyeCenterY + tiltY * 180;
  }

  function requestOrientationPermission() {
    if (
      typeof DeviceOrientationEvent !== 'undefined' &&
      typeof DeviceOrientationEvent.requestPermission === 'function'
    ) {
      DeviceOrientationEvent.requestPermission()
        .then((state) => {
          if (state === 'granted') {
            window.addEventListener('deviceorientation', handleOrientation);
          }
        })
        .catch(() => { });
    } else if (window.DeviceOrientationEvent) {
      window.addEventListener('deviceorientation', handleOrientation);
    }
  }

  // ─── Link Resolution ──────────────────────────────────────────────────────

  // Fetch URLs from local text files; cache results and fall back to hardcoded
  // href if the file is unavailable (e.g., running without a local server).
  const linkCache = {};

  async function resolveLink(filename, fallbackUrl) {
    if (linkCache[filename]) return linkCache[filename];

    try {
      const response = await fetch(`${filename}?t=${Date.now()}`);
      if (response.ok) {
        const text = await response.text();
        const trimmed = text.trim();
        if (trimmed.length > 0) {
          linkCache[filename] = trimmed;
          return trimmed;
        }
      }
    } catch (_) { }

    linkCache[filename] = fallbackUrl;
    return fallbackUrl;
  }

  // Warm the cache on load so clicks feel instant.
  sciButtons.forEach((btn) => {
    if (btn.dataset.file) resolveLink(btn.dataset.file, btn.dataset.fallback);
  });

  // ─── Event Listeners ──────────────────────────────────────────────────────

  // Custom cursor position.
  document.addEventListener('mousemove', (e) => {
    mouseX = e.clientX;
    mouseY = e.clientY;
    if (cursorContainer) {
      cursorContainer.style.transform = `translate3d(${mouseX}px, ${mouseY}px, 0)`;
    }
  });

  // Unlock on first click or touch.
  function triggerUnlock() {
    if (isUnlocked) return;
    isUnlocked = true;

    initAudioContext();
    requestOrientationPermission();
    playEnterSound();

    isMusicPlaying = true;
    if (musicToggleText) musicToggleText.textContent = 'PAUSE';
    fadeMusicIn(2200);

    // Fling each scatter character outward with a staggered delay.
    document.querySelectorAll('.scatter-char').forEach((char, index) => {
      setTimeout(() => char.classList.add('flung'), index * 10);
    });

    if (clickLine) clickLine.classList.add('flung');
    if (contentWrapper) contentWrapper.classList.replace('blurred', 'unblurred');

    if (overlay) {
      overlay.classList.add('dismissed');
      setTimeout(() => { overlay.style.display = 'none'; }, 1000);
    }
  }

  window.addEventListener('click', () => { if (!isUnlocked) triggerUnlock(); });
  window.addEventListener('touchstart', () => { if (!isUnlocked) triggerUnlock(); }, { passive: true });

  // Social link buttons.
  sciButtons.forEach((btn) => {
    const { file: filename, fallback } = btn.dataset;

    btn.addEventListener('mouseenter', () => {
      const wasHovered = isButtonHovered;
      isButtonHovered = true;

      clearTimeout(hoverOutTimer);
      hoverOutTimer = null;

      document.body.classList.add('cursor-hover', 'btn-hovered');
      playHoverSound();

      if (!wasHovered) resetBlinkTimer();
    });

    btn.addEventListener('mouseleave', () => {
      document.body.classList.remove('cursor-hover');

      clearTimeout(hoverOutTimer);
      hoverOutTimer = setTimeout(() => {
        document.body.classList.remove('btn-hovered');
        isButtonHovered = false;
        hoverOutTimer = null;
        resetBlinkTimer();
      }, 50);
    });

    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const url = await resolveLink(filename, fallback);
      if (url) window.open(url, '_blank', 'noopener,noreferrer');
    });
  });

  // Music toggle button.
  if (musicToggleBtn) {
    musicToggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      initAudioContext();

      if (isMusicPlaying) {
        isMusicPlaying = false;
        if (musicToggleText) musicToggleText.textContent = 'PLAY';
        fadeMusicOut(450);
        fadeWindIn(750);
      } else {
        isMusicPlaying = true;
        if (musicToggleText) musicToggleText.textContent = 'PAUSE';
        fadeWindOut(450);
        fadeMusicIn(1400);
      }
    });

    musicToggleBtn.addEventListener('mouseenter', () => {
      document.body.classList.add('cursor-hover');
    });
    musicToggleBtn.addEventListener('mouseleave', () => {
      document.body.classList.remove('cursor-hover');
    });
  }

});
