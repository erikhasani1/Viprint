/* ============================================================
   VIPRINT — Press Rush
   Mini-lojë me 3 faza:
     Faza 1 · Shtypja   — kap fletët, shmang bojën, kalon 1500 pikë
     Faza 2 · Dizajni   — 5 kartëvizita sipas kërkesave të klientëve
     Faza 3 · Dorëzimi — furgoni tek klientët + shitja me fitim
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
  const elTimeLbl  = elTime && elTime.closest ? elTime.closest('.hud-item').querySelector('.hud-label') : null;
  const elComboLbl = elCombo && elCombo.closest ? elCombo.closest('.hud-item').querySelector('.hud-label') : null;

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

  // Phase transition card
  const phaseCard  = document.getElementById('gPhaseCard');
  const phaseTitle = document.getElementById('gPhaseTitle');
  const phaseDesc  = document.getElementById('gPhaseDesc');
  const phaseBtn   = document.getElementById('gPhaseBtn');

  // Faza 2 — design desk
  const designDesk    = document.getElementById('gDesign');
  const orderText     = document.getElementById('gOrderText');
  const optColor      = document.getElementById('gOptColor');
  const optEffect     = document.getElementById('gOptEffect');
  const optLayout     = document.getElementById('gOptLayout');
  const designConfirm = document.getElementById('gDesignConfirm');
  const designNote    = document.getElementById('gDesignNote');
  const pvBar   = document.getElementById('pvBar');
  const pvInner = document.getElementById('pvInner');
  const pvLogo  = document.getElementById('pvLogo');
  const pvName  = document.getElementById('pvName');
  const pvTag   = document.getElementById('pvTag');

  // Faza 3 — sell dialog
  const sellCard   = document.getElementById('gSellCard');
  const sellClient = document.getElementById('gSellClient');
  const sellLow    = document.getElementById('gSellLow');
  const sellFair   = document.getElementById('gSellFair');
  const sellHigh   = document.getElementById('gSellHigh');
  const sellNote   = document.getElementById('gSellNote');

  const HIGH_KEY = 'viprint_press_rush_high';
  const TIME_START = 60;        // sekonda të Fazës 1
  const ORDER_TIME = 25;        // sekonda për një porosi në Fazën 2
  const DELIVERY_TIME = 15;     // sekonda për një dorëzim në Fazën 3
  const ORDERS_TOTAL = 5;
  const DELIVERIES_TOTAL = 3;
  // porta e Fazës 2 — lexohet nga window.__GATE__ në testet automatike
  const GATE = Number(window.__GATE__) || 1500;
  const INK = ['#00AEEF', '#EC008C', '#F5DE0B', '#22262f']; // C M Y K

  const COLOR_OPTS  = ['E kuqe', 'Blu', 'E zezë'];
  const EFFECT_OPTS = ['Folie ari', 'Embosim', 'Pa efekt'];
  const LAYOUT_OPTS = ['Sipër', 'Qendër', 'Majtas'];
  const COLOR_HEX = { 'E kuqe': '#e2231a', 'Blu': '#1b6fd6', 'E zezë': '#22262f' };
  const CLIENT_POOL = [
    'Restoranti Tradita',
    'Studio Luma',
    'Ferma Kodra',
    'Klinika Drita',
    'Klubi Rinia'
  ];

  let W = 480, H = 640, dpr = 1;
  // The play lane is capped and centred, so fullscreen on a 34" ultrawide plays
  // exactly like a small window — the canvas either side is press housing.
  const FIELD_MAX = 1000;
  let fieldW = 480, fieldX = 0;
  // scale factors so the game stays balanced from a phone to a 4K fullscreen field
  let densityScale = 1, fallScale = 1, itemScale = 1;

  let state = 'idle';           // idle | playing | transition | over
  let phase = 1;                // 1 shtypja | 2 dizajni | 3 dorëzimi
  let paused = false;
  let timeLeft = TIME_START;
  let muted = false;
  let raf = null, lastT = 0;

  let tray = null, items = [], particles = [];
  let score, lives, level, combo, bestCombo, spawnGap, spawnT, elapsed;
  let levelCap = 99;            // Faza 3 e mban vështirësinë të butë
  let high = Number(localStorage.getItem(HIGH_KEY) || 0);
  const keys = { left: false, right: false };

  // Faza 2 state
  let orders = [], orderIdx = 0, orderTimer = 0;
  let sel = { color: null, effect: null, layout: null };

  // Faza 3 state
  let deliveries = 0, deliveryTarget = 0, deliveryTimer = 0, selling = false;

  // transient canvas banner (feedback p.sh. "+150 — çmim i drejtë")
  let bannerText = '', bannerT = 0;

  function clamp(v, lo, hi) { return Math.min(Math.max(v, lo), hi); }
  function trayWidth() { return clamp(fieldW * 0.14, 100, 190); }
  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = (Math.random() * (i + 1)) | 0;
      const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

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

  /* ---------------- HUD helpers ---------------- */
  function timerVal()  { return phase === 1 ? timeLeft : phase === 2 ? orderTimer : deliveryTimer; }
  function timerFull() { return phase === 1 ? TIME_START : phase === 3 ? DELIVERY_TIME : 1; }
  function comboSlot() {
    if (phase === 2) return 'Porosi ' + Math.min(orderIdx + 1, ORDERS_TOTAL) + '/' + ORDERS_TOTAL;
    if (phase === 3) return 'Dorëzim ' + Math.min(deliveries + 1, DELIVERIES_TOTAL) + '/' + DELIVERIES_TOTAL;
    return 'x' + Math.max(1, combo);
  }
  function updateTimerHud() {
    if (!elTime) return;
    const s = Math.max(0, Math.ceil(timerVal()));
    elTime.textContent = s + 's';
    elTime.classList.toggle('urgent', s <= 10 && s > 0);
  }
  function setBanner(t) { bannerText = t; bannerT = t ? 1.8 : 0; }

  /* ---------------- Game lifecycle ---------------- */
  function reset() {
    tray = { x: fieldX + fieldW / 2, y: H - 46, w: trayWidth(), h: 14, vx: 0 };
    items = [];
    particles = [];
    score = 0; lives = 3; level = 1; combo = 0; bestCombo = 0;
    spawnGap = 900; spawnT = 0; elapsed = 0;
    timeLeft = TIME_START;
    levelCap = 99;
    phase = 1;
    orders = []; orderIdx = 0; orderTimer = 0;
    sel = { color: null, effect: null, layout: null };
    deliveries = 0; deliveryTarget = 0; deliveryTimer = 0; selling = false;
    bannerText = ''; bannerT = 0;
    if (sellHigh) sellHigh.disabled = false;
    if (designNote) { designNote.className = 'form-note'; designNote.textContent = ''; }
    if (sellNote) { sellNote.className = 'game-note'; sellNote.textContent = ''; }
    syncHud();
  }

  function start() {
    reset();
    resize();
    state = 'playing';
    paused = false;
    hideAllCards();
    syncPauseBtn();
    lastT = performance.now();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(loop);
    beep(660, 0.08, 'square', 0.05);
  }

  function hideAllCards() {
    [startCard, overCard, pauseCard, phaseCard, designDesk, sellCard].forEach(function (c) {
      if (c) c.classList.remove('show');
    });
  }

  function gameOver(victory, reason) {
    state = 'over';
    paused = false;
    cancelAnimationFrame(raf);
    bannerText = ''; bannerT = 0;
    hideAllCards();
    if (overTitle) {
      if (victory) overTitle.textContent = '\u{1F389} Fitore! T\u00eb tria fazat u kryen!';
      else if (reason === 'time') overTitle.textContent = '\u23f1 Koha mbaroi!';
      else overTitle.textContent = 'Shtypi u ndal!';
    }
    syncPauseBtn();
    if (score > high) {
      high = score;
      localStorage.setItem(HIGH_KEY, String(high));
      finalNote.textContent = '\u{1F3C6} Rekord i ri personal!';
    } else {
      finalNote.textContent = 'Rekordi juaj: ' + high + ' pik\u00eb';
    }
    if (victory) {
      finalNote.textContent += ' — t\u00eb tria fazat u kryen me ' + score + ' pik\u00eb!';
    } else if (reason === 'time' && phase === 1 && score < GATE) {
      finalNote.textContent += ' Duheshin ' + GATE + ' pik\u00eb p\u00ebr Faz\u00ebn 2 — ti mblodhe ' + score + '.';
    }
    finalScore.textContent = score;
    syncHud();
    overCard.classList.add('show');
    beep(180, 0.3, 'sawtooth', 0.06);
    draw();
  }

  /* ---------------- Phase transitions ---------------- */
  function showTransition(next) {
    state = 'transition';
    paused = false;
    phase = next;
    cancelAnimationFrame(raf);
    hideAllCards();
    if (phaseTitle) {
      phaseTitle.textContent = next === 2 ? 'Faza 2: Dizajni' : 'Faza 3: Dor\u00ebzimi & Shitja';
    }
    if (phaseDesc) {
      phaseDesc.textContent = next === 2
        ? '5 klient\u00eb presin kart\u00ebvizitat e tyre. P\u00ebrputh ngjyr\u00ebn, efektin dhe vendosjen e logos me k\u00ebrkes\u00ebn — para se t\u00eb mbaroj\u00eb koha!'
        : 'Ngarko kart\u00ebvizitat n\u00eb furgon dhe d\u00ebrgoji te klient\u00ebt — kujdes nga boja! Pastaj shiti me \u00e7mimin m\u00eb t\u00eb mir\u00eb.';
    }
    if (phaseCard) phaseCard.classList.add('show');
    syncHud();
    draw();
    beep(880, 0.12, 'triangle', 0.05);
  }

  function startPhase(n) {
    phase = n;
    state = 'playing';
    paused = false;
    hideAllCards();
    if (n === 2) setupDesignPhase();
    else setupDeliveryPhase();
    syncPauseBtn();
    syncHud();
    lastT = performance.now();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(loop);
    beep(660, 0.08, 'square', 0.05);
  }

  /* ---------------- Faza 2: design desk ---------------- */
  function makeOrders() {
    const arr = [];
    for (let i = 0; i < ORDERS_TOTAL; i++) {
      arr.push({
        client: CLIENT_POOL[i],
        color: COLOR_OPTS[(Math.random() * COLOR_OPTS.length) | 0],
        effect: EFFECT_OPTS[(Math.random() * EFFECT_OPTS.length) | 0],
        layout: LAYOUT_OPTS[(Math.random() * LAYOUT_OPTS.length) | 0]
      });
    }
    return arr;
  }
  function setupDesignPhase() {
    orders = makeOrders();
    orderIdx = 0;
    if (designDesk) designDesk.classList.add('show');
    newOrder();
  }
  function labelRow(grp, labels) {
    if (!grp) return;
    grp.querySelectorAll('button').forEach(function (b, i) {
      if (labels[i]) b.textContent = labels[i];
    });
  }
  function newOrder() {
    sel = { color: null, effect: null, layout: null };
    orderTimer = ORDER_TIME;
    [optColor, optEffect, optLayout].forEach(function (grp) {
      if (!grp) return;
      grp.querySelectorAll('button').forEach(function (b) {
        b.classList.remove('sel');
        b.classList.remove('opt-wrong');
      });
    });
    if (orders[orderIdx]) {
      labelRow(optColor, shuffle(COLOR_OPTS.slice()));
      labelRow(optEffect, shuffle(EFFECT_OPTS.slice()));
      labelRow(optLayout, shuffle(LAYOUT_OPTS.slice()));
    }
    if (designNote) { designNote.className = 'form-note'; designNote.textContent = ''; }
    renderOrder();
    updatePreview();
    syncHud();
  }
  function renderOrder() {
    if (!orderText || !orders[orderIdx]) return;
    const o = orders[orderIdx];
    orderText.textContent = o.client + ' k\u00ebrkon kart\u00ebvizit\u00eb me ngjyr\u00eb ' +
      o.color.toLowerCase() + ', efekt ' + o.effect.toLowerCase() + ' dhe logo ' +
      o.layout.toLowerCase() + '.';
  }
  function selectOption(key, btn) {
    if (state !== 'playing' || phase !== 2) return;
    sel[key] = btn.textContent;
    const grp = btn.parentNode;
    if (grp) {
      grp.querySelectorAll('button').forEach(function (b) {
        b.classList.toggle('sel', b === btn);
        b.classList.remove('opt-wrong');
      });
    }
    updatePreview();
    beep(560, 0.05, 'square', 0.03);
  }
  function updatePreview() {
    if (!orders[orderIdx]) return;
    const o = orders[orderIdx];
    if (pvName) pvName.textContent = o.client;
    if (pvBar) pvBar.style.background = sel.color ? COLOR_HEX[sel.color] : '#e2231a';
    if (pvTag) pvTag.textContent = sel.effect ? (sel.effect === 'Pa efekt' ? 'Kart\u00ebvizit\u00eb' : sel.effect) : 'Kart\u00ebvizit\u00eb';
    if (pvLogo) pvLogo.style.color = sel.effect === 'Folie ari' ? '#c9a227' : '';
    if (pvInner) {
      pvInner.style.gap = '10px';
      if (sel.layout === 'Sip\u00ebr') {
        pvInner.style.flexDirection = 'column';
        pvInner.style.alignItems = 'center';
        pvInner.style.justifyContent = 'center';
      } else if (sel.layout === 'Majtas') {
        pvInner.style.flexDirection = 'row';
        pvInner.style.alignItems = 'center';
        pvInner.style.justifyContent = 'flex-start';
      } else {
        pvInner.style.flexDirection = 'row';
        pvInner.style.alignItems = 'center';
        pvInner.style.justifyContent = 'center';
      }
    }
  }
  function confirmDesign() {
    if (state !== 'playing' || phase !== 2) return;
    if (!sel.color || !sel.effect || !sel.layout) {
      if (designNote) {
        designNote.className = 'form-note err';
        designNote.textContent = 'Zgjidh ngjyr\u00ebn, efektin dhe vendosjen e logos!';
      }
      beep(200, 0.12, 'sawtooth', 0.05);
      return;
    }
    const o = orders[orderIdx];
    const wrongKeys = [];
    if (sel.color !== o.color) wrongKeys.push('color');
    if (sel.effect !== o.effect) wrongKeys.push('effect');
    if (sel.layout !== o.layout) wrongKeys.push('layout');
    if (wrongKeys.length) {
      orderTimer = Math.max(0, orderTimer - 4);
      const names = { color: 'ngjyr\u00ebn', effect: 'efektin', layout: 'vendosjen e logos' };
      const grps = { color: optColor, effect: optEffect, layout: optLayout };
      wrongKeys.forEach(function (k) {
        if (grps[k]) grps[k].querySelectorAll('button').forEach(function (b) { b.classList.add('opt-wrong'); });
      });
      if (designNote) {
        designNote.className = 'form-note err';
        designNote.textContent = 'Jo e sakt\u00eb! Rishiko ' + wrongKeys.map(function (k) { return names[k]; }).join(', ') + '.';
      }
      beep(140, 0.2, 'sawtooth', 0.06);
      syncHud();
      return;
    }
    // dizajn i saktë
    score += 150;
    burst(fieldX + fieldW / 2, H * 0.45, '#e2231a', 18);
    beep(980, 0.12, 'triangle', 0.06);
    orderIdx++;
    syncHud();
    if (orderIdx >= ORDERS_TOTAL) {
      showTransition(3);
      return;
    }
    newOrder();
    // shënoje pranimin PAS ngarkimit të porosisë së re — ndryshe e fshin newOrder()
    if (designNote) {
      designNote.className = 'form-note ok';
      designNote.textContent = '\u2713 ' + o.client + ' e pranoi kart\u00ebvizit\u00ebn!';
    }
  }

  /* ---------------- Faza 3: delivery & sell ---------------- */
  function setupDeliveryPhase() {
    deliveries = 0;
    selling = false;
    startDelivery();
  }
  function startDelivery() {
    if (!tray) return;
    selling = false;
    deliveryTarget = fieldX + tray.w / 2 + 40 + Math.random() * Math.max(80, fieldW - tray.w - 80);
    // klienti nuk shfaqet kurrë mbi furgon — të paktën 150 px larg
    if (Math.abs(deliveryTarget - tray.x) < 150) {
      deliveryTarget = tray.x + (tray.x <= fieldX + fieldW / 2 ? 150 : -150);
    }
    deliveryTarget = clamp(deliveryTarget, fieldX + tray.w / 2, fieldX + fieldW - tray.w / 2);
    deliveryTimer = DELIVERY_TIME;
    items = [];
    particles = [];
    spawnT = 0;
    levelCap = 4;
    if (sellCard) sellCard.classList.remove('show');
    if (sellHigh) sellHigh.disabled = false;
    if (sellNote) { sellNote.className = 'game-note'; sellNote.textContent = ''; }
    setBanner('Dor\u00ebzo te klienti!');
    syncHud();
    beep(740, 0.08, 'square', 0.05);
  }
  function clientName() {
    if (orders.length) return orders[Math.min(deliveries, orders.length - 1)].client;
    return CLIENT_POOL[deliveries % CLIENT_POOL.length];
  }
  function deliverReached() {
    if (state !== 'playing' || phase !== 3 || selling) return;
    selling = true;
    items = [];
    particles = [];
    bannerText = ''; bannerT = 0;
    if (sellClient) sellClient.textContent = clientName();
    if (sellHigh) sellHigh.disabled = false;
    if (sellNote) { sellNote.className = 'game-note'; sellNote.textContent = ''; }
    if (sellCard) sellCard.classList.add('show');
    syncHud();
    beep(880, 0.1, 'triangle', 0.05);
  }
  function acceptSale(note) {
    if (sellCard) sellCard.classList.remove('show');
    selling = false;
    deliveries++;
    setBanner(note);
    syncHud();
    if (deliveries >= DELIVERIES_TOTAL) {
      gameOver(true);
      return;
    }
    startDelivery();
  }
  function sell(choice) {
    if (state !== 'playing' || phase !== 3 || !selling) return;
    if (choice === 'low') {
      score += 50;
      acceptSale('\u2713 +50 — klienti e mori me \u00e7mim t\u00eb ul\u00ebt');
    } else if (choice === 'fair') {
      score += 150;
      acceptSale('\u2713 +150 — \u00e7mim i drejt\u00eb!');
    } else if (choice === 'high') {
      if (Math.random() < 0.5) {
        score += 300;
        acceptSale('\u2713 +300 — \u00e7mim i lart\u00eb i pranuar!');
      } else {
        if (sellHigh) sellHigh.disabled = true;
        if (sellNote) {
          sellNote.className = 'game-note';
          sellNote.textContent = 'Klienti refuzoi \u00e7mimin e lart\u00eb — ofro di\u00e7ka m\u00eb t\u00eb arsyeshme.';
        }
        beep(160, 0.18, 'sawtooth', 0.05);
      }
    }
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
    elLevel.textContent = 'Faza ' + phase + '/3';
    elCombo.textContent = comboSlot();
    if (elComboLbl) elComboLbl.textContent = phase === 2 ? 'Porosi' : phase === 3 ? 'Dor\u00ebzim' : 'Combo';
    if (elTimeLbl) elTimeLbl.textContent = phase === 3 ? '\u23f1 Dor\u00ebzim' : '\u23f1 Koha';
    updateTimerHud();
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
    const baseV = (105 + Math.min(level, levelCap) * 22) * fallScale;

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
    if (bannerT > 0) bannerT -= dt;
    if (phase === 1) updatePhase1(dt);
    else if (phase === 2) updatePhase2(dt);
    else if (phase === 3) updatePhase3(dt);
  }

  function updatePhase1(dt) {
    // porta e Fazës 2 — sapo kalon GATE pikë, Faza 2 fillon direkt.
    // Kontrollohet edhe PARA skadimit të kohës, që kalimi i portës në
    // sekondën e fundit të mos përfundojë gabimisht me "Koha mbaroi".
    if (state === 'playing' && score >= GATE) { showTransition(2); return; }
    // countdown — mblidh sa më shumë pikë para se të mbarojë koha
    timeLeft -= dt;
    if (timeLeft <= 0) {
      timeLeft = 0;
      gameOver(false, 'time');
      return;
    }
    updateTimerHud();
    updateItems(dt, false);
    if (state === 'playing' && score >= GATE) showTransition(2);
  }

  function updatePhase2(dt) {
    orderTimer -= dt;
    updateTimerHud();
    if (orderTimer <= 0) {
      orderTimer = 0;
      updateTimerHud();
      lives--;
      combo = 0;
      syncHud();
      beep(120, 0.25, 'sawtooth', 0.06);
      if (lives <= 0) { gameOver(false, 'lives'); return; }
      newOrder();
      if (designNote) {
        designNote.className = 'form-note err';
        designNote.textContent = '\u23f0 Koha mbaroi! Klienti u largua — klient i ri po pret.';
      }
      return;
    }
  }

  function updatePhase3(dt) {
    if (selling) { updateParticles(dt); return; }
    deliveryTimer -= dt;
    updateTimerHud();
    if (deliveryTimer <= 0) {
      deliveryTimer = 0;
      updateTimerHud();
      lives--;
      combo = 0;
      syncHud();
      beep(120, 0.25, 'sawtooth', 0.06);
      if (lives <= 0) { gameOver(false, 'lives'); return; }
      setBanner('\u23f0 Klienti u lodh duke pritur — dor\u00ebzim i ri!');
      startDelivery();
      return;
    }
    updateItems(dt, true);
    if (state === 'playing' && !selling &&
        Math.abs(tray.x - deliveryTarget) <= tray.w / 2 + 26) {
      deliverReached();
    }
  }

  function updateItems(dt, isDelivery) {
    // difficulty curve — një nivel çdo 200 pikë (më i butë se 150, që
    // dendësia e fundit të mos e bëjë portën 1500 të paarritshme)
    const wantLevel = 1 + Math.floor(score / 200);
    if (wantLevel > level) {
      level = wantLevel;
      beep(880, 0.12, 'triangle', 0.05);
    }
    const effLevel = Math.min(level, isDelivery ? levelCap : 99);
    spawnGap = Math.max(300, 900 - effLevel * 55) * densityScale;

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
          if (lives <= 0) { gameOver(false, 'lives'); return; }
        } else {
          combo++;
          bestCombo = Math.max(bestCombo, combo);
          const base = it.type === 'foil' ? 75 : 15;
          score += base * Math.max(1, Math.min(combo, 5));
          if (isDelivery) {
            // kapja e fletëve gjatë dorëzimit shton pak kohë
            deliveryTimer = Math.min(DELIVERY_TIME, deliveryTimer + (it.type === 'foil' ? 3 : 1.5));
          }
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

    updateParticles(dt);
  }

  function updateParticles(dt) {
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

  function drawBase() {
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
  }

  function drawRoad() {
    // dashed centre line — the lane becomes the delivery street
    ctx.strokeStyle = 'rgba(255,255,255,0.09)';
    ctx.lineWidth = 3;
    ctx.setLineDash([18, 24]);
    ctx.beginPath();
    ctx.moveTo(fieldX + fieldW / 2, 0);
    ctx.lineTo(fieldX + fieldW / 2, H);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawClient(x) {
    const baseY = H - 108;
    ctx.save();
    ctx.translate(x, baseY);
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 160);

    // pulsing drop zone on the floor
    ctx.strokeStyle = 'rgba(0,174,239,' + (0.35 + 0.45 * pulse) + ')';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(0, 108, 46, 12, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(0,174,239,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, 108, 30 + 8 * pulse, 8, 0, 0, Math.PI * 2); ctx.stroke();

    // storefront
    ctx.fillStyle = '#1a1e29';
    rrect(-34, 0, 68, 84, 4); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1.5;
    rrect(-34, 0, 68, 84, 4); ctx.stroke();

    // awning stripes
    for (let i = -3; i < 4; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#e2231a' : '#f7f6f3';
      ctx.fillRect(i * 10 - 1, -7, 11, 9);
    }
    // door + window
    ctx.fillStyle = '#0c0e13';
    ctx.fillRect(-10, 42, 20, 42);
    ctx.fillStyle = '#ffd75e';
    ctx.fillRect(-24, 12, 14, 14);
    ctx.fillRect(10, 12, 14, 14);
    // sign
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '700 10px Archivo, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('KLIENTI', 0, -14);

    // bouncing delivery arrow
    const bounce = Math.sin(performance.now() / 180) * 4;
    ctx.fillStyle = '#00AEEF';
    ctx.beginPath();
    ctx.moveTo(0, 90 + bounce);
    ctx.lineTo(-9, 101 + bounce);
    ctx.lineTo(9, 101 + bounce);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawItems() {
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
  }

  function drawParticles() {
    particles.forEach(function (p) {
      ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
      ctx.fillStyle = p.c;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    });
    ctx.globalAlpha = 1;
  }

  function drawTray() {
    if (!tray) return;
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

  function drawVan(x, w) {
    if (!tray) return;
    const y = H - 52;
    ctx.save();
    ctx.translate(x, y);
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(0, 22, w * 0.62, 7, 0, 0, Math.PI * 2); ctx.fill();
    // body
    ctx.fillStyle = '#e2231a';
    rrect(-w / 2, -26, w, 24, 4); ctx.fill();
    // cargo box
    ctx.fillStyle = '#c81a11';
    rrect(-w / 2 + 2, -26, w * 0.62, 24, 4); ctx.fill();
    // cab
    ctx.fillStyle = '#f3f4f6';
    rrect(w / 2 - w * 0.3, -24, w * 0.3 - 2, 16, 3); ctx.fill();
    // window
    ctx.fillStyle = '#9fd8ef';
    rrect(w / 2 - w * 0.28, -22, w * 0.17, 8, 2); ctx.fill();
    // brand
    ctx.fillStyle = '#fff';
    ctx.font = '700 ' + Math.max(8, w * 0.13) + 'px Archivo, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('VIPRINT', -w * 0.18, -13);
    // wheels
    ctx.fillStyle = '#17181c';
    ctx.beginPath(); ctx.ellipse(-w * 0.3, 2, 5, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(w * 0.28, 2, 5, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawBanner() {
    if (!bannerText || bannerT <= 0) return;
    const a = Math.min(1, bannerT);
    const cx = fieldX + fieldW / 2;
    const y = H * 0.3;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(8,10,14,0.74)';
    rrect(cx - 160, y - 20, 320, 40, 20); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1.5;
    rrect(cx - 160, y - 20, 320, 40, 20); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = '700 15px Archivo, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(bannerText, cx, y);
    ctx.restore();
  }

  function drawCountdown() {
    const remain = Math.max(0, timerVal());
    const secs = Math.ceil(remain);
    const frac = remain / timerFull();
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

  function draw() {
    drawBase();
    if (phase === 2) {
      drawParticles();
      return;
    }
    if (phase === 3) {
      drawRoad();
      if (deliveryTarget > 0) drawClient(deliveryTarget);
      drawItems();
      drawParticles();
      drawVan(tray.x, tray.w);
      drawBanner();
    } else {
      drawItems();
      drawParticles();
      drawTray();
    }
    if (state === 'playing') drawCountdown();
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
      else if (phase !== 2) togglePause();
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
    hideAllCards();
    startCard.classList.add('show');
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
    if (state === 'playing' || state === 'transition') state = 'idle';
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
    muteBtn.textContent = muted ? '\u{1F507}' : '\u{1F50A}';
    muteBtn.setAttribute('aria-label', muted ? 'Aktivizo z\u00ebrin' : 'Fike z\u00ebrin');
  });

  /* ---- design desk option buttons (bound once) ---- */
  [[optColor, 'color'], [optEffect, 'effect'], [optLayout, 'layout']].forEach(function (pair) {
    const grp = pair[0], key = pair[1];
    if (!grp) return;
    grp.querySelectorAll('button').forEach(function (btn) {
      btn.addEventListener('click', function () { selectOption(key, btn); });
    });
  });
  if (designConfirm) designConfirm.addEventListener('click', confirmDesign);
  if (phaseBtn) phaseBtn.addEventListener('click', function () {
    if (phase === 2 || phase === 3) startPhase(phase);
  });
  if (sellLow)  sellLow.addEventListener('click', function () { sell('low'); });
  if (sellFair) sellFair.addEventListener('click', function () { sell('fair'); });
  if (sellHigh) sellHigh.addEventListener('click', function () { sell('high'); });

  /* ---- test hooks (never enabled in production) ---- */
  if (window.__ENABLE_GAME_TESTS__) {
    window.__APP_TEST__ = {
      gate: function () { return GATE; },
      forceEndPhase1: function () { if (phase === 1 && state === 'playing') showTransition(2); },
      startPhase: startPhase,
      order: function () { return orders[orderIdx] || null; },
      select: function (key, label) {
        const grp = key === 'color' ? optColor : key === 'effect' ? optEffect : optLayout;
        if (!grp) return false;
        let btn = null;
        grp.querySelectorAll('button').forEach(function (b) { if (b.textContent === label) btn = b; });
        if (btn) selectOption(key, btn);
        return !!btn;
      },
      confirmDesign: confirmDesign,
      moveTray: function (x) { if (tray) tray.x = clamp(x, fieldX + tray.w / 2, fieldX + fieldW - tray.w / 2); },
      deliveryTarget: function () { return deliveryTarget; },
      deliverReached: deliverReached,
      sell: sell,
      setLives: function (n) { lives = clamp(n, 0, 3); syncHud(); },
      setScore: function (n) { score = Math.max(0, n); syncHud(); },
      setDeliveryTimer: function (n) { deliveryTimer = Math.max(0, n); },
      items: function () {
        return items.map(function (it) { return { type: it.type, x: it.x, y: it.y, w: it.w, h: it.h }; });
      },
      trayX: function () { return tray ? tray.x : 0; },
      state: function () {
        return {
          phase: phase, state: state, paused: paused,
          score: score, lives: lives, combo: combo,
          orderIdx: orderIdx, orderTimer: orderTimer,
          deliveries: deliveries, deliveryTimer: deliveryTimer,
          selling: selling, timeLeft: timeLeft, high: high
        };
      }
    };
  }

  // seed HUD high score
  elHigh.textContent = high;
  syncFsBtn();
  syncPauseBtn();
})();
