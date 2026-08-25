/* ============================================================
   VIPRINT — Press Rush
   Mini-lojë arcade: kap fletët e shtypura, shmang bojën!
   Kontrollet: miu / gishti / shigjetat ← →   ·   F = ekran i plotë
   ============================================================ */
(function () {
  'use strict';

  const openBtn  = document.getElementById('gameBtn');
  const modal    = document.getElementById('gameModal');
  const closeBtn = document.getElementById('gameClose');
  const canvas   = document.getElementById('gameCanvas');
  if (!openBtn || !modal || !canvas) return;

  const ctx = canvas.getContext('2d');
  const stage = document.getElementById('gameStage');

  // HUD
  const elScore = document.getElementById('gScore');
  const elHigh  = document.getElementById('gHigh');
  const elLives = document.getElementById('gLives');
  const elLevel = document.getElementById('gLevel');
  const elCombo = document.getElementById('gCombo');
  const muteBtn = document.getElementById('gMute');
  const fsBtn   = document.getElementById('gFull');
  const pauseBtn = document.getElementById('gPause');
  const elTime   = document.getElementById('gTime');

  // Pause overlay
  const pauseCard  = document.getElementById('gPauseCard');
  const resumeBtn  = document.getElementById('gResumeBtn');
  const restartBtn = document.getElementById('gRestartBtn');
  const overTitle  = document.getElementById('gOverTitle');

  // Overlays
  const startCard = document.getElementById('gStart');
  const overCard  = document.getElementById('gOver');
  const startBtn  = document.getElementById('gStartBtn');
  const againBtn  = document.getElementById('gAgainBtn');
  const finalScore = document.getElementById('gFinalScore');
  const finalNote  = document.getElementById('gFinalNote');

  const HIGH_KEY = 'viprint_press_rush_high';
  const TIME_START = 60; // sekonda për të mbledhur sa më shumë pikë
  const INK = ['#00AEEF', '#EC008C', '#F5DE0B', '#22262f']; // C M Y K

  let W = 480, H = 640, dpr = 1;
  // The play lane is capped and centred, so fullscreen on a 34" ultrawide plays
  // exactly like a small window — the canvas either side is press housing.
  const FIELD_MAX = 1000;
  let fieldW = 480, fieldX = 0;
  // scale factors so the game stays balanced from a phone to a 4K fullscreen field
  let densityScale = 1, fallScale = 1, itemScale = 1;

  let state = 'idle';           // idle | playing | over
  let paused = false;
  let timeLeft = TIME_START;
  let muted = false;
  let raf = null, lastT = 0;

  let tray = null, items = [], particles = [];
  let score, lives, level, combo, bestCombo, spawnGap, spawnT, elapsed;
  let high = Number(localStorage.getItem(HIGH_KEY) || 0);
  const keys = { left: false, right: false };

  function clamp(v, lo, hi) { return Math.min(Math.max(v, lo), hi); }
  function trayWidth() { return clamp(fieldW * 0.14, 100, 190); }

  /* ---------------- Audio (tiny WebAudio blips) ---------------- */
  let actx = null;
  function beep(freq, dur, type, vol) {
    if (muted) return;
    try {
      if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = type || 'square';
      o.frequency.value = freq;
      g.gain.value = vol || 0.05;
      o.connect(g); g.connect(actx.destination);
      const t = actx.currentTime;
      g.gain.setValueAtTime(g.gain.value, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (dur || 0.08));
      o.start(t); o.stop(t + (dur || 0.08));
    } catch (e) { /* audio not available — ignore */ }
  }

  /* ---------------- Fullscreen ---------------- */
  function fsElement() {
    return document.fullscreenElement || document.webkitFullscreenElement || null;
  }
  function requestFs(el) {
    const fn = el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen;
    if (!fn) return Promise.reject(new Error('unsupported'));
    try {
      const p = fn.call(el);
      return p && typeof p.then === 'function' ? p : Promise.resolve();
    } catch (e) { return Promise.reject(e); }
  }
  function exitFs() {
    const fn = document.exitFullscreen || document.webkitExitFullscreen || document.msExitFullscreen;
    if (fsElement() && fn) {
      try {
        const p = fn.call(document);
        if (p && typeof p.catch === 'function') p.catch(function () {});
      } catch (e) { /* ignore */ }
    }
  }
  function toggleFs() {
    if (fsElement()) exitFs();
    // If blocked (sandboxed iframe, permissions), the CSS overlay still fills the viewport.
    else requestFs(modal).catch(function () {});
  }
  function syncFsBtn() {
    if (!fsBtn) return;
    const on = !!fsElement();
    fsBtn.textContent = on ? '⤡' : '⛶';
    fsBtn.setAttribute('aria-label', on ? 'Dil nga ekrani i plotë' : 'Ekran i plotë');
  }
  ['fullscreenchange', 'webkitfullscreenchange'].forEach(function (evt) {
    document.addEventListener(evt, function () {
      syncFsBtn();
      // the element box changes after the transition — resize on the next frame
      requestAnimationFrame(resize);
    });
  });

  /* ---------------- Sizing ---------------- */
  function resize() {
    const r = stage.getBoundingClientRect();
    W = Math.max(280, Math.round(r.width));
    H = Math.max(320, Math.round(r.height));
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // centre a capped play lane inside the (possibly huge) canvas
    fieldW = Math.min(W, FIELD_MAX);
    fieldX = Math.round((W - fieldW) / 2);

    // balance is tuned against the LANE, not the whole screen
    densityScale = clamp(620 / fieldW, 0.55, 1);
    fallScale    = clamp(H / 640, 0.7, 1.55);
    itemScale    = clamp(H / 700, 0.85, 1.5);

    if (tray) {
      tray.w = trayWidth();
      tray.y = H - Math.round(46 * clamp(H / 640, 1, 1.35));
      tray.x = clamp(tray.x, fieldX + tray.w / 2, fieldX + fieldW - tray.w / 2);
    }
    if (state !== 'playing') draw();
  }
  window.addEventListener('resize', resize);

  /* ---------------- Game lifecycle ---------------- */
  function reset() {
    tray = { x: fieldX + fieldW / 2, y: H - 46, w: trayWidth(), h: 14, vx: 0 };
    items = [];
    particles = [];
    score = 0; lives = 3; level = 1; combo = 0; bestCombo = 0;
    spawnGap = 900; spawnT = 0; elapsed = 0;
    timeLeft = TIME_START;
    syncHud();
  }

  function start() {
    reset();
    resize();
    state = 'playing';
    paused = false;
    startCard.classList.remove('show');
    overCard.classList.remove('show');
    pauseCard.classList.remove('show');
    syncPauseBtn();
    lastT = performance.now();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(loop);
    beep(660, 0.08, 'square', 0.05);
  }

  function gameOver() {
    state = 'over';
    paused = false;
    cancelAnimationFrame(raf);
    if (overTitle) overTitle.textContent = timeLeft <= 0 ? '\u23f1 Koha mbaroi!' : 'Shtypi u ndal!';
    syncPauseBtn();
    if (score > high) {
      high = score;
      localStorage.setItem(HIGH_KEY, String(high));
      finalNote.textContent = '🏆 Rekord i ri personal!';
    } else {
      finalNote.textContent = 'Rekordi juaj: ' + high + ' pikë';
    }
    finalScore.textContent = score;
    syncHud();
    overCard.classList.add('show');
    beep(180, 0.3, 'sawtooth', 0.06);
    draw();
  }

  /* ---------------- Pause ---------------- */
  function syncPauseBtn() {
    if (!pauseBtn) return;
    pauseBtn.textContent = paused ? '\u25b6' : '\u23f8';
    pauseBtn.setAttribute('aria-label', paused ? 'Vazhdo loj\u00ebn' : 'Pauzo loj\u00ebn');
  }
  function pause() {
    if (state !== 'playing' || paused) return;
    paused = true;
    cancelAnimationFrame(raf);
    pauseCard.classList.add('show');
    syncPauseBtn();
    beep(440, 0.08, 'square', 0.05);
  }
  function resume() {
    if (state !== 'playing' || !paused) return;
    paused = false;
    pauseCard.classList.remove('show');
    syncPauseBtn();
    lastT = performance.now();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(loop);
  }
  function togglePause() {
    if (state !== 'playing') return;
    if (paused) resume(); else pause();
  }

  function syncHud() {
    elScore.textContent = score;
    elHigh.textContent = high;
    elLevel.textContent = level;
    elCombo.textContent = 'x' + Math.max(1, combo);
    if (elTime) {
      const s = Math.max(0, Math.ceil(timeLeft));
      elTime.textContent = s + 's';
      elTime.classList.toggle('urgent', s <= 10 && s > 0);
    }
    elLives.innerHTML = '';
    for (let i = 0; i < 3; i++) {
      const s = document.createElement('span');
      s.className = 'life' + (i < lives ? '' : ' spent');
      s.textContent = i < lives ? '\u2665' : '\u2661';  // ♥ / ♡
      elLives.appendChild(s);
    }
  }

  /* ---------------- Spawning ---------------- */
  function spawn() {
    const roll = Math.random();
    let type = 'sheet';
    if (roll > 0.94) type = 'foil';
    else if (roll > 0.72) type = 'blot';

    const s = itemScale;
    const w = (type === 'blot' ? 26 : 34) * s;
    const h = (type === 'blot' ? 26 : 44) * s;
    const x = fieldX + w + Math.random() * (fieldW - w * 2);
    const baseV = (105 + level * 22) * fallScale;

    items.push({
      type: type,
      x: x,
      y: -h,
      w: w,
      h: h,
      s: s,
      vy: baseV * (0.82 + Math.random() * 0.5),
      rot: (Math.random() - 0.5) * 0.5,
      spin: (Math.random() - 0.5) * 1.6,
      ink: INK[(Math.random() * INK.length) | 0]
    });
  }

  function burst(x, y, color, n) {
    for (let i = 0; i < (n || 10); i++) {
      particles.push({
        x: x, y: y,
        vx: (Math.random() - 0.5) * 190,
        vy: -Math.random() * 170 - 30,
        life: 0.5 + Math.random() * 0.35,
        t: 0,
        c: color,
        r: 1.6 + Math.random() * 2.6
      });
    }
  }

  /* ---------------- Update ---------------- */
  function update(dt) {
    elapsed += dt;

    // countdown — mblidh sa më shumë pikë para se të mbarojë koha
    timeLeft -= dt;
    if (timeLeft <= 0) {
      timeLeft = 0;
      if (elTime) { elTime.textContent = '0s'; elTime.classList.remove('urgent'); }
      gameOver();
      return;
    }
    const secs = Math.ceil(timeLeft);
    if (elTime) {
      elTime.textContent = secs + 's';
      elTime.classList.toggle('urgent', secs <= 10);
    }

    // difficulty curve
    const wantLevel = 1 + Math.floor(score / 150);
    if (wantLevel > level) {
      level = wantLevel;
      beep(880, 0.12, 'triangle', 0.05);
    }
    spawnGap = Math.max(300, 900 - level * 55) * densityScale;

    // tray movement (keyboard) — scales with field width so wide screens feel right
    const kbSpeed = Math.max(460, fieldW * 0.85);
    if (keys.left)  tray.x -= kbSpeed * dt;
    if (keys.right) tray.x += kbSpeed * dt;
    tray.x = clamp(tray.x, fieldX + tray.w / 2, fieldX + fieldW - tray.w / 2);

    // spawn
    spawnT += dt * 1000;
    if (spawnT >= spawnGap) { spawnT = 0; spawn(); }

    // items
    const trayTop = tray.y - tray.h / 2;
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      it.y += it.vy * dt;
      it.rot += it.spin * dt;

      const hitY = it.y + it.h / 2 >= trayTop && it.y - it.h / 2 <= tray.y + tray.h;
      const hitX = Math.abs(it.x - tray.x) <= tray.w / 2 + it.w * 0.35;

      if (hitY && hitX) {
        if (it.type === 'blot') {
          lives--;
          combo = 0;
          burst(it.x, it.y, '#111318', 16);
          beep(140, 0.2, 'sawtooth', 0.06);
          items.splice(i, 1);
          syncHud();
          if (lives <= 0) { gameOver(); return; }
        } else {
          combo++;
          bestCombo = Math.max(bestCombo, combo);
          const base = it.type === 'foil' ? 50 : 10;
          score += base * Math.max(1, Math.min(combo, 5));
          burst(it.x, it.y, it.type === 'foil' ? '#c9a227' : it.ink, it.type === 'foil' ? 20 : 11);
          beep(it.type === 'foil' ? 1180 : 720 + Math.min(combo, 8) * 40, 0.07, 'square', 0.045);
          items.splice(i, 1);
          syncHud();
        }
        continue;
      }

      // off screen
      if (it.y - it.h > H) {
        if (it.type !== 'blot') { combo = 0; syncHud(); }
        items.splice(i, 1);
      }
    }

    // particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.t += dt;
      p.vy += 620 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.t >= p.life) particles.splice(i, 1);
    }
  }

  /* ---------------- Draw helpers ---------------- */
  function rrect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function draw() {
    // outer press housing (only visible when the canvas is wider than the lane)
    ctx.fillStyle = '#080a0e';
    ctx.fillRect(0, 0, W, H);

    // the play lane
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0e1118');
    g.addColorStop(1, '#171b25');
    ctx.fillStyle = g;
    ctx.fillRect(fieldX, 0, fieldW, H);

    // subtle grid (press rollers vibe)
    ctx.strokeStyle = 'rgba(255,255,255,0.035)';
    ctx.lineWidth = 1;
    const gridGap = Math.round(34 * clamp(itemScale, 1, 1.7));
    for (let x = fieldX; x < fieldX + fieldW; x += gridGap) {
      ctx.beginPath(); ctx.moveTo(Math.round(x) + 0.5, 0); ctx.lineTo(Math.round(x) + 0.5, H); ctx.stroke();
    }

    // lane rails
    if (fieldX > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.13)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(fieldX + 0.5, 0); ctx.lineTo(fieldX + 0.5, H); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(fieldX + fieldW - 0.5, 0); ctx.lineTo(fieldX + fieldW - 0.5, H); ctx.stroke();
    }

    // floor line
    ctx.strokeStyle = 'rgba(226,35,26,0.35)';
    ctx.lineWidth = 2;
    const floorY = tray ? tray.y + 22 : H - 24;
    ctx.beginPath(); ctx.moveTo(fieldX, floorY); ctx.lineTo(fieldX + fieldW, floorY); ctx.stroke();

    // items
    items.forEach(function (it) {
      const s = it.s || 1;
      ctx.save();
      ctx.translate(it.x, it.y);
      ctx.rotate(it.rot);
      if (it.type === 'blot') {
        ctx.fillStyle = '#0a0b0f';
        ctx.beginPath();
        ctx.arc(0, 0, it.w / 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = 'rgba(226,35,26,0.9)';
        ctx.beginPath();
        ctx.arc(0, 0, it.w / 2, 0, Math.PI * 2);
        ctx.stroke();
        // drips
        ctx.fillStyle = '#0a0b0f';
        ctx.beginPath(); ctx.arc(-8 * s, 8 * s, 4 * s, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(9 * s, -7 * s, 3 * s, 0, Math.PI * 2); ctx.fill();
      } else if (it.type === 'foil') {
        const fg = ctx.createLinearGradient(-it.w / 2, -it.h / 2, it.w / 2, it.h / 2);
        fg.addColorStop(0, '#8d6f14');
        fg.addColorStop(0.45, '#f3d977');
        fg.addColorStop(0.6, '#fff6cf');
        fg.addColorStop(1, '#c9a227');
        ctx.fillStyle = fg;
        rrect(-it.w / 2, -it.h / 2, it.w, it.h, 4 * s); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.5)';
        ctx.lineWidth = 1;
        rrect(-it.w / 2, -it.h / 2, it.w, it.h, 4 * s); ctx.stroke();
      } else {
        // printed white sheet with ink bar
        ctx.fillStyle = '#f7f6f3';
        rrect(-it.w / 2, -it.h / 2, it.w, it.h, 3 * s); ctx.fill();
        ctx.fillStyle = it.ink;
        ctx.fillRect(-it.w / 2 + 5 * s, -it.h / 2 + 6 * s, it.w - 10 * s, 7 * s);
        ctx.fillStyle = 'rgba(11,13,18,0.18)';
        ctx.fillRect(-it.w / 2 + 5 * s, -it.h / 2 + 19 * s, it.w - 14 * s, 3 * s);
        ctx.fillRect(-it.w / 2 + 5 * s, -it.h / 2 + 26 * s, it.w - 18 * s, 3 * s);
        ctx.fillRect(-it.w / 2 + 5 * s, -it.h / 2 + 33 * s, it.w - 12 * s, 3 * s);
      }
      ctx.restore();
    });

    // particles
    particles.forEach(function (p) {
      ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
      ctx.fillStyle = p.c;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    });
    ctx.globalAlpha = 1;

    // tray (print head)
    if (tray) {
      const tx = tray.x - tray.w / 2, ty = tray.y - tray.h / 2;
      ctx.fillStyle = 'rgba(226,35,26,0.18)';
      rrect(tx - 4, ty - 4, tray.w + 8, tray.h + 12, 8); ctx.fill();
      const tg = ctx.createLinearGradient(tx, ty, tx, ty + tray.h);
      tg.addColorStop(0, '#f3f4f6');
      tg.addColorStop(1, '#c7cad1');
      ctx.fillStyle = tg;
      rrect(tx, ty, tray.w, tray.h, 5); ctx.fill();
      ctx.fillStyle = '#e2231a';
      ctx.fillRect(tx + 6, ty + tray.h - 3, tray.w - 12, 3);
      ctx.fillStyle = '#9aa0ab';
      ctx.fillRect(tx - 2, ty - 6, 4, 8);
      ctx.fillRect(tx + tray.w - 2, ty - 6, 4, 8);
    }

    /* ---- prominent on-canvas countdown while playing ---- */
    if (state === 'playing') {
      const remain = Math.max(0, timeLeft);
      const secs = Math.ceil(remain);
      const frac = remain / TIME_START;
      const urgent = secs <= 10;
      const cx = fieldX + fieldW / 2;
      const py = 48;

      ctx.save();
      ctx.fillStyle = 'rgba(8, 10, 14, 0.55)';
      rrect(cx - 76, py - 31, 152, 58, 29); ctx.fill();
      ctx.strokeStyle = urgent ? 'rgba(255,77,79,0.75)' : 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 1.5;
      rrect(cx - 76, py - 31, 152, 58, 29); ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = urgent ? '#ff4d4f' : '#ffffff';
      ctx.font = '700 32px Archivo, system-ui, sans-serif';
      ctx.fillText(secs + 's', cx, py - 3);

      // progress bar — time remaining
      const bw = 100;
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      rrect(cx - bw / 2, py + 15, bw, 4, 2); ctx.fill();
      ctx.fillStyle = urgent ? '#ff4d4f' : '#e2231a';
      rrect(cx - bw / 2, py + 15, Math.max(2, bw * frac), 4, 2); ctx.fill();

      // pulsing ring when time is running out
      if (urgent) {
        ctx.strokeStyle = 'rgba(255,77,79,' + (0.35 + 0.45 * (0.5 + 0.5 * Math.sin(performance.now() / 140))) + ')';
        ctx.lineWidth = 2.5;
        rrect(cx - 84, py - 39, 168, 74, 35); ctx.stroke();
      }
      ctx.restore();
    }
  }

  /* ---------------- Loop ---------------- */
  function loop(t) {
    if (state !== 'playing' || paused) return;
    const dt = Math.min((t - lastT) / 1000, 0.05);
    lastT = t;
    update(dt);
    if (state === 'playing') { draw(); raf = requestAnimationFrame(loop); }
  }

  /* ---------------- Input ---------------- */
  function pointerX(e) {
    const r = canvas.getBoundingClientRect();
    const cx = (e.touches && e.touches[0] ? e.touches[0].clientX : e.clientX);
    return cx - r.left;
  }
  function movePointer(e) {
    if (!tray || state !== 'playing' || paused) return;
    tray.x = clamp(pointerX(e), fieldX + tray.w / 2, fieldX + fieldW - tray.w / 2);
  }
  canvas.addEventListener('mousemove', movePointer);
  canvas.addEventListener('touchstart', function (e) { e.preventDefault(); movePointer(e); }, { passive: false });
  canvas.addEventListener('touchmove',  function (e) { e.preventDefault(); movePointer(e); }, { passive: false });

  document.addEventListener('keydown', function (e) {
    if (!modal.classList.contains('open')) return;
    if (e.key === 'ArrowLeft'  || e.key === 'a' || e.key === 'A') { keys.left = true;  e.preventDefault(); }
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { keys.right = true; e.preventDefault(); }
    if (e.key === 'f' || e.key === 'F') { e.preventDefault(); toggleFs(); }
    if (e.key === 'p' || e.key === 'P') { e.preventDefault(); togglePause(); }
    // In fullscreen the browser itself handles Esc (it exits fullscreen), so don't also close the game.
    if (e.key === 'Escape' && !fsElement()) closeGame();
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (state !== 'playing') start();
      else togglePause();
    }
  });
  document.addEventListener('keyup', function (e) {
    if (e.key === 'ArrowLeft'  || e.key === 'a' || e.key === 'A') keys.left = false;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = false;
  });

  /* ---------------- Modal open / close ---------------- */
  function openGame() {
    modal.classList.add('open');
    document.body.classList.add('no-scroll');
    modal.setAttribute('aria-hidden', 'false');
    reset();
    resize();
    state = 'idle';
    paused = false;
    overCard.classList.remove('show');
    startCard.classList.add('show');
    pauseCard.classList.remove('show');
    syncPauseBtn();
    draw();
    // Go true fullscreen. This runs inside the click gesture, which browsers require.
    // If it's refused (sandboxed iframe etc.) the CSS overlay still covers the viewport.
    requestFs(modal).catch(function () {});
    syncFsBtn();
  }
  function closeGame() {
    cancelAnimationFrame(raf);
    paused = false;
    if (state === 'playing') state = 'idle';
    exitFs();
    pauseCard.classList.remove('show');
    syncPauseBtn();
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('no-scroll');
    keys.left = keys.right = false;
  }

  openBtn.addEventListener('click', openGame);
  closeBtn.addEventListener('click', closeGame);
  startBtn.addEventListener('click', start);
  againBtn.addEventListener('click', start);
  if (pauseBtn) pauseBtn.addEventListener('click', togglePause);
  if (resumeBtn) resumeBtn.addEventListener('click', resume);
  if (restartBtn) restartBtn.addEventListener('click', start);
  if (fsBtn) fsBtn.addEventListener('click', toggleFs);
  muteBtn.addEventListener('click', function () {
    muted = !muted;
    muteBtn.textContent = muted ? '🔇' : '🔊';
    muteBtn.setAttribute('aria-label', muted ? 'Aktivizo zërin' : 'Fike zërin');
  });

  // seed HUD high score
  elHigh.textContent = high;
  syncFsBtn();
  syncPauseBtn();
})();
