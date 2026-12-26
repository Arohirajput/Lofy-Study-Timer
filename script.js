const MODES = {
  focus: { label: 'Focus', minutes: 25 },
  short: { label: 'Short Break', minutes: 5 },
  long: { label: 'Long Break', minutes: 15 },
};

const BASE_TITLE = 'Lofy Study Timer';
const MIN_MINUTES = 1;
const MAX_MINUTES = 180;

const els = {
  body: document.body,
  minutesBtn: document.getElementById('minutesBtn'),
  seconds: document.getElementById('secondsDisplay'),
  minutesInput: document.getElementById('minutesInput'),
  timerDisplay: document.getElementById('timerDisplay'),
  modeLabel: document.getElementById('modeLabel'),
  startBtn: document.getElementById('startBtn'),
  resetBtn: document.getElementById('resetBtn'),
  skipBtn: document.getElementById('skipBtn'),
  snowToggle: document.getElementById('snowToggle'),
  snowman: document.getElementById('snowman'),
  snowmanParts: [...document.querySelectorAll('.snowman-part')],
  dots: [...document.querySelectorAll('#sessionDots .dot')],
  modeButtons: [...document.querySelectorAll('.mode-btn')],
  status: document.getElementById('statusMsg'),
  progressFill: document.getElementById('progressFill'),
  snowCanvas: document.getElementById('snowCanvas'),
};

const state = {
  mode: 'focus',
  durationMs: MODES.focus.minutes * 60 * 1000,
  remainingMs: MODES.focus.minutes * 60 * 1000,
  running: false,
  editing: false,
  endAt: 0,
  rafId: null,
  lastText: '',
  completedInCycle: 0,
  customMinutes: { focus: null, short: null, long: null },
};

function formatTime(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function render(ms) {
  const clamped = Math.max(0, ms);

  const text = formatTime(clamped);
  if (text !== state.lastText) {
    state.lastText = text;
    const [mm, ss] = text.split(':');
    if (!state.editing) els.minutesBtn.textContent = mm;
    els.seconds.textContent = ss;
    if (state.running) {
      document.title = `${text} · ${MODES[state.mode].label}`;
    }
  }

  // 1 → full progress line, 0 → empty
  const fraction = clamped / state.durationMs;
  els.progressFill.style.transform = `scaleX(${fraction.toFixed(4)})`;
  updateSnowman(1 - fraction);
}


function updateSnowman(progress) {
  const clamped = Math.max(0, Math.min(1, progress));
  els.snowmanParts.forEach((part) => {
    const should = clamped >= Number(part.dataset.at || 0);
    if (part._built !== should) {
      part._built = should;
      part.classList.toggle('is-built', should);
    }
  });
}

function tick() {
  const remaining = state.endAt - performance.now();

  if (remaining <= 0) {
    state.remainingMs = 0;
    render(0);
    finishSession();
    return;
  }

  state.remainingMs = remaining;
  render(remaining);
  state.rafId = requestAnimationFrame(tick);
}

function startTimer() {
  if (state.running) return;

  state.running = true;
  state.endAt = performance.now() + state.remainingMs;
  els.body.classList.add('is-running');
  els.startBtn.textContent = 'Pause';
  document.title = `${formatTime(state.remainingMs)} · ${MODES[state.mode].label}`;

  unlockAudio();
  burstFromElement(els.startBtn, 16, 1.1);
  state.rafId = requestAnimationFrame(tick);
}

function pauseTimer() {
  if (!state.running) return;

  state.running = false;
  cancelAnimationFrame(state.rafId);
  state.remainingMs = Math.max(0, state.endAt - performance.now());
  els.body.classList.remove('is-running');
  els.startBtn.textContent = 'Start';
  document.title = BASE_TITLE;
  render(state.remainingMs);
}

function toggleTimer() {
  if (state.running) pauseTimer();
  else startTimer();
}

function resetTimer() {
  if (state.editing) closeMinutesEditor(false);
  pauseTimer();
  state.remainingMs = state.durationMs;
  state.lastText = '';
  render(state.remainingMs);
}

function openMinutesEditor() {
  if (state.editing) return;
  pauseTimer();
  state.editing = true;
  wheelAccum = 0;

  const current = Math.max(MIN_MINUTES, Math.round(state.durationMs / 60000));
  els.minutesInput.value = current;
  els.minutesInput.style.width = `${Math.max(1, String(current).length) + 0.5}ch`;
  els.minutesBtn.hidden = true;
  els.minutesInput.hidden = false;
  els.minutesInput.focus();
  els.minutesInput.select();
}

function closeMinutesEditor(apply) {
  if (!state.editing) return;
  state.editing = false;
  wheelAccum = 0;

  let minutes = state.durationMs / 60000;
  if (apply) {
    const parsed = Math.round(Number(els.minutesInput.value));
    if (Number.isFinite(parsed) && parsed >= MIN_MINUTES && parsed <= MAX_MINUTES) {
      minutes = parsed;
    }
  }

  els.minutesInput.hidden = true;
  els.minutesBtn.hidden = false;

  state.customMinutes[state.mode] = minutes;
  state.durationMs = minutes * 60 * 1000;
  state.remainingMs = state.durationMs;
  state.lastText = '';
  render(state.remainingMs);
}

function playTick() {
  const ctx = unlockAudio();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = 'triangle';
  osc.frequency.setValueAtTime(1500, now);
  osc.frequency.exponentialRampToValueAtTime(650, now + 0.03);

  gain.gain.setValueAtTime(0.05, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);

  osc.connect(gain).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.05);
}

