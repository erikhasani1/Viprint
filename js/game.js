/* ============================================================
   VIPRINT — Press Rush
   Mini-lojë arcade: kap fletët e shtypura, shmang bojën!
   Kontrollet: miu / gishti / shigjetat ← →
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

  // Overlays
  const startCard = document.getElementById('gStart');
  const overCard  = document.getElementById('gOver');
  const startBtn  = document.getElementById('gStartBtn');
  const againBtn  = document.getElementById('gAgainBtn');
  const finalScore = document.getElementById('gFinalScore');
  const finalNote  = document.getElementById('gFinalNote');

  const HIGH_KEY = 'viprint_press_rush_high';
  const INK = ['#00AEEF', '#EC008C', '#F5DE0B', '#22262f']; // C M Y K

  let W = 480, H = 640, dpr = 1;
  let state = 'idle';           // idle | playing | over
  let muted = false;
  let raf = null, lastT = 0;

  let tray = null, items = [], particles = [];
  let score, lives, level, combo, bestCombo, spawnGap, spawnT, elapsed;
  let high = Number(localStorage.getItem(HIGH_KEY) || 0);
  const keys = { left: false, right: false };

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
    if (tray) {
      tray.w = Math.max(72, Math.min(130, W * 0.22));
      tray.y = H - 46;
      tray.x = Math.min(Math.max(tray.x, tray.w / 2), W - tray.w / 2);
    }
    if (state !== 'playing') draw();
  }
  window.addEventListener('resize', resize);

  /* ---------------- Game lifecycle ---------------- */
  function reset() {
    tray = { x: W / 2, y: H - 46, w: Math.max(72, Math.min(130, W * 0.22)), h: 14, vx: 0 };
    items = [];
    particles = [];
    score = 0; lives = 3; level = 1; combo = 0; bestCombo = 0;
    spawnGap = 900; spawnT = 0; elapsed = 0;
    syncHud();
  }

  function start() {
    reset();
    state = 'playing';
    startCard.classList.remove('show');
    overCard.classList.remove('show');
    lastT = performance.now();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(loop);
    beep(660, 0.08, 'square', 0.05);
  }

  function gameOver() {
    state = 'over';
    cancelAnimationFrame(raf);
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

  function syncHud() {
    elScore.textContent = score;
    elHigh.textContent = high;
    elLevel.textContent = level;
    elCombo.textContent = 'x' + Math.max(1, combo);
    elLives.innerHTML = '';
    for (let i = 0; i < 3; i++) {
      const s = document.createElement('span');
      s.className = 'life' + (i < lives ? '' : ' spent');
      elLives.appendChild(s);
    }
  }

  /* ---------------- Spawning ---------------- */
  function spawn() {
    const roll = Math.random();
    let type = 'sheet';
    if (roll > 0.94) type = 'foil';
    else if (roll > 0.72) type = 'blot';

    const w = type === 'blot' ? 26 : 34;
    const x = w + Math.random() * (W - w * 2);
    const baseV = 105 + level * 22;
    items.push({
      type: type,
      x: x,
      y: -40,
      w: w,
      h: type === 'blot' ? 26 : 44,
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

    // difficulty curve
    const wantLevel = 1 + Math.floor(score / 150);
    if (wantLevel > level) {
      level = wantLevel;
      beep(880, 0.12, 'triangle', 0.05);
    }
    spawnGap = Math.max(300, 900 - level * 55);

    // tray movement (keyboard)
    const kbSpeed = 460;
    if (keys.left)  tray.x -= kbSpeed * dt;
    if (keys.right) tray.x += kbSpeed * dt;
    tray.x = Math.min(Math.max(tray.x, tray.w / 2), W - tray.w / 2);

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
    // background
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0e1118');
    g.addColorStop(1, '#171b25');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // subtle grid (press rollers vibe)
    ctx.strokeStyle = 'rgba(255,255,255,0.035)';
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 34) {
      ctx.beginPath(); ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, H); ctx.stroke();
    }
    // floor line
    ctx.strokeStyle = 'rgba(226,35,26,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, H - 24); ctx.lineTo(W, H - 24); ctx.stroke();

    // items
    items.forEach(function (it) {
      ctx.save();
      ctx.translate(it.x, it.y);
      ctx.rotate(it.rot);
      if (it.type === 'blot') {
        // ink blot
        ctx.fillStyle = '#0a0b0f';
        ctx.beginPath();
        ctx.arc(0, 0, it.w / 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(226,35,26,0.85)';
        ctx.beginPath();
        ctx.arc(0, 0, it.w / 2, 0, Math.PI * 2);
        ctx.lineWidth = 2;
        ctx.strokeStyle = 'rgba(226,35,26,0.9)';
        ctx.stroke();
        // drips
        ctx.fillStyle = '#0a0b0f';
        ctx.beginPath(); ctx.arc(-8, 8, 4, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(9, -7, 3, 0, Math.PI * 2); ctx.fill();
      } else if (it.type === 'foil') {
        // gold foil sheet
        const fg = ctx.createLinearGradient(-it.w / 2, -it.h / 2, it.w / 2, it.h / 2);
        fg.addColorStop(0, '#8d6f14');
        fg.addColorStop(0.45, '#f3d977');
        fg.addColorStop(0.6, '#fff6cf');
        fg.addColorStop(1, '#c9a227');
        ctx.fillStyle = fg;
        rrect(-it.w / 2, -it.h / 2, it.w, it.h, 4); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.5)';
        ctx.lineWidth = 1;
        rrect(-it.w / 2, -it.h / 2, it.w, it.h, 4); ctx.stroke();
      } else {
        // printed white sheet with ink bar
        ctx.fillStyle = '#f7f6f3';
        rrect(-it.w / 2, -it.h / 2, it.w, it.h, 3); ctx.fill();
        ctx.fillStyle = it.ink;
        ctx.fillRect(-it.w / 2 + 5, -it.h / 2 + 6, it.w - 10, 7);
        ctx.fillStyle = 'rgba(11,13,18,0.18)';
        ctx.fillRect(-it.w / 2 + 5, -it.h / 2 + 19, it.w - 14, 3);
        ctx.fillRect(-it.w / 2 + 5, -it.h / 2 + 26, it.w - 18, 3);
        ctx.fillRect(-it.w / 2 + 5, -it.h / 2 + 33, it.w - 12, 3);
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
      // side posts
      ctx.fillStyle = '#9aa0ab';
      ctx.fillRect(tx - 2, ty - 6, 4, 8);
      ctx.fillRect(tx + tray.w - 2, ty - 6, 4, 8);
    }
  }

  /* ---------------- Loop ---------------- */
  function loop(t) {
    if (state !== 'playing') return;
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
    if (!tray || state !== 'playing') return;
    tray.x = Math.min(Math.max(pointerX(e), tray.w / 2), W - tray.w / 2);
  }
  canvas.addEventListener('mousemove', movePointer);
  canvas.addEventListener('touchstart', function (e) { e.preventDefault(); movePointer(e); }, { passive: false });
  canvas.addEventListener('touchmove',  function (e) { e.preventDefault(); movePointer(e); }, { passive: false });

  document.addEventListener('keydown', function (e) {
    if (!modal.classList.contains('open')) return;
    if (e.key === 'ArrowLeft'  || e.key === 'a' || e.key === 'A') { keys.left = true;  e.preventDefault(); }
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { keys.right = true; e.preventDefault(); }
    if (e.key === 'Escape') closeGame();
    if ((e.key === ' ' || e.key === 'Enter') && state !== 'playing') { e.preventDefault(); start(); }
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
    overCard.classList.remove('show');
    startCard.classList.add('show');
    draw();
  }
  function closeGame() {
    cancelAnimationFrame(raf);
    if (state === 'playing') state = 'idle';
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('no-scroll');
    keys.left = keys.right = false;
  }

  openBtn.addEventListener('click', openGame);
  closeBtn.addEventListener('click', closeGame);
  modal.addEventListener('click', function (e) { if (e.target === modal) closeGame(); });
  startBtn.addEventListener('click', start);
  againBtn.addEventListener('click', start);
  muteBtn.addEventListener('click', function () {
    muted = !muted;
    muteBtn.textContent = muted ? '🔇' : '🔊';
    muteBtn.setAttribute('aria-label', muted ? 'Aktivizo zërin' : 'Fike zërin');
  });

  // seed HUD high score
  elHigh.textContent = high;
})();
