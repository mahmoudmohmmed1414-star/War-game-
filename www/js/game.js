/**
 * Rifraf (Sky Hop) v1.2.0 — 2D HTML5 Canvas portrait arcade game.
 * Features:
 *  - Level progression & smooth sky atmosphere transitions every 10 points:
 *      Morning (0-9) -> Orange Sunset (10-19) -> Moonlit Night (20-29) -> looping
 *  - Bird Skins Shop (Classic, Golden, Swift Blue, Ninja) unlocked via High Score or AdMob Rewarded Ad
 *  - Shield Power-up (single-hit protection bubble with rebound, invulnerability window, sound & particles)
 *  - Google Play Privacy Policy modal
 *  - Responsive virtual coordinate engine, medals, stars (+3), Web Audio SFX, AdMob Banner/Interstitial/Rewarded
 */
(function () {
  'use strict';

  const STORAGE_BEST_KEY = 'rifraf_best_score_v1';

  const WORLD_H = 720;
  const GROUND_H = 98;
  const PLAY_H = WORLD_H - GROUND_H;

  // Physics (smoothly scales from gentle at Level 1 to snappy in fast levels)
  const BASE_GRAVITY = 1040;
  const MAX_GRAVITY = 1580;
  const BASE_FLAP_VELOCITY = -382;
  const MAX_FLAP_VELOCITY = -470;
  const BASE_MAX_FALL = 540;
  const MAX_FALL_SPEED = 760;
  const BIRD_RADIUS = 17;
  const HITBOX_RADIUS = 13;

  // Obstacles & difficulty curve
  const PIPE_WIDTH = 74;
  const BASE_SPEED = 96;          // Half of the previous 192 starting speed
  const SPEED_PER_LEVEL = 36;     // Noticeable smooth ramp each 10-point level
  const MAX_SPEED = 315;          // Fast, thrilling speed in advanced levels
  const BASE_GAP = 192;
  const GAP_REDUCE_PER_LEVEL = 7;
  const MIN_GAP = 136;
  const BASE_SPACING = 248;
  const MIN_SPACING = 208;

  // Level cycle every 10 points: Bright Morning -> Orange Sunset -> Moonlit Night
  const LEVEL_SCORE_STEP = 10;
  const LEVEL_STAGES = [
    {
      name: 'صباح مشرق',
      short: 'صباح',
      top: [28, 138, 206],
      mid: [106, 200, 238],
      horizon: [250, 229, 184],
      hillFar: [92, 166, 186],
      hillNear: [56, 138, 134],
      sun: [255, 246, 198],
      cloudTint: [255, 253, 248],
      stars: 0,
      moon: 0
    },
    {
      name: 'وقت الغروب',
      short: 'غروب',
      top: [112, 68, 118],
      mid: [232, 116, 56],
      horizon: [255, 196, 108],
      hillFar: [148, 86, 86],
      hillNear: [86, 56, 72],
      sun: [255, 168, 76],
      cloudTint: [255, 220, 186],
      stars: 0.22,
      moon: 0
    },
    {
      name: 'ليل مقمر',
      short: 'ليل',
      top: [12, 24, 54],
      mid: [28, 56, 98],
      horizon: [66, 114, 146],
      hillFar: [22, 46, 72],
      hillNear: [14, 34, 54],
      sun: [255, 220, 140],
      cloudTint: [158, 182, 212],
      stars: 1,
      moon: 1
    }
  ];

  const STATE = {
    START: 'start',
    READY: 'ready',
    PLAYING: 'playing',
    PAUSED: 'paused',
    GAMEOVER: 'gameover',
    SKINS: 'skins',
    PRIVACY: 'privacy'
  };

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function lerpRgb(c1, c2, t) {
    return `rgb(${Math.round(lerp(c1[0], c2[0], t))}, ${Math.round(
      lerp(c1[1], c2[1], t)
    )}, ${Math.round(lerp(c1[2], c2[2], t))})`;
  }

  function getLevelNumber(s) {
    return Math.floor(Math.max(0, s) / LEVEL_SCORE_STEP) + 1;
  }

  function getStageMeta(levelNum) {
    return LEVEL_STAGES[(levelNum - 1) % LEVEL_STAGES.length];
  }

  // DOM references
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const stageWrap = document.getElementById('stageWrap');

  const startScreen = document.getElementById('startScreen');
  const skinsScreen = document.getElementById('skinsScreen');
  const privacyScreen = document.getElementById('privacyScreen');
  const rewardAdSim = document.getElementById('rewardAdSim');
  const rewardSimCountdown = document.getElementById('rewardSimCountdown');
  const rewardSimBar = document.getElementById('rewardSimBar');
  const pauseScreen = document.getElementById('pauseScreen');
  const gameOverScreen = document.getElementById('gameOverScreen');
  const readyPrompt = document.getElementById('readyPrompt');

  const scoreDisplay = document.getElementById('scoreDisplay');
  const currentScoreEl = document.getElementById('currentScore');
  const levelBadgeEl = document.getElementById('levelBadge');
  const shieldIndicator = document.getElementById('shieldIndicator');
  const toastBanner = document.getElementById('toastBanner');
  const toastText = document.getElementById('toastText');

  const hudBestScoreEl = document.getElementById('hudBestScore');
  const startBestScoreEl = document.getElementById('startBestScore');
  const finalScoreEl = document.getElementById('finalScore');
  const finalBestScoreEl = document.getElementById('finalBestScore');
  const finalLevelLabel = document.getElementById('finalLevelLabel');
  const unlockedSkinNotice = document.getElementById('unlockedSkinNotice');
  const newRecordBadge = document.getElementById('newRecordBadge');
  const medalCircle = document.getElementById('medalCircle');
  const medalLabel = document.getElementById('medalLabel');

  const playBtn = document.getElementById('playBtn');
  const skinsBtn = document.getElementById('skinsBtn');
  const closeSkinsBtn = document.getElementById('closeSkinsBtn');
  const skinsGrid = document.getElementById('skinsGrid');
  const privacyBtn = document.getElementById('privacyBtn');
  const closePrivacyBtn = document.getElementById('closePrivacyBtn');
  const privacyOkBtn = document.getElementById('privacyOkBtn');

  const restartBtn = document.getElementById('restartBtn');
  const homeBtn = document.getElementById('homeBtn');
  const pauseBtn = document.getElementById('pauseBtn');
  const resumeBtn = document.getElementById('resumeBtn');
  const homeFromPauseBtn = document.getElementById('homeFromPauseBtn');
  const muteBtn = document.getElementById('muteBtn');
  const soundOnIcon = document.getElementById('soundOnIcon');
  const soundOffIcon = document.getElementById('soundOffIcon');
  const pauseIcon = document.getElementById('pauseIcon');
  const resumeIcon = document.getElementById('resumeIcon');

  // Engine state
  let worldW = 405;
  let gameState = STATE.START;
  let lastFrame = 0;
  let elapsedTime = 0;

  let score = 0;
  let currentLevel = 1;
  let bestScore = loadBestScore();
  let isNewRecord = false;
  let newlyUnlockedThisRun = [];
  let groundScroll = 0;
  let bgScroll = 0;
  let shakeTime = 0;
  let shakeMagnitude = 0;
  let hitFlash = 0;
  let shieldFlash = 0;
  let pipesSinceLastShield = 0;

  // Smooth atmosphere interpolation state
  let blendedStage = 0; // continuous index across LEVEL_STAGES (wraps smoothly)
  let effectiveSpeed = BASE_SPEED;

  let gameOverTimer = null;
  let scoreBumpTimer = null;
  let toastTimer = null;
  let counterFrame = null;
  let shopPreviewFrame = null;
  let shopPreviewCanvases = [];

  const bird = {
    x: 108,
    y: PLAY_H * 0.44,
    vy: 0,
    angle: 0,
    wingPhase: 0,
    scaleX: 1,
    scaleY: 1,
    blinkTimer: 2.2,
    blinking: false,
    alive: true,
    hasShield: false,
    invulnTimer: 0
  };

  let pipes = [];
  let stars = [];
  let shields = [];
  let particles = [];
  let rings = [];
  let floaters = [];
  let clouds = [];
  let twinkleStars = [];

  function loadBestScore() {
    try {
      const val = parseInt(localStorage.getItem(STORAGE_BEST_KEY) || '0', 10);
      return Number.isFinite(val) && val >= 0 ? val : 0;
    } catch (_) {
      return 0;
    }
  }

  function saveBestScore(val) {
    try {
      localStorage.setItem(STORAGE_BEST_KEY, String(val));
    } catch (_) {}
  }

  function updateBestScoreUI() {
    hudBestScoreEl.textContent = String(bestScore);
    startBestScoreEl.textContent = String(bestScore);
  }

  function updateMuteUI() {
    const muted = window.SoundEngine.isMuted();
    soundOnIcon.hidden = muted;
    soundOffIcon.hidden = !muted;
    muteBtn.setAttribute('aria-pressed', String(muted));
  }

  function updatePauseUI(paused) {
    pauseIcon.hidden = paused;
    resumeIcon.hidden = !paused;
  }

  function updateLevelHUD() {
    const meta = getStageMeta(currentLevel);
    levelBadgeEl.textContent = `المستوى ${currentLevel} • ${meta.short}`;
  }

  function updateShieldHUD() {
    shieldIndicator.hidden = !(
      bird.hasShield &&
      (gameState === STATE.PLAYING || gameState === STATE.PAUSED || gameState === STATE.READY)
    );
  }

  function showToast(message, durationMs = 2400) {
    toastText.textContent = message;
    toastBanner.hidden = false;
    // Restart animation cleanly
    toastBanner.style.animation = 'none';
    void toastBanner.offsetWidth;
    toastBanner.style.animation = '';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastBanner.hidden = true;
    }, durationMs);
  }

  function resize() {
    const rect = stageWrap.getBoundingClientRect();
    const cssW = Math.max(240, rect.width || window.innerWidth);
    const cssH = Math.max(360, rect.height || window.innerHeight);

    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);

    worldW = clamp((cssW / cssH) * WORLD_H, 320, 560);
    bird.x = Math.round(worldW * 0.27);
  }

  function seedBackdrop() {
    clouds = [];
    for (let i = 0; i < 6; i++) {
      clouds.push({
        x: Math.random() * 620,
        y: 65 + Math.random() * 210,
        scale: 0.6 + Math.random() * 0.72,
        speed: 14 + Math.random() * 18,
        alpha: 0.56 + Math.random() * 0.34
      });
    }

    twinkleStars = [];
    for (let i = 0; i < 48; i++) {
      twinkleStars.push({
        x: Math.random(),
        y: Math.random() * 0.58,
        r: 0.9 + Math.random() * 2.0,
        phase: Math.random() * Math.PI * 2,
        speed: 1.4 + Math.random() * 2.6
      });
    }
  }

  function resetWorld() {
    pipes = [];
    stars = [];
    shields = [];
    particles = [];
    rings = [];
    floaters = [];
    score = 0;
    currentLevel = 1;
    blendedStage = 0;
    effectiveSpeed = BASE_SPEED;
    isNewRecord = false;
    newlyUnlockedThisRun = [];
    pipesSinceLastShield = 0;
    shakeTime = 0;
    shakeMagnitude = 0;
    hitFlash = 0;
    shieldFlash = 0;

    currentScoreEl.textContent = '0';
    updateLevelHUD();

    bird.x = Math.round(worldW * 0.27);
    bird.y = PLAY_H * 0.44;
    bird.vy = 0;
    bird.angle = 0;
    bird.wingPhase = 0;
    bird.scaleX = 1;
    bird.scaleY = 1;
    bird.alive = true;
    bird.hasShield = false;
    bird.invulnTimer = 0;
    updateShieldHUD();
  }

  function getDifficulty() {
    const lvlIdx = currentLevel - 1;
    const targetSpeed = Math.min(MAX_SPEED, BASE_SPEED + lvlIdx * SPEED_PER_LEVEL);
    const gap = Math.max(MIN_GAP, BASE_GAP - lvlIdx * GAP_REDUCE_PER_LEVEL);
    const spacing = Math.max(MIN_SPACING, BASE_SPACING - lvlIdx * 6);
    return { speed: effectiveSpeed, targetSpeed, gap, spacing };
  }

  function getPhysics() {
    // Smoothly ramp gravity, flap impulse, and max fall speed with horizontal speed
    // so Level 1 feels gentle & floaty while advanced levels feel snappy & fast.
    const t = clamp((effectiveSpeed - BASE_SPEED) / (240 - BASE_SPEED), 0, 1);
    return {
      gravity: lerp(BASE_GRAVITY, MAX_GRAVITY, t),
      flapVelocity: lerp(BASE_FLAP_VELOCITY, MAX_FLAP_VELOCITY, t),
      maxFall: lerp(BASE_MAX_FALL, MAX_FALL_SPEED, t)
    };
  }

  function getInterpolatedTheme() {
    const count = LEVEL_STAGES.length;
    const wrapped = ((blendedStage % count) + count) % count;
    const i0 = Math.floor(wrapped);
    const i1 = (i0 + 1) % count;
    const t = wrapped - i0;
    const s = t * t * (3 - 2 * t);
    const a = LEVEL_STAGES[i0];
    const b = LEVEL_STAGES[i1];
    return {
      top: lerpRgb(a.top, b.top, s),
      mid: lerpRgb(a.mid, b.mid, s),
      horizon: lerpRgb(a.horizon, b.horizon, s),
      hillFar: lerpRgb(a.hillFar, b.hillFar, s),
      hillNear: lerpRgb(a.hillNear, b.hillNear, s),
      sun: lerpRgb(a.sun, b.sun, s),
      cloudTint: [
        Math.round(lerp(a.cloudTint[0], b.cloudTint[0], s)),
        Math.round(lerp(a.cloudTint[1], b.cloudTint[1], s)),
        Math.round(lerp(a.cloudTint[2], b.cloudTint[2], s))
      ],
      stars: lerp(a.stars, b.stars, s),
      moon: lerp(a.moon, b.moon, s)
    };
  }

  function spawnPipePair(xPos) {
    const diff = getDifficulty();
    const minTop = 86;
    const maxTop = Math.max(minTop + 20, PLAY_H - diff.gap - 86);
    const gapTop = minTop + Math.random() * (maxTop - minTop);

    pipes.push({
      x: xPos,
      gapTop,
      gapHeight: diff.gap,
      scored: false
    });

    pipesSinceLastShield += 1;
    const canSpawnShield = !bird.hasShield && shields.length === 0 && pipesSinceLastShield >= 5;
    const shieldChance = Math.min(0.42, 0.14 + (pipesSinceLastShield - 5) * 0.08);

    if (canSpawnShield && Math.random() < shieldChance) {
      pipesSinceLastShield = 0;
      shields.push({
        x: xPos + PIPE_WIDTH / 2,
        y: gapTop + diff.gap / 2,
        radius: 17,
        phase: Math.random() * Math.PI * 2,
        collected: false
      });
    } else if (Math.random() < 0.56) {
      stars.push({
        x: xPos + PIPE_WIDTH / 2,
        y: gapTop + diff.gap / 2 + (Math.random() - 0.5) * Math.min(34, diff.gap * 0.24),
        radius: 13,
        phase: Math.random() * Math.PI * 2,
        collected: false
      });
    }
  }

  function checkLevelAdvance() {
    const newLevel = getLevelNumber(score);
    if (newLevel > currentLevel) {
      currentLevel = newLevel;
      updateLevelHUD();
      const meta = getStageMeta(currentLevel);
      showToast(`المستوى ${currentLevel} • ${meta.name}!`, 2600);
      window.SoundEngine.playLevelUp();

      rings.push({
        x: bird.x,
        y: bird.y,
        r: 18,
        maxR: 130,
        color: '#ffe88a',
        life: 0.55,
        maxLife: 0.55
      });
    }
  }

  function bumpScore(amount, worldX, worldY, isBonus) {
    score += amount;
    currentScoreEl.textContent = String(score);
    currentScoreEl.classList.add('bump');
    clearTimeout(scoreBumpTimer);
    scoreBumpTimer = setTimeout(() => {
      currentScoreEl.classList.remove('bump');
    }, 170);

    if (score > bestScore) {
      bestScore = score;
      isNewRecord = true;
      saveBestScore(bestScore);
      updateBestScoreUI();

      // Auto-unlock skins earned by reaching new High Score
      const unlocked = window.SkinManager.checkScoreUnlocks(bestScore);
      if (unlocked.length > 0) {
        newlyUnlockedThisRun.push(...unlocked);
        window.SoundEngine.playUnlock();
        showToast(`فتح شكل جديد: ${unlocked[0].name}!`, 2800);
      }
    }

    checkLevelAdvance();

    floaters.push({
      x: worldX,
      y: worldY,
      vy: -78,
      life: 0.78,
      maxLife: 0.78,
      text: `+${amount}`,
      color: isBonus ? '#ffdf6b' : '#ffffff',
      size: isBonus ? 28 : 22
    });
  }

  function spawnFeatherParticles() {
    const skin = window.SkinManager.getSelected();
    const colors = skin.particleColors;
    for (let i = 0; i < 6; i++) {
      particles.push({
        x: bird.x - 10 + (Math.random() - 0.5) * 14,
        y: bird.y + 8 + (Math.random() - 0.5) * 8,
        vx: -48 - Math.random() * 96,
        vy: 28 + Math.random() * 105,
        size: 3.5 + Math.random() * 3.5,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 8,
        color: colors[i % colors.length],
        life: 0.42 + Math.random() * 0.25,
        maxLife: 0.67,
        shape: skin.id === 'swift_blue' ? 'spark' : 'feather'
      });
    }
  }

  function spawnStarBurst(x, y) {
    const colors = ['#ffe97d', '#ffb82e', '#fff7d1', '#ff8c3a'];
    for (let i = 0; i < 14; i++) {
      const ang = (Math.PI * 2 * i) / 14 + Math.random() * 0.25;
      const spd = 75 + Math.random() * 155;
      particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 4 + Math.random() * 4,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 12,
        color: colors[i % colors.length],
        life: 0.48 + Math.random() * 0.22,
        maxLife: 0.7,
        shape: 'spark'
      });
    }
  }

  function spawnShieldBurst(x, y, shattering) {
    const colors = ['#c9fcff', '#26d7ea', '#00a8c6', '#ffffff'];
    const count = shattering ? 22 : 16;
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.2;
      const spd = shattering ? 110 + Math.random() * 190 : 65 + Math.random() * 135;
      particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: shattering ? 4.5 + Math.random() * 4.5 : 3.5 + Math.random() * 3.5,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 14,
        color: colors[i % colors.length],
        life: 0.5 + Math.random() * 0.26,
        maxLife: 0.76,
        shape: shattering ? 'shard' : 'spark'
      });
    }
    rings.push({
      x,
      y,
      r: 16,
      maxR: shattering ? 96 : 74,
      color: '#6df5ff',
      life: 0.42,
      maxLife: 0.42
    });
  }

  function spawnCrashBurst() {
    const colors = ['#fff5d8', '#ffcf54', '#f06224', '#d8e4ec'];
    for (let i = 0; i < 18; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 60 + Math.random() * 210;
      particles.push({
        x: bird.x,
        y: bird.y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 40,
        size: 4 + Math.random() * 5,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 10,
        color: colors[i % colors.length],
        life: 0.55 + Math.random() * 0.35,
        maxLife: 0.9,
        shape: i % 2 === 0 ? 'feather' : 'circle'
      });
    }
  }

  function flap() {
    bird.vy = getPhysics().flapVelocity;
    bird.scaleX = 0.86;
    bird.scaleY = 1.18;
    bird.wingPhase = 0;
    spawnFeatherParticles();
    window.SoundEngine.playFlap();
  }

  function setOverlays() {
    startScreen.hidden = gameState !== STATE.START;
    skinsScreen.hidden = gameState !== STATE.SKINS;
    privacyScreen.hidden = gameState !== STATE.PRIVACY;
    pauseScreen.hidden = gameState !== STATE.PAUSED;
    gameOverScreen.hidden = gameState !== STATE.GAMEOVER;
    readyPrompt.hidden = gameState !== STATE.READY;

    const showScoreHud =
      gameState === STATE.READY ||
      gameState === STATE.PLAYING ||
      gameState === STATE.PAUSED;
    scoreDisplay.hidden = !showScoreHud;
    pauseBtn.hidden = !(gameState === STATE.PLAYING || gameState === STATE.PAUSED);
    updatePauseUI(gameState === STATE.PAUSED);
    updateShieldHUD();

    if (gameState !== STATE.SKINS) {
      stopShopPreviews();
    }
  }

  function startReady() {
    clearTimeout(gameOverTimer);
    cancelAnimationFrame(counterFrame);
    window.SoundEngine.unlock();
    window.SoundEngine.playClick();
    resetWorld();
    gameState = STATE.READY;
    setOverlays();
  }

  function beginActivePlay() {
    gameState = STATE.PLAYING;
    spawnPipePair(worldW + 130);
    setOverlays();
    flap();
  }

  function togglePause() {
    if (gameState === STATE.PLAYING) {
      gameState = STATE.PAUSED;
      window.SoundEngine.playClick();
      setOverlays();
    } else if (gameState === STATE.PAUSED) {
      gameState = STATE.PLAYING;
      lastFrame = performance.now();
      window.SoundEngine.playClick();
      setOverlays();
    }
  }

  function goHome() {
    clearTimeout(gameOverTimer);
    cancelAnimationFrame(counterFrame);
    window.SoundEngine.playClick();
    resetWorld();
    gameState = STATE.START;
    setOverlays();
  }

  // ---------- Skins Shop UI ----------
  function openSkinsShop() {
    window.SoundEngine.unlock();
    window.SoundEngine.playClick();
    // Ensure score-earned unlocks are synced before rendering shop
    window.SkinManager.checkScoreUnlocks(bestScore);
    gameState = STATE.SKINS;
    renderSkinsShop();
    setOverlays();
    startShopPreviews();
  }

  function closeSkinsShop() {
    window.SoundEngine.playClick();
    gameState = STATE.START;
    setOverlays();
  }

  function renderSkinsShop() {
    skinsGrid.innerHTML = '';
    shopPreviewCanvases = [];

    const allSkins = window.SkinManager.getAll();
    const selectedId = window.SkinManager.getSelectedId();

    allSkins.forEach((skin) => {
      const unlocked = window.SkinManager.isUnlocked(skin.id);
      const isSelected = selectedId === skin.id;

      const card = document.createElement('div');
      card.className = `skin-card${isSelected ? ' selected' : ''}`;

      const previewBox = document.createElement('div');
      previewBox.className = `skin-preview-box skin-bg-${skin.id}`;

      const previewCanvas = document.createElement('canvas');
      previewCanvas.width = 160;
      previewCanvas.height = 96;
      previewCanvas.className = 'skin-preview-canvas';
      previewBox.appendChild(previewCanvas);
      shopPreviewCanvases.push({ canvas: previewCanvas, skinId: skin.id });

      if (!unlocked) {
        const lockTag = document.createElement('span');
        lockTag.className = 'skin-lock-tag';
        lockTag.textContent = 'مغلق';
        previewBox.appendChild(lockTag);
      }

      const nameEl = document.createElement('h3');
      nameEl.className = 'skin-name';
      nameEl.textContent = skin.name;

      const descEl = document.createElement('p');
      descEl.className = 'skin-desc';
      descEl.textContent = skin.desc;

      const actionsEl = document.createElement('div');
      actionsEl.className = 'skin-actions';

      if (unlocked) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `skin-btn ${isSelected ? 'skin-btn-selected' : 'skin-btn-select'}`;
        btn.textContent = isSelected ? 'مُختار ✓' : 'اختيار';
        if (!isSelected) {
          btn.addEventListener('click', () => {
            window.SkinManager.select(skin.id);
            window.SoundEngine.playClick();
            renderSkinsShop();
          });
        }
        actionsEl.appendChild(btn);
      } else {
        const adBtn = document.createElement('button');
        adBtn.type = 'button';
        adBtn.className = 'skin-btn skin-btn-ad';
        adBtn.textContent = 'فتح بإعلان مكافأة';
        adBtn.addEventListener('click', () => watchAdToUnlockSkin(skin));
        actionsEl.appendChild(adBtn);

        const hintEl = document.createElement('span');
        hintEl.className = 'skin-score-hint';
        hintEl.textContent = `أو مجاناً عند ${skin.unlockScore} نقطة`;
        actionsEl.appendChild(hintEl);
      }

      card.appendChild(previewBox);
      card.appendChild(nameEl);
      card.appendChild(descEl);
      card.appendChild(actionsEl);
      skinsGrid.appendChild(card);
    });
  }

  function startShopPreviews() {
    stopShopPreviews();
    function tick(now) {
      if (gameState !== STATE.SKINS) return;
      const t = now / 1000;
      for (const item of shopPreviewCanvases) {
        const pCtx = item.canvas.getContext('2d');
        pCtx.clearRect(0, 0, item.canvas.width, item.canvas.height);
        pCtx.save();
        pCtx.translate(82, 50 + Math.sin(t * 3.8 + item.skinId.length) * 4.5);
        pCtx.scale(1.22, 1.22);
        window.SkinManager.drawBird(pCtx, item.skinId, {
          radius: 17,
          wingPhase: t * 10,
          alive: true,
          blinking: false,
          time: t
        });
        pCtx.restore();
      }
      shopPreviewFrame = requestAnimationFrame(tick);
    }
    shopPreviewFrame = requestAnimationFrame(tick);
  }

  function stopShopPreviews() {
    if (shopPreviewFrame) {
      cancelAnimationFrame(shopPreviewFrame);
      shopPreviewFrame = null;
    }
  }

  async function watchAdToUnlockSkin(skin) {
    window.SoundEngine.unlock();
    window.SoundEngine.playClick();

    const isNative = Boolean(window.AdManager && window.AdManager.isNative);

    if (!isNative) {
      // Show friendly simulated Rewarded Ad modal in web browser preview
      rewardAdSim.hidden = false;
      rewardSimCountdown.textContent = '2';
      rewardSimBar.style.transition = 'none';
      rewardSimBar.style.width = '0%';
      void rewardSimBar.offsetWidth;
      rewardSimBar.style.transition = 'width 1.8s linear';
      rewardSimBar.style.width = '100%';
    }

    const result = await window.AdManager.showRewardedAd((secLeft) => {
      rewardSimCountdown.textContent = String(secLeft);
    });

    if (!isNative) {
      rewardAdSim.hidden = true;
    }

    if (result && result.rewarded) {
      window.SkinManager.unlock(skin.id);
      window.SkinManager.select(skin.id);
      window.SoundEngine.playUnlock();
      showToast(`تم فتح واختيار ${skin.name}!`, 2600);
      renderSkinsShop();
    } else if (result && result.reason === 'not_ready') {
      showToast('الإعلان غير متاح حالياً، حاول بعد لحظات', 2500);
    } else if (result && result.reason === 'dismissed') {
      showToast('أكمل مشاهدة الإعلان لفتح الشكل', 2400);
    }
  }

  // ---------- Privacy Policy Modal ----------
  function openPrivacy() {
    window.SoundEngine.unlock();
    window.SoundEngine.playClick();
    gameState = STATE.PRIVACY;
    setOverlays();
  }

  function closePrivacy() {
    window.SoundEngine.playClick();
    gameState = STATE.START;
    setOverlays();
  }

  // ---------- Game Over & Shield Save ----------
  function applyMedal(finalScore) {
    medalCircle.className = 'medal-circle';
    if (finalScore >= 100) {
      medalCircle.classList.add('medal-platinum');
      medalLabel.textContent = 'ميدالية بلاتينية';
    } else if (finalScore >= 50) {
      medalCircle.classList.add('medal-gold');
      medalLabel.textContent = 'ميدالية ذهبية';
    } else if (finalScore >= 25) {
      medalCircle.classList.add('medal-silver');
      medalLabel.textContent = 'ميدالية فضية';
    } else if (finalScore >= 10) {
      medalCircle.classList.add('medal-bronze');
      medalLabel.textContent = 'ميدالية برونزية';
    } else {
      medalCircle.classList.add('medal-none');
      medalLabel.textContent = 'حاول مجدداً';
    }
  }

  function animateFinalScore(target) {
    cancelAnimationFrame(counterFrame);
    if (target <= 0) {
      finalScoreEl.textContent = '0';
      return;
    }
    const start = performance.now();
    const duration = Math.min(720, 260 + target * 12);

    function step(now) {
      const p = clamp((now - start) / duration, 0, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      finalScoreEl.textContent = String(Math.round(target * eased));
      if (p < 1) {
        counterFrame = requestAnimationFrame(step);
      }
    }
    counterFrame = requestAnimationFrame(step);
  }

  function consumeShield(fromGround) {
    bird.hasShield = false;
    bird.invulnTimer = 1.25;
    shieldFlash = 0.25;
    shakeTime = 0.22;
    shakeMagnitude = 6.5;
    updateShieldHUD();
    spawnShieldBurst(bird.x, bird.y, true);
    window.SoundEngine.playShieldBreak();

    const { flapVelocity } = getPhysics();
    if (fromGround) {
      bird.vy = flapVelocity * 1.18;
    } else {
      bird.vy = Math.min(bird.vy, flapVelocity * 0.55);
    }

    floaters.push({
      x: bird.x,
      y: bird.y - 28,
      vy: -65,
      life: 0.9,
      maxLife: 0.9,
      text: 'أنقذك الدرع!',
      color: '#9df7ff',
      size: 20
    });
  }

  function triggerCrash() {
    if (!bird.alive) return;
    bird.alive = false;
    shakeTime = 0.28;
    shakeMagnitude = 9;
    hitFlash = 0.22;
    spawnCrashBurst();
    window.SoundEngine.playHit();

    clearTimeout(gameOverTimer);
    gameOverTimer = setTimeout(() => {
      gameState = STATE.GAMEOVER;
      newRecordBadge.hidden = !isNewRecord;
      finalBestScoreEl.textContent = String(bestScore);
      const meta = getStageMeta(currentLevel);
      finalLevelLabel.textContent = `وصلت إلى المستوى ${currentLevel} • ${meta.name}`;

      if (newlyUnlockedThisRun.length > 0) {
        unlockedSkinNotice.hidden = false;
        const names = newlyUnlockedThisRun.map((s) => s.name).join('، ');
        unlockedSkinNotice.textContent = `مبروك! فتحت: ${names}`;
      } else {
        unlockedSkinNotice.hidden = true;
      }

      applyMedal(score);
      setOverlays();
      animateFinalScore(score);

      if (isNewRecord && score > 0) {
        window.SoundEngine.playRecord();
      }

      if (window.AdManager && typeof window.AdManager.onGameOver === 'function') {
        window.AdManager.onGameOver();
      }
    }, 580);
  }

  function circleRectHit(cx, cy, r, rx, ry, rw, rh) {
    const nearestX = clamp(cx, rx, rx + rw);
    const nearestY = clamp(cy, ry, ry + rh);
    const dx = cx - nearestX;
    const dy = cy - nearestY;
    return dx * dx + dy * dy < r * r;
  }

  function update(dt) {
    elapsedTime += dt;

    if (gameState !== STATE.PAUSED) {
      for (const c of clouds) {
        c.x -= c.speed * dt;
        if (c.x < -120) {
          c.x = worldW + 90 + Math.random() * 60;
          c.y = 60 + Math.random() * 215;
          c.scale = 0.6 + Math.random() * 0.72;
        }
      }
    }

    if (gameState === STATE.PAUSED) return;

    // Smoothly transition blendedStage toward currentLevel - 1
    const targetStage = currentLevel - 1;
    if (Math.abs(targetStage - blendedStage) > 0.002) {
      blendedStage += (targetStage - blendedStage) * Math.min(1, dt * 1.45);
    } else {
      blendedStage = targetStage;
    }

    if (shakeTime > 0) shakeTime = Math.max(0, shakeTime - dt);
    if (hitFlash > 0) hitFlash = Math.max(0, hitFlash - dt);
    if (shieldFlash > 0) shieldFlash = Math.max(0, shieldFlash - dt);
    if (bird.invulnTimer > 0) bird.invulnTimer = Math.max(0, bird.invulnTimer - dt);

    bird.scaleX = lerp(bird.scaleX, 1, Math.min(1, dt * 11));
    bird.scaleY = lerp(bird.scaleY, 1, Math.min(1, dt * 11));

    bird.blinkTimer -= dt;
    if (bird.blinkTimer <= 0) {
      if (!bird.blinking) {
        bird.blinking = true;
        bird.blinkTimer = 0.11;
      } else {
        bird.blinking = false;
        bird.blinkTimer = 2.4 + Math.random() * 2.5;
      }
    }

    if (
      gameState === STATE.START ||
      gameState === STATE.SKINS ||
      gameState === STATE.PRIVACY ||
      gameState === STATE.READY
    ) {
      const scrollSpeed = BASE_SPEED * 0.72;
      groundScroll = (groundScroll + scrollSpeed * dt) % 48;
      bgScroll = (bgScroll + scrollSpeed * 0.25 * dt) % 240;
      bird.y =
        PLAY_H * (gameState === STATE.READY ? 0.44 : 0.46) +
        Math.sin(elapsedTime * 3.4) * 11;
      bird.angle = Math.cos(elapsedTime * 3.4) * 0.09;
      bird.wingPhase += dt * 11;
      updateParticlesAndFloaters(dt);
      return;
    }

    if (gameState === STATE.PLAYING) {
      const targetDiff = getDifficulty();
      if (Math.abs(targetDiff.targetSpeed - effectiveSpeed) > 0.25) {
        effectiveSpeed += (targetDiff.targetSpeed - effectiveSpeed) * Math.min(1, dt * 1.35);
      } else {
        effectiveSpeed = targetDiff.targetSpeed;
      }
      const diff = getDifficulty();
      const phys = getPhysics();

      if (bird.alive) {
        groundScroll = (groundScroll + diff.speed * dt) % 48;
        bgScroll = (bgScroll + diff.speed * 0.24 * dt) % 240;

        bird.vy = Math.min(phys.maxFall, bird.vy + phys.gravity * dt);
        bird.y += bird.vy * dt;

        if (bird.y - HITBOX_RADIUS < 0) {
          bird.y = HITBOX_RADIUS;
          bird.vy = Math.max(0, bird.vy);
        }

        const targetAngle = clamp(bird.vy / 540, -0.48, 1.12);
        bird.angle = lerp(bird.angle, targetAngle, Math.min(1, dt * 12));
        bird.wingPhase += dt * (bird.vy < 0 ? 18 : 8.5);

        // Spawn next pipe pair
        const lastPipe = pipes[pipes.length - 1];
        if (!lastPipe || worldW + 40 - lastPipe.x >= diff.spacing) {
          spawnPipePair(worldW + 42);
        }

        // Update pipes & check collisions
        for (const p of pipes) {
          p.x -= diff.speed * dt;

          if (!p.scored && p.x + PIPE_WIDTH * 0.5 < bird.x) {
            p.scored = true;
            bumpScore(1, bird.x + 12, bird.y - 34, false);
            window.SoundEngine.playScore();
          }

          if (bird.invulnTimer <= 0) {
            const hitTop = circleRectHit(
              bird.x,
              bird.y,
              HITBOX_RADIUS,
              p.x + 3,
              -40,
              PIPE_WIDTH - 6,
              p.gapTop + 40
            );
            const hitBot = circleRectHit(
              bird.x,
              bird.y,
              HITBOX_RADIUS,
              p.x + 3,
              p.gapTop + p.gapHeight,
              PIPE_WIDTH - 6,
              PLAY_H - (p.gapTop + p.gapHeight)
            );
            if (hitTop || hitBot) {
              if (bird.hasShield) {
                consumeShield(false);
              } else {
                triggerCrash();
              }
            }
          }
        }
        pipes = pipes.filter((p) => p.x + PIPE_WIDTH > -40);

        // Update collectible golden stars
        for (const s of stars) {
          s.x -= diff.speed * dt;
          s.phase += dt * 4.2;
          if (!s.collected) {
            const dx = bird.x - s.x;
            const dy = bird.y - s.y;
            const hitDist = HITBOX_RADIUS + s.radius + 5;
            if (dx * dx + dy * dy <= hitDist * hitDist) {
              s.collected = true;
              spawnStarBurst(s.x, s.y);
              bumpScore(3, s.x, s.y - 20, true);
              window.SoundEngine.playStar();
            }
          }
        }
        stars = stars.filter((s) => !s.collected && s.x > -40);

        // Update collectible Shield power-ups
        for (const sh of shields) {
          sh.x -= diff.speed * dt;
          sh.phase += dt * 3.8;
          if (!sh.collected) {
            const dx = bird.x - sh.x;
            const dy = bird.y - sh.y;
            const hitDist = HITBOX_RADIUS + sh.radius + 7;
            if (dx * dx + dy * dy <= hitDist * hitDist) {
              sh.collected = true;
              bird.hasShield = true;
              updateShieldHUD();
              spawnShieldBurst(sh.x, sh.y, false);
              window.SoundEngine.playShieldPickup();
              floaters.push({
                x: sh.x,
                y: sh.y - 22,
                vy: -70,
                life: 0.9,
                maxLife: 0.9,
                text: 'درع حماية!',
                color: '#9df7ff',
                size: 20
              });
            }
          }
        }
        shields = shields.filter((sh) => !sh.collected && sh.x > -44);

        // Ground collision
        if (bird.y + HITBOX_RADIUS >= PLAY_H) {
          bird.y = PLAY_H - HITBOX_RADIUS;
          if (bird.hasShield) {
            consumeShield(true);
          } else {
            triggerCrash();
          }
        }
      } else {
        bird.vy = Math.min(MAX_FALL_SPEED, bird.vy + MAX_GRAVITY * 1.15 * dt);
        bird.y = Math.min(PLAY_H - HITBOX_RADIUS + 2, bird.y + bird.vy * dt);
        bird.angle = lerp(bird.angle, 1.48, Math.min(1, dt * 8));
      }
    }

    updateParticlesAndFloaters(dt);
  }

  function updateParticlesAndFloaters(dt) {
    for (const p of particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.shape !== 'spark') {
        p.vy += 420 * dt;
      } else {
        p.vx *= 0.96;
        p.vy *= 0.96;
      }
      p.rot += p.vrot * dt;
      p.life -= dt;
    }
    particles = particles.filter((p) => p.life > 0);

    for (const r of rings) {
      r.life -= dt;
      const p = 1 - r.life / r.maxLife;
      r.r = lerp(16, r.maxR, p);
    }
    rings = rings.filter((r) => r.life > 0);

    for (const f of floaters) {
      f.y += f.vy * dt;
      f.vy *= 0.94;
      f.life -= dt;
    }
    floaters = floaters.filter((f) => f.life > 0);
  }

  // ---------- Rendering ----------
  function drawSkyAndBackdrop(theme) {
    const skyGrad = ctx.createLinearGradient(0, 0, 0, PLAY_H);
    skyGrad.addColorStop(0, theme.top);
    skyGrad.addColorStop(0.58, theme.mid);
    skyGrad.addColorStop(1, theme.horizon);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, worldW, PLAY_H);

    // Twinkling stars
    if (theme.stars > 0.02) {
      for (const st of twinkleStars) {
        const alpha = theme.stars * (0.4 + 0.6 * Math.sin(elapsedTime * st.speed + st.phase));
        ctx.fillStyle = `rgba(255, 252, 232, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(st.x * worldW, st.y * PLAY_H, st.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Sun or Crescent Moon
    const celX = worldW * 0.76;
    const celY = lerp(PLAY_H * 0.22, PLAY_H * 0.34, theme.stars > 0 && theme.moon < 0.5 ? 0.6 : 0);

    if (theme.moon > 0.45) {
      ctx.save();
      ctx.globalAlpha = clamp((theme.moon - 0.45) / 0.55, 0, 1);
      const glow = ctx.createRadialGradient(celX, PLAY_H * 0.22, 8, celX, PLAY_H * 0.22, 72);
      glow.addColorStop(0, 'rgba(220, 240, 255, 0.38)');
      glow.addColorStop(1, 'rgba(220, 240, 255, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(celX, PLAY_H * 0.22, 72, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fff9df';
      ctx.beginPath();
      ctx.arc(celX, PLAY_H * 0.22, 25, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = theme.top;
      ctx.beginPath();
      ctx.arc(celX - 9.5, PLAY_H * 0.22 - 5, 21.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      const sunGlow = ctx.createRadialGradient(celX, celY, 10, celX, celY, 88);
      sunGlow.addColorStop(0, 'rgba(255, 240, 180, 0.6)');
      sunGlow.addColorStop(1, 'rgba(255, 210, 130, 0)');
      ctx.fillStyle = sunGlow;
      ctx.beginPath();
      ctx.arc(celX, celY, 88, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = theme.sun;
      ctx.beginPath();
      ctx.arc(celX, celY, 30, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft clouds tinted by time of day
    for (const c of clouds) {
      drawCloud(c.x, c.y, c.scale, c.alpha * (1 - theme.stars * 0.42), theme.cloudTint);
    }

    // Distant rolling hills
    ctx.fillStyle = theme.hillFar;
    ctx.beginPath();
    ctx.moveTo(0, PLAY_H);
    const farStep = 240;
    for (let x = -farStep; x <= worldW + farStep; x += 24) {
      const wx = x + bgScroll * 0.55;
      const h = 88 + Math.sin(wx * 0.013) * 26 + Math.cos(wx * 0.025) * 12;
      ctx.lineTo(x, PLAY_H - h);
    }
    ctx.lineTo(worldW, PLAY_H);
    ctx.closePath();
    ctx.fill();

    // Closer hills
    ctx.fillStyle = theme.hillNear;
    ctx.beginPath();
    ctx.moveTo(0, PLAY_H);
    for (let x = -farStep; x <= worldW + farStep; x += 20) {
      const wx = x + bgScroll * 1.15;
      const h = 50 + Math.sin(wx * 0.021 + 1.4) * 18 + Math.cos(wx * 0.04) * 9;
      ctx.lineTo(x, PLAY_H - h);
    }
    ctx.lineTo(worldW, PLAY_H);
    ctx.closePath();
    ctx.fill();
  }

  function drawCloud(x, y, scale, alpha, rgb) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.arc(22, -7, 26, 0, Math.PI * 2);
    ctx.arc(48, 0, 20, 0, Math.PI * 2);
    ctx.arc(24, 9, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawPipeColumn(x, y, width, height, capAtBottom) {
    if (height <= 0) return;

    const grad = ctx.createLinearGradient(x, 0, x + width, 0);
    grad.addColorStop(0, '#16606b');
    grad.addColorStop(0.24, '#2aa3a6');
    grad.addColorStop(0.42, '#5ad0cb');
    grad.addColorStop(0.76, '#1e8289');
    grad.addColorStop(1, '#104952');

    ctx.fillStyle = grad;
    ctx.fillRect(x, y, width, height);

    ctx.strokeStyle = '#0d3d45';
    ctx.lineWidth = 2.2;
    ctx.strokeRect(x, y, width, height);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.fillRect(x + 11, y + 2, 7, Math.max(0, height - 4));

    const capH = 26;
    const capOverhang = 6;
    const capX = x - capOverhang;
    const capW = width + capOverhang * 2;
    const capY = capAtBottom ? y + height - capH : y;

    const capGrad = ctx.createLinearGradient(capX, 0, capX + capW, 0);
    capGrad.addColorStop(0, '#18636d');
    capGrad.addColorStop(0.22, '#2eb0b1');
    capGrad.addColorStop(0.42, '#7ce0d9');
    capGrad.addColorStop(0.78, '#1b7a82');
    capGrad.addColorStop(1, '#0e424b');

    roundRect(ctx, capX, capY, capW, capH, 7);
    ctx.fillStyle = capGrad;
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = '#0d3d45';
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 224, 130, 0.72)';
    ctx.fillRect(capX + 5, capAtBottom ? capY + 4 : capY + capH - 7, capW - 10, 3);
  }

  function roundRect(context, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    context.beginPath();
    context.moveTo(x + rr, y);
    context.lineTo(x + w - rr, y);
    context.quadraticCurveTo(x + w, y, x + w, y + rr);
    context.lineTo(x + w, y + h - rr);
    context.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    context.lineTo(x + rr, y + h);
    context.quadraticCurveTo(x, y + h, x, y + h - rr);
    context.lineTo(x, y + rr);
    context.quadraticCurveTo(x, y, x + rr, y);
    context.closePath();
  }

  function drawStarToken(star) {
    const pulse = 1 + Math.sin(star.phase) * 0.1;
    const bob = Math.sin(star.phase * 0.85) * 4;
    ctx.save();
    ctx.translate(star.x, star.y + bob);
    ctx.scale(pulse, pulse);

    const halo = ctx.createRadialGradient(0, 0, 2, 0, 0, 24);
    halo.addColorStop(0, 'rgba(255, 232, 120, 0.65)');
    halo.addColorStop(1, 'rgba(255, 232, 120, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(Math.sin(star.phase * 0.5) * 0.18);
    drawStarPath(0, 0, 5, star.radius, star.radius * 0.48);
    const sGrad = ctx.createLinearGradient(0, -star.radius, 0, star.radius);
    sGrad.addColorStop(0, '#fff4a3');
    sGrad.addColorStop(0.55, '#f6c445');
    sGrad.addColorStop(1, '#d98a0f');
    ctx.fillStyle = sGrad;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#995c06';
    ctx.stroke();

    ctx.restore();
  }

  function drawShieldToken(sh) {
    const pulse = 1 + Math.sin(sh.phase) * 0.1;
    const bob = Math.sin(sh.phase * 0.8) * 5;
    ctx.save();
    ctx.translate(sh.x, sh.y + bob);
    ctx.scale(pulse, pulse);

    // Outer luminous cyan energy aura
    const halo = ctx.createRadialGradient(0, 0, 4, 0, 0, 30);
    halo.addColorStop(0, 'rgba(130, 248, 255, 0.78)');
    halo.addColorStop(0.55, 'rgba(38, 215, 234, 0.25)');
    halo.addColorStop(1, 'rgba(38, 215, 234, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, 30, 0, Math.PI * 2);
    ctx.fill();

    // Rotating dashed orbital ring
    ctx.save();
    ctx.rotate(sh.phase * 0.9);
    ctx.strokeStyle = 'rgba(195, 252, 255, 0.85)';
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 7]);
    ctx.beginPath();
    ctx.arc(0, 0, 21, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Inner glass orb
    const orbGrad = ctx.createRadialGradient(-4, -5, 2, 0, 0, 16);
    orbGrad.addColorStop(0, '#e3fdff');
    orbGrad.addColorStop(0.5, '#26d7ea');
    orbGrad.addColorStop(1, '#007c91');
    ctx.fillStyle = orbGrad;
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    // Shield emblem inside orb
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(7.5, -5.5);
    ctx.lineTo(7.5, 0.5);
    ctx.quadraticCurveTo(7.5, 6.5, 0, 10);
    ctx.quadraticCurveTo(-7.5, 6.5, -7.5, 0.5);
    ctx.lineTo(-7.5, -5.5);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#008fa6';
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(4.6, -3.8);
    ctx.lineTo(4.6, 0.2);
    ctx.quadraticCurveTo(4.6, 4.2, 0, 6.6);
    ctx.quadraticCurveTo(-4.6, 4.2, -4.6, 0.2);
    ctx.lineTo(-4.6, -3.8);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  function drawStarPath(cx, cy, spikes, outerR, innerR) {
    let rot = -Math.PI / 2;
    const step = Math.PI / spikes;
    ctx.beginPath();
    ctx.moveTo(cx, cy - outerR);
    for (let i = 0; i < spikes; i++) {
      ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
      rot += step;
      ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
      rot += step;
    }
    ctx.closePath();
  }

  function drawGround() {
    const earthGrad = ctx.createLinearGradient(0, PLAY_H, 0, WORLD_H);
    earthGrad.addColorStop(0, '#d8aa6a');
    earthGrad.addColorStop(0.28, '#bf8549');
    earthGrad.addColorStop(1, '#7d4d27');
    ctx.fillStyle = earthGrad;
    ctx.fillRect(0, PLAY_H, worldW, GROUND_H);

    ctx.fillStyle = '#9e6733';
    for (let x = -48; x < worldW + 48; x += 48) {
      const gx = x - groundScroll;
      ctx.beginPath();
      ctx.moveTo(gx, PLAY_H + 18);
      ctx.lineTo(gx + 22, PLAY_H + 18);
      ctx.lineTo(gx + 8, PLAY_H + 40);
      ctx.lineTo(gx - 14, PLAY_H + 40);
      ctx.closePath();
      ctx.fill();
    }

    const grassGrad = ctx.createLinearGradient(0, PLAY_H - 2, 0, PLAY_H + 18);
    grassGrad.addColorStop(0, '#78cf5d');
    grassGrad.addColorStop(0.65, '#43a047');
    grassGrad.addColorStop(1, '#2d7533');
    ctx.fillStyle = grassGrad;
    ctx.fillRect(0, PLAY_H - 2, worldW, 20);

    ctx.fillStyle = '#a7eb82';
    ctx.fillRect(0, PLAY_H - 2, worldW, 3);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.fillRect(0, PLAY_H + 18, worldW, 3);

    ctx.fillStyle = 'rgba(72, 42, 18, 0.42)';
    for (let x = -48; x < worldW + 48; x += 48) {
      const px = x - groundScroll;
      ctx.beginPath();
      ctx.ellipse(px + 18, PLAY_H + 56, 7, 3.5, 0, 0, Math.PI * 2);
      ctx.ellipse(px + 38, PLAY_H + 74, 5, 2.8, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawBird() {
    ctx.save();
    ctx.translate(bird.x, bird.y);

    // Gentle flicker during post-shield invulnerability window
    if (bird.invulnTimer > 0 && Math.floor(elapsedTime * 16) % 2 === 0) {
      ctx.globalAlpha = 0.58;
    }

    ctx.save();
    ctx.rotate(bird.angle);
    ctx.scale(bird.scaleX, bird.scaleY);

    window.SkinManager.drawBird(ctx, window.SkinManager.getSelectedId(), {
      radius: BIRD_RADIUS,
      wingPhase: bird.wingPhase,
      alive: bird.alive,
      blinking: bird.blinking,
      time: elapsedTime
    });
    ctx.restore();

    // Active protective Shield aura bubble
    if (bird.hasShield) {
      const pulse = 1 + Math.sin(elapsedTime * 7) * 0.05;
      const bubbleR = 30 * pulse;

      const bubbleGrad = ctx.createRadialGradient(-8, -8, 4, 0, 0, bubbleR);
      bubbleGrad.addColorStop(0, 'rgba(220, 253, 255, 0.22)');
      bubbleGrad.addColorStop(0.75, 'rgba(38, 215, 234, 0.26)');
      bubbleGrad.addColorStop(1, 'rgba(157, 247, 255, 0.72)');
      ctx.fillStyle = bubbleGrad;
      ctx.beginPath();
      ctx.arc(0, 0, bubbleR, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(200, 252, 255, 0.92)';
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // Rotating highlight arcs
      ctx.save();
      ctx.rotate(elapsedTime * 3.2);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, bubbleR - 3, -0.7, 0.35);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, bubbleR - 3, Math.PI - 0.6, Math.PI + 0.3);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  function drawRings() {
    for (const r of rings) {
      const alpha = clamp(r.life / r.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 4 * alpha + 1.5;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawParticles() {
    for (const p of particles) {
      const alpha = clamp(p.life / p.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;

      if (p.shape === 'feather') {
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 1.4, p.size * 0.58, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.shape === 'spark') {
        drawStarPath(0, 0, 4, p.size * 1.3, p.size * 0.45);
        ctx.fill();
      } else if (p.shape === 'shard') {
        ctx.beginPath();
        ctx.moveTo(0, -p.size * 1.2);
        ctx.lineTo(p.size * 0.8, 0);
        ctx.lineTo(0, p.size * 1.2);
        ctx.lineTo(-p.size * 0.8, 0);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawFloaters() {
    for (const f of floaters) {
      const alpha = clamp(f.life / f.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `900 ${f.size}px Cairo, Tajawal, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4.5;
      ctx.strokeStyle = 'rgba(18, 42, 60, 0.72)';
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
      ctx.restore();
    }
  }

  function render() {
    const scaleX = canvas.width / worldW;
    const scaleY = canvas.height / WORLD_H;

    ctx.save();
    ctx.scale(scaleX, scaleY);

    if (shakeTime > 0) {
      const power = shakeMagnitude * (shakeTime / 0.28);
      ctx.translate(
        (Math.random() - 0.5) * 2 * power,
        (Math.random() - 0.5) * 2 * power
      );
    }

    const theme = getInterpolatedTheme();
    drawSkyAndBackdrop(theme);

    for (const p of pipes) {
      drawPipeColumn(p.x, -4, PIPE_WIDTH, p.gapTop + 4, true);
      const bottomY = p.gapTop + p.gapHeight;
      drawPipeColumn(p.x, bottomY, PIPE_WIDTH, PLAY_H - bottomY + 4, false);
    }

    for (const s of stars) {
      if (!s.collected) drawStarToken(s);
    }

    for (const sh of shields) {
      if (!sh.collected) drawShieldToken(sh);
    }

    drawRings();
    drawParticles();
    drawGround();
    drawBird();
    drawFloaters();

    if (hitFlash > 0) {
      ctx.fillStyle = `rgba(255, 250, 236, ${(hitFlash / 0.22) * 0.58})`;
      ctx.fillRect(0, 0, worldW, WORLD_H);
    }

    if (shieldFlash > 0) {
      ctx.fillStyle = `rgba(110, 246, 255, ${(shieldFlash / 0.25) * 0.34})`;
      ctx.fillRect(0, 0, worldW, WORLD_H);
    }

    ctx.restore();
  }

  function loop(now) {
    if (!lastFrame) lastFrame = now;
    const rawDt = (now - lastFrame) / 1000;
    lastFrame = now;
    const dt = clamp(rawDt, 0, 0.04);

    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  // ---------- Input & Events ----------
  function handleStagePointerDown(e) {
    if (e.target !== canvas) return;
    e.preventDefault();
    window.SoundEngine.unlock();

    if (gameState === STATE.READY) {
      beginActivePlay();
    } else if (gameState === STATE.PLAYING && bird.alive) {
      flap();
    }
  }

  function handleKeyDown(e) {
    if (e.code === 'Space' || e.code === 'ArrowUp') {
      if (gameState === STATE.SKINS || gameState === STATE.PRIVACY) return;
      e.preventDefault();
      window.SoundEngine.unlock();
      if (gameState === STATE.START) {
        startReady();
      } else if (gameState === STATE.READY) {
        beginActivePlay();
      } else if (gameState === STATE.PLAYING && bird.alive) {
        flap();
      } else if (gameState === STATE.GAMEOVER) {
        startReady();
      }
    } else if (e.code === 'KeyP' || e.code === 'Escape') {
      if (gameState === STATE.SKINS) {
        closeSkinsShop();
      } else if (gameState === STATE.PRIVACY) {
        closePrivacy();
      } else if (gameState === STATE.PLAYING || gameState === STATE.PAUSED) {
        togglePause();
      }
    }
  }

  canvas.addEventListener('pointerdown', handleStagePointerDown, { passive: false });
  window.addEventListener('keydown', handleKeyDown, { passive: false });
  window.addEventListener('resize', resize);

  playBtn.addEventListener('click', startReady);
  skinsBtn.addEventListener('click', openSkinsShop);
  closeSkinsBtn.addEventListener('click', closeSkinsShop);
  privacyBtn.addEventListener('click', openPrivacy);
  closePrivacyBtn.addEventListener('click', closePrivacy);
  privacyOkBtn.addEventListener('click', closePrivacy);

  restartBtn.addEventListener('click', startReady);
  homeBtn.addEventListener('click', goHome);
  pauseBtn.addEventListener('click', togglePause);
  resumeBtn.addEventListener('click', togglePause);
  homeFromPauseBtn.addEventListener('click', goHome);

  muteBtn.addEventListener('click', () => {
    window.SoundEngine.toggleMute();
    updateMuteUI();
    if (!window.SoundEngine.isMuted()) {
      window.SoundEngine.playClick();
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && gameState === STATE.PLAYING && bird.alive) {
      gameState = STATE.PAUSED;
      setOverlays();
    }
  });

  if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App) {
    window.Capacitor.Plugins.App.addListener('appStateChange', ({ isActive }) => {
      if (!isActive && gameState === STATE.PLAYING && bird.alive) {
        gameState = STATE.PAUSED;
        setOverlays();
      }
    });
  }

  // Boot
  window.SkinManager.checkScoreUnlocks(bestScore);
  resize();
  seedBackdrop();
  updateBestScoreUI();
  updateMuteUI();
  updateLevelHUD();
  setOverlays();

  if (window.AdManager && typeof window.AdManager.init === 'function') {
    window.AdManager.init();
  }

  requestAnimationFrame(loop);
})();