function hapticTick() {
  if (typeof navigator.vibrate === 'function') {
    try { navigator.vibrate(8); } catch (_) { /* ignore */ }
  }
  playTick();

  els.minutesInput.classList.remove('is-ticking');
  void els.minutesInput.offsetWidth;
  els.minutesInput.classList.add('is-ticking');
}

function stepMinutes(delta) {
  const current = Math.round(Number(els.minutesInput.value)) || MIN_MINUTES;
  const next = Math.min(MAX_MINUTES, Math.max(MIN_MINUTES, current + delta));
  if (next === current) return;

  els.minutesInput.value = next;
  els.minutesInput.style.width = `${String(next).length + 0.5}ch`;
  hapticTick();
}

const WHEEL_STEP = 36;
let wheelAccum = 0;
let wheelResetTimer = null;

function handleMinutesWheel(event) {
  if (!state.editing) return;
  event.preventDefault();

  wheelAccum += event.deltaY;
  if (wheelResetTimer) clearTimeout(wheelResetTimer);
  wheelResetTimer = setTimeout(() => { wheelAccum = 0; }, 180);

  const steps = Math.trunc(wheelAccum / WHEEL_STEP);
  if (steps === 0) return;

  wheelAccum -= steps * WHEEL_STEP;
  stepMinutes(-steps);
}

function setMode(mode) {
  if (state.editing) closeMinutesEditor(false);
  pauseTimer();

  state.mode = mode;
  const minutes = state.customMinutes[mode] ?? MODES[mode].minutes;
  state.durationMs = minutes * 60 * 1000;
  state.remainingMs = state.durationMs;
  state.lastText = '';

  els.body.dataset.mode = mode;
  els.modeLabel.textContent = MODES[mode].label;
  els.modeButtons.forEach((btn) => {
    const active = btn.dataset.mode === mode;
    btn.setAttribute('aria-selected', String(active));
    btn.tabIndex = active ? 0 : -1;
  });

  document.title = BASE_TITLE;
  render(state.remainingMs);
}

function nextMode() {
  if (state.mode === 'focus') {
    return state.completedInCycle >= 4 ? 'long' : 'short';
  }
  return 'focus';
}

function finishSession() {
  state.running = false;
  cancelAnimationFrame(state.rafId);
  els.body.classList.remove('is-running');
  els.startBtn.textContent = 'Start';

  els.body.classList.add('is-complete');
  setTimeout(() => els.body.classList.remove('is-complete'), 900);
  playChime();
  snowballBurst({ x: 0.5, y: 0.42 });

  if (state.mode === 'focus') {
    state.completedInCycle += 1;
    updateDots();
  } else if (state.mode === 'long') {
    state.completedInCycle = 0;
    updateDots();
  }

  const upcoming = nextMode();
  setMode(upcoming);

  if (upcoming === 'focus') {
    showStatus("Break's over — ready to focus?");
  } else if (upcoming === 'long') {
    showStatus('Four sessions done — enjoy a longer break.');
  } else {
    showStatus('Nice work, take a short break.');
  }
}

function skipSession() {
  setMode(nextMode());
}

function updateDots() {
  els.dots.forEach((dot, i) => {
    dot.classList.toggle('is-done', i < state.completedInCycle);
  });
}

let statusTimeout = null;

function showStatus(message) {
  els.status.textContent = message;
  els.status.classList.add('is-visible');
  clearTimeout(statusTimeout);
  statusTimeout = setTimeout(() => els.status.classList.remove('is-visible'), 4200);
}


let audioCtx = null;

function unlockAudio() {
  if (!audioCtx) {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    audioCtx = new AudioCtor();
  }
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

function playChime() {
  const ctx = unlockAudio();
  if (!ctx) return;

  const start = ctx.currentTime + 0.05;
  const notes = [523.25, 659.25, 783.99];

  notes.forEach((freq, i) => {
    const at = start + i * 0.14;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.value = freq;

    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.12, at + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.9);

    osc.connect(gain).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + 1);
  });
}


const SNOWBALL_COLORS = ['#ffffff', '#eef5ff', '#dce9fb', '#cfe0f7'];

function snowballBurst(origin) {
  if (typeof confetti !== 'function') return;
  confetti({
    particleCount: 90,
    spread: 85,
    startVelocity: 34,
    gravity: 0.8,
    ticks: 240,
    scalar: 1.5,
    shapes: ['circle'],
    colors: SNOWBALL_COLORS,
    origin: origin || { x: 0.5, y: 0.42 },
    disableForReducedMotion: true,
  });
}

function burstFromElement(el, count, scalar) {
  if (typeof confetti !== 'function') return;
  const rect = el.getBoundingClientRect();
  confetti({
    particleCount: count,
    spread: 55,
    startVelocity: 22,
    gravity: 0.7,
    ticks: 160,
    scalar: scalar,
    shapes: ['circle'],
    colors: SNOWBALL_COLORS,
    origin: {
      x: (rect.left + rect.width / 2) / window.innerWidth,
      y: (rect.top + rect.height / 2) / window.innerHeight,
    },
    disableForReducedMotion: true,
  });
}


const snow = {
  ctx: null,
  flakes: [],
  settled: [],
  targets: [],
  w: 0,
  h: 0,
  dpr: 1,
  enabled: true,
  lastTime: 0,
  frame: 0,
  rafId: null,
};

const MAX_SETTLED_PER_BOX = 150;
const MAX_SETTLED_TOTAL = 700;

function snowFlakeCount() {
  return window.innerWidth < 640 ? 42 : 78;
}

function makeFlake(randomY) {
  const big = Math.random() < 0.12; // a few chunky snowballs
  const r = big ? 3.6 + Math.random() * 2.6 : 1.1 + Math.random() * 2.2;
  return {
    x: Math.random() * snow.w,
    y: randomY ? Math.random() * snow.h : -12,
    r,
    vy: 26 + r * 12 + Math.random() * 24,
    vx: -9 + Math.random() * 18,
    sway: 8 + Math.random() * 18,
    phase: Math.random() * Math.PI * 2,
    phaseSpeed: 0.6 + Math.random() * 1.2,
  };
}

function resizeSnow() {
  const canvas = els.snowCanvas;
  if (!canvas || !snow.ctx) return;

  const dpr = Math.min(2, window.devicePixelRatio || 1);
  snow.dpr = dpr;
  snow.w = window.innerWidth;
  snow.h = window.innerHeight;
  canvas.width = Math.round(snow.w * dpr);
  canvas.height = Math.round(snow.h * dpr);
  snow.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  snow.settled = [];
  refreshSnowTargets();

  const want = snowFlakeCount();
  while (snow.flakes.length < want) snow.flakes.push(makeFlake(true));
  if (snow.flakes.length > want) snow.flakes.length = want;
}

function refreshSnowTargets() {
  const elements = document.querySelectorAll('[data-snow]');
  const next = [];

  elements.forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 8 || r.height < 4) return;

    const prev = snow.targets.find((t) => t.el === el);
    if (prev) {
      const moved =
        Math.abs(prev.rect.top - r.top) > 1 ||
        Math.abs(prev.rect.left - r.left) > 1 ||
        Math.abs(prev.rect.width - r.width) > 1;
      if (moved) {
        snow.settled = snow.settled.filter((s) => s.el !== el);
      }
    }

    next.push({
      el,
      rect: { top: r.top, left: r.left, right: r.right, bottom: r.bottom, width: r.width, height: r.height },
    });
  });

  snow.targets = next;
}

function settleFlake(flake, target) {
  const onBox = snow.settled.filter((s) => s.el === target.el).length;
  if (onBox >= MAX_SETTLED_PER_BOX || snow.settled.length >= MAX_SETTLED_TOTAL) return;
  snow.settled.push({
    x: flake.x,
    y: target.rect.top - flake.r * 0.4,
    r: Math.min(flake.r * 0.9, 5),
    el: target.el,
    born: performance.now(),
  });
}

function drawSettled(ctx, now) {
  for (const s of snow.settled) {
    const age = Math.min(1, (now - s.born) / 180);
    const r = s.r * (0.5 + 0.5 * age);
    ctx.beginPath();
    ctx.arc(s.x, s.y + r * 0.25, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(196, 214, 238, 0.75)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
    ctx.fill();
  }
}

function updateFlakes(ctx, dt) {
  const { w, h } = snow;

  for (const f of snow.flakes) {
    const prevY = f.y;

    f.phase += f.phaseSpeed * dt;
    f.x += (f.vx + Math.sin(f.phase) * f.sway) * dt;
    f.y += f.vy * dt;

    if (f.y > prevY) {
      for (const t of snow.targets) {
        const r = t.rect;
        if (f.x >= r.left + 3 && f.x <= r.right - 3 && prevY + f.r <= r.top + 1 && f.y + f.r >= r.top) {
          settleFlake(f, t);
          f.y = -12;
          f.x = Math.random() * w;
          break;
        }
      }
    }

    if (f.y > h + 12) {
      f.y = -12;
      f.x = Math.random() * w;
    }
    if (f.x < -16) f.x = w + 12;
    if (f.x > w + 16) f.x = -12;

    ctx.beginPath();
    ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
    ctx.fillStyle = f.r > 3.4 ? 'rgba(255, 255, 255, 0.95)' : 'rgba(255, 255, 255, 0.85)';
    ctx.fill();
  }
}

function snowTick(now) {
  const dt = Math.min(0.05, (now - snow.lastTime) / 1000 || 0.016);
  snow.lastTime = now;
  snow.frame += 1;

  if (snow.frame % 30 === 0) refreshSnowTargets();

  const ctx = snow.ctx;
  if (ctx) {
    ctx.clearRect(0, 0, snow.w, snow.h);
    if (snow.enabled) {
      drawSettled(ctx, now);
      updateFlakes(ctx, dt);
    }
  }

  snow.rafId = requestAnimationFrame(snowTick);
}

function initSnow() {
  if (!els.snowCanvas) return;
  snow.ctx = els.snowCanvas.getContext('2d');
  if (!snow.ctx) return;

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    snow.enabled = false;
    els.body.classList.add('snow-off');
    els.snowToggle.setAttribute('aria-pressed', 'false');
  }

  resizeSnow();
  window.addEventListener('resize', resizeSnow);

  snow.lastTime = performance.now();
  snow.rafId = requestAnimationFrame(snowTick);
}

function toggleSnow() {
  snow.enabled = !snow.enabled;
  els.body.classList.toggle('snow-off', !snow.enabled);
  els.snowToggle.setAttribute('aria-pressed', String(snow.enabled));
}

function createSparkles() {
  const layer = document.getElementById('sparkles');
  if (!layer) return;

  const count = 18;
  for (let i = 0; i < count; i++) {
    const sparkle = document.createElement('span');
    sparkle.className = 'sparkle';

    const size = 3 + Math.random() * 4;
    sparkle.style.left = `${Math.random() * 100}%`;
    sparkle.style.top = `${10 + Math.random() * 80}%`;
    sparkle.style.setProperty('--size', `${size.toFixed(1)}px`);
    sparkle.style.setProperty('--dur', `${(4.5 + Math.random() * 5).toFixed(2)}s`);
    sparkle.style.setProperty('--delay', `${(-Math.random() * 8).toFixed(2)}s`);

    layer.appendChild(sparkle);
  }
}

function bindEvents() {
  els.startBtn.addEventListener('click', toggleTimer);
  els.resetBtn.addEventListener('click', resetTimer);
  els.skipBtn.addEventListener('click', skipSession);
  els.minutesBtn.addEventListener('click', openMinutesEditor);

  els.minutesInput.addEventListener('input', () => {
    const len = Math.max(1, els.minutesInput.value.length);
    els.minutesInput.style.width = `${len + 0.5}ch`;
  });

  els.minutesInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      closeMinutesEditor(true);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      closeMinutesEditor(false);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      stepMinutes(1);
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      stepMinutes(-1);
    }
  });

  els.minutesInput.addEventListener('blur', () => closeMinutesEditor(true));
  els.timerDisplay.addEventListener('wheel', handleMinutesWheel, { passive: false });

  els.modeButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.mode !== state.mode) setMode(btn.dataset.mode);
    });
  });

  els.snowToggle.addEventListener('click', toggleSnow);
  els.snowman.addEventListener('click', () => {
    burstFromElement(els.snowman, 42, 1.5);
  });

  document.addEventListener('keydown', (event) => {
    if (state.editing) return;
    if (event.target instanceof Element && event.target.closest('button')) return;

    if (event.code === 'Space') {
      event.preventDefault();
      toggleTimer();
    } else if (event.key.toLowerCase() === 'r') {
      resetTimer();
    }
  });

  document.querySelectorAll('button').forEach((btn) => {
    btn.addEventListener('click', (event) => {
      if (event.detail > 0) btn.blur();
    });
  });
}

setMode('focus');
updateDots();
createSparkles();
initSnow();
bindEvents();
