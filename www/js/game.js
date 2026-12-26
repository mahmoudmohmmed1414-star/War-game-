/**
 * Rifraf (Sky Hop) — 2D HTML5 Canvas portrait arcade game.
 * Responsive virtual coordinate engine with delta-time physics,
 * dynamic day/sunset/night sky, collectible stars, particles, and medals.
 */
(function () {
  'use strict';

  const STORAGE_BEST_KEY = 'rifraf_best_score_v1';

  // Virtual coordinate height keeps gameplay consistent on all portrait screens
  const WORLD_H = 720;
  const GROUND_H = 98;
  const PLAY_H = WORLD_H - GROUND_H;

  // Physics constants (units per second)
  const GRAVITY = 1580;
  const FLAP_VELOCITY = -470;
  const MAX_FALL_SPEED = 760;
  const BIRD_RADIUS = 17;
  const HITBOX_RADIUS = 13; // Slightly forgiving hitbox for fair mobile play

  // Obstacle pacing
  const PIPE_WIDTH = 74;
  const BASE_SPEED = 192;
  const MAX_SPEED = 295;
  const BASE_GAP = 186;
  const MIN_GAP = 138;
  const BASE_SPACING = 248;
  const MIN_SPACING = 212;

  const STATE = {
    START: 'start',
    READY: 'ready',
    PLAYING: 'playing',
    PAUSED: 'paused',
    GAMEOVER: 'gameover'
  };

  // Sky palettes smoothly interpolated by score
  const SKY_THEMES = [
    {
      top: [32, 134, 198],
      mid: [104, 194, 232],
      horizon: [248, 224, 178],
      hillFar: [95, 162, 184],
      hillNear: [62, 136, 138],
      sun: [255, 245, 200],
      stars: 0,
      moon: 0
    },
    {
      top: [54, 108, 168],
      mid: [216, 146, 106],
      horizon: [252, 208, 134],
      hillFar: [122, 102, 120],
      hillNear: [84, 74, 88],
      sun: [255, 220, 142],
      stars: 0.15,
      moon: 0
    },
    {
      top: [26, 48, 92],
      mid: [112, 82, 122],
      horizon: [232, 126, 88],
      hillFar: [64, 56, 88],
      hillNear: [40, 42, 68],
      sun: [255, 172, 118],
      stars: 0.55,
      moon: 0.35
    },
    {
      top: [13, 27, 56],
      mid: [26, 62, 98],
      horizon: [62, 122, 142],
      hillFar: [24, 52, 74],
      hillNear: [18, 40, 56],
      sun: [255, 200, 120],
      stars: 1,
      moon: 1
    }
  ];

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

  function getThemeAtScore(score) {
    // Cycles smoothly across morning -> golden hour -> dusk -> night -> morning
    const pos = ((score % 80) / 80) * SKY_THEMES.length;
    const i0 = Math.floor(pos) % SKY_THEMES.length;
    const i1 = (i0 + 1) % SKY_THEMES.length;
    const t = pos - Math.floor(pos);
    // Ease for gentle transitions
    const s = t * t * (3 - 2 * t);
    const a = SKY_THEMES[i0];
    const b = SKY_THEMES[i1];
    return {
      top: lerpRgb(a.top, b.top, s),
      mid: lerpRgb(a.mid, b.mid, s),
      horizon: lerpRgb(a.horizon, b.horizon, s),
      hillFar: lerpRgb(a.hillFar, b.hillFar, s),
      hillNear: lerpRgb(a.hillNear, b.hillNear, s),
      sun: lerpRgb(a.sun, b.sun, s),
      stars: lerp(a.stars, b.stars, s),
      moon: lerp(a.moon, b.moon, s)
    };
  }

  // DOM references
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const stageWrap = document.getElementById('stageWrap');

  const startScreen = document.getElementById('startScreen');
  const pauseScreen = document.getElementById('pauseScreen');
  const gameOverScreen = document.getElementById('gameOverScreen');
  const readyPrompt = document.getElementById('readyPrompt');
  const scoreDisplay = document.getElementById('scoreDisplay');
  const currentScoreEl = document.getElementById('currentScore');
  const hudBestScoreEl = document.getElementById('hudBestScore');
  const startBestScoreEl = document.getElementById('startBestScore');
  const finalScoreEl = document.getElementById('finalScore');
  const finalBestScoreEl = document.getElementById('finalBestScore');
  const newRecordBadge = document.getElementById('newRecordBadge');
  const medalCircle = document.getElementById('medalCircle');
  const medalLabel = document.getElementById('medalLabel');

  const playBtn = document.getElementById('playBtn');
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
  let dpr = 1;
  let gameState = STATE.START;
  let lastFrame = 0;
  let elapsedTime = 0;

  let score = 0;
  let bestScore = loadBestScore();
  let isNewRecord = false;
  let groundScroll = 0;
  let bgScroll = 0;
  let shakeTime = 0;
  let shakeMagnitude = 0;
  let hitFlash = 0;
  let gameOverTimer = null;
  let scoreBumpTimer = null;
  let counterFrame = null;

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
    alive: true
  };

  let pipes = [];
  let stars = [];
  let particles = [];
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
    hudBestScoreEl.textContent = bestScore;
    startBestScoreEl.textContent = bestScore;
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

  function resize() {
    const rect = stageWrap.getBoundingClientRect();
    const cssW = Math.max(240, rect.width || window.innerWidth);
    const cssH = Math.max(360, rect.height || window.innerHeight);

    dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);

    // Keep portrait proportions clean across narrow/wide displays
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
        alpha: 0.55 + Math.random() * 0.35
      });
    }

    twinkleStars = [];
    for (let i = 0; i < 38; i++) {
      twinkleStars.push({
        x: Math.random(),
        y: Math.random() * 0.55,
        r: 0.9 + Math.random() * 1.9,
        phase: Math.random() * Math.PI * 2,
        speed: 1.5 + Math.random() * 2.5
      });
    }
  }

  function resetWorld() {
    pipes = [];
    stars = [];
    particles = [];
    floaters = [];
    score = 0;
    isNewRecord = false;
    shakeTime = 0;
    shakeMagnitude = 0;
    hitFlash = 0;
    currentScoreEl.textContent = '0';

    bird.x = Math.round(worldW * 0.27);
    bird.y = PLAY_H * 0.44;
    bird.vy = 0;
    bird.angle = 0;
    bird.wingPhase = 0;
    bird.scaleX = 1;
    bird.scaleY = 1;
    bird.alive = true;
  }

  function getDifficulty() {
    const t = clamp(score / 65, 0, 1);
    return {
      speed: lerp(BASE_SPEED, MAX_SPEED, t),
      gap: lerp(BASE_GAP, MIN_GAP, t),
      spacing: lerp(BASE_SPACING, MIN_SPACING, t)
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
      scored: false,
      hueShift: Math.random() * 6 - 3
    });

    // Place a bonus golden star inside ~55% of gaps
    if (Math.random() < 0.55) {
      stars.push({
        x: xPos + PIPE_WIDTH / 2,
        y: gapTop + diff.gap / 2 + (Math.random() - 0.5) * Math.min(34, diff.gap * 0.24),
        radius: 13,
        phase: Math.random() * Math.PI * 2,
        collected: false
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
    }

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
    const colors = ['#ffcf54', '#ffe9a8', '#2bb3b1', '#fff8e6'];
    for (let i = 0; i < 6; i++) {
      particles.push({
        x: bird.x - 10 + (Math.random() - 0.5) * 14,
        y: bird.y + 8 + (Math.random() - 0.5) * 8,
        vx: -40 - Math.random() * 90,
        vy: 30 + Math.random() * 110,
        size: 3.5 + Math.random() * 3.5,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 8,
        color: colors[i % colors.length],
        life: 0.42 + Math.random() * 0.26,
        maxLife: 0.68,
        shape: 'feather'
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
    bird.vy = FLAP_VELOCITY;
    bird.scaleX = 0.86;
    bird.scaleY = 1.18;
    bird.wingPhase = 0;
    spawnFeatherParticles();
    window.SoundEngine.playFlap();
  }

  function setOverlays() {
    startScreen.hidden = gameState !== STATE.START;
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

  function triggerCrash() {
    if (!bird.alive) return;
    bird.alive = false;
    shakeTime = 0.28;
    shakeMagnitude = 9;
    hitFlash = 0.22;
    spawnCrashBurst();
    window.SoundEngine.playHit();

    // Let player enjoy the fall & burst briefly before showing game over + interstitial ad
    clearTimeout(gameOverTimer);
    gameOverTimer = setTimeout(() => {
      gameState = STATE.GAMEOVER;
      newRecordBadge.hidden = !isNewRecord;
      finalBestScoreEl.textContent = String(bestScore);
      applyMedal(score);
      setOverlays();
      animateFinalScore(score);

      if (isNewRecord && score > 0) {
        window.SoundEngine.playRecord();
      }

      // Show AdMob Interstitial on loss (non-blocking if web/offline)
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

    // Gentle clouds always drift (except pause)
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

    // Shake & hit flash decay
    if (shakeTime > 0) shakeTime = Math.max(0, shakeTime - dt);
    if (hitFlash > 0) hitFlash = Math.max(0, hitFlash - dt);

    // Recover squash & stretch smoothly
    bird.scaleX = lerp(bird.scaleX, 1, Math.min(1, dt * 11));
    bird.scaleY = lerp(bird.scaleY, 1, Math.min(1, dt * 11));

    // Periodic blink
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

    if (gameState === STATE.START || gameState === STATE.READY) {
      const scrollSpeed = BASE_SPEED * 0.48;
      groundScroll = (groundScroll + scrollSpeed * dt) % 48;
      bgScroll = (bgScroll + scrollSpeed * 0.25 * dt) % 240;
      bird.y = PLAY_H * (gameState === STATE.START ? 0.46 : 0.44) + Math.sin(elapsedTime * 3.4) * 11;
      bird.angle = Math.cos(elapsedTime * 3.4) * 0.09;
      bird.wingPhase += dt * 11;
      updateParticlesAndFloaters(dt);
      return;
    }

    if (gameState === STATE.PLAYING) {
      const diff = getDifficulty();

      if (bird.alive) {
        groundScroll = (groundScroll + diff.speed * dt) % 48;
        bgScroll = (bgScroll + diff.speed * 0.24 * dt) % 240;

        // Bird physics
        bird.vy = Math.min(MAX_FALL_SPEED, bird.vy + GRAVITY * dt);
        bird.y += bird.vy * dt;

        // Ceiling guard
        if (bird.y - HITBOX_RADIUS < 0) {
          bird.y = HITBOX_RADIUS;
          bird.vy = Math.max(0, bird.vy);
        }

        // Smooth pitch angle based on velocity
        const targetAngle = clamp(bird.vy / 540, -0.48, 1.12);
        bird.angle = lerp(bird.angle, targetAngle, Math.min(1, dt * 12));
        bird.wingPhase += dt * (bird.vy < 0 ? 18 : 8.5);

        // Spawn new pipes
        const lastPipe = pipes[pipes.length - 1];
        if (!lastPipe || worldW + 40 - lastPipe.x >= diff.spacing) {
          spawnPipePair(worldW + 42);
        }

        // Move & check pipes
        for (const p of pipes) {
          p.x -= diff.speed * dt;

          // Score when passing pipe center
          if (!p.scored && p.x + PIPE_WIDTH * 0.5 < bird.x) {
            p.scored = true;
            bumpScore(1, bird.x + 12, bird.y - 34, false);
            window.SoundEngine.playScore();
          }

          // Top pipe collision
          if (
            circleRectHit(bird.x, bird.y, HITBOX_RADIUS, p.x + 3, -40, PIPE_WIDTH - 6, p.gapTop + 40) ||
            circleRectHit(
              bird.x,
              bird.y,
              HITBOX_RADIUS,
              p.x + 3,
              p.gapTop + p.gapHeight,
              PIPE_WIDTH - 6,
              PLAY_H - (p.gapTop + p.gapHeight)
            )
          ) {
            triggerCrash();
          }
        }

        // Remove offscreen pipes
        pipes = pipes.filter((p) => p.x + PIPE_WIDTH > -40);

        // Move & collect stars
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

        // Ground collision
        if (bird.y + HITBOX_RADIUS >= PLAY_H) {
          bird.y = PLAY_H - HITBOX_RADIUS;
          triggerCrash();
        }
      } else {
        // Tumbling fall right after crash before modal opens
        bird.vy = Math.min(MAX_FALL_SPEED, bird.vy + GRAVITY * 1.15 * dt);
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

    // Twinkling stars in dusk/night
    if (theme.stars > 0.02) {
      for (const st of twinkleStars) {
        const alpha = theme.stars * (0.45 + 0.55 * Math.sin(elapsedTime * st.speed + st.phase));
        ctx.fillStyle = `rgba(255, 252, 232, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(st.x * worldW, st.y * PLAY_H, st.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Sun or Moon
    const celX = worldW * 0.76;
    const celY = PLAY_H * 0.24;
    if (theme.moon > 0.45) {
      ctx.save();
      ctx.globalAlpha = clamp((theme.moon - 0.45) / 0.55, 0, 1);
      const glow = ctx.createRadialGradient(celX, celY, 8, celX, celY, 64);
      glow.addColorStop(0, 'rgba(220, 240, 255, 0.35)');
      glow.addColorStop(1, 'rgba(220, 240, 255, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(celX, celY, 64, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fdf7dc';
      ctx.beginPath();
      ctx.arc(celX, celY, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = theme.top;
      ctx.beginPath();
      ctx.arc(celX - 9, celY - 5, 21, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      const sunGlow = ctx.createRadialGradient(celX, celY, 10, celX, celY, 82);
      sunGlow.addColorStop(0, 'rgba(255, 242, 195, 0.55)');
      sunGlow.addColorStop(1, 'rgba(255, 242, 195, 0)');
      ctx.fillStyle = sunGlow;
      ctx.beginPath();
      ctx.arc(celX, celY, 82, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = theme.sun;
      ctx.beginPath();
      ctx.arc(celX, celY, 28, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft clouds
    for (const c of clouds) {
      drawCloud(c.x, c.y, c.scale, c.alpha * (1 - theme.stars * 0.45));
    }

    // Distant rolling hills (parallax layer 1)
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

    // Closer hills (parallax layer 2)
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

  function drawCloud(x, y, scale, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = `rgba(255, 252, 245, ${alpha.toFixed(3)})`;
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

    // Subtle crisp outline
    ctx.strokeStyle = '#0d3d45';
    ctx.lineWidth = 2.2;
    ctx.strokeRect(x, y, width, height);

    // Inner specular stripe
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.fillRect(x + 11, y + 2, 7, Math.max(0, height - 4));

    // Carved decorative cap lip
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

    // Warm gold trim line on cap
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

    // Soft halo glow
    const halo = ctx.createRadialGradient(0, 0, 2, 0, 0, 24);
    halo.addColorStop(0, 'rgba(255, 232, 120, 0.65)');
    halo.addColorStop(1, 'rgba(255, 232, 120, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.fill();

    // 5-point crisp star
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
    // Rich warm sandstone earth base
    const earthGrad = ctx.createLinearGradient(0, PLAY_H, 0, WORLD_H);
    earthGrad.addColorStop(0, '#d8aa6a');
    earthGrad.addColorStop(0.28, '#bf8549');
    earthGrad.addColorStop(1, '#7d4d27');
    ctx.fillStyle = earthGrad;
    ctx.fillRect(0, PLAY_H, worldW, GROUND_H);

    // Repeating geometric ground chevron strip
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

    // Lush emerald top grass ridge
    const grassGrad = ctx.createLinearGradient(0, PLAY_H - 2, 0, PLAY_H + 18);
    grassGrad.addColorStop(0, '#78cf5d');
    grassGrad.addColorStop(0.65, '#43a047');
    grassGrad.addColorStop(1, '#2d7533');
    ctx.fillStyle = grassGrad;
    ctx.fillRect(0, PLAY_H - 2, worldW, 20);

    // Crisp rim highlight & shadow
    ctx.fillStyle = '#a7eb82';
    ctx.fillRect(0, PLAY_H - 2, worldW, 3);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.fillRect(0, PLAY_H + 18, worldW, 3);

    // Moving pebbles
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
    ctx.rotate(bird.angle);
    ctx.scale(bird.scaleX, bird.scaleY);

    // Soft drop shadow silhouette for readability
    ctx.save();
    ctx.translate(-2, 4);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
    ctx.beginPath();
    ctx.ellipse(0, 0, BIRD_RADIUS + 4, BIRD_RADIUS - 1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Tail feathers
    ctx.fillStyle = '#136b73';
    ctx.beginPath();
    ctx.moveTo(-18, 0);
    ctx.lineTo(-32, -9);
    ctx.lineTo(-27, 2);
    ctx.lineTo(-32, 10);
    ctx.lineTo(-16, 7);
    ctx.closePath();
    ctx.fill();

    // Body
    const bodyGrad = ctx.createLinearGradient(0, -18, 0, 18);
    bodyGrad.addColorStop(0, '#ffdc6b');
    bodyGrad.addColorStop(0.55, '#f5a623');
    bodyGrad.addColorStop(1, '#dc6c18');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, BIRD_RADIUS + 4, BIRD_RADIUS - 1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = '#6f3306';
    ctx.stroke();

    // Warm cream belly
    ctx.fillStyle = '#fff5db';
    ctx.beginPath();
    ctx.ellipse(3, 8, 12, 7.5, -0.1, 0, Math.PI * 2);
    ctx.fill();

    // Animated flapping wing
    const wingAngle = Math.sin(bird.wingPhase) * 0.62 - 0.1;
    ctx.save();
    ctx.translate(-4, 1);
    ctx.rotate(wingAngle);
    const wingGrad = ctx.createLinearGradient(-14, -8, 6, 10);
    wingGrad.addColorStop(0, '#44d0c7');
    wingGrad.addColorStop(1, '#0f6a73');
    ctx.fillStyle = wingGrad;
    ctx.beginPath();
    ctx.ellipse(-6, 3, 13, 8, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#0b454c';
    ctx.stroke();
    ctx.restore();

    // Cute tiny head crest
    ctx.fillStyle = '#f06224';
    ctx.beginPath();
    ctx.moveTo(-2, -15);
    ctx.quadraticCurveTo(-8, -26, 2, -22);
    ctx.quadraticCurveTo(6, -18, 4, -15);
    ctx.closePath();
    ctx.fill();

    // Beak
    ctx.fillStyle = '#f05a28';
    ctx.beginPath();
    ctx.moveTo(16, -4);
    ctx.lineTo(30, 1.5);
    ctx.lineTo(16, 7);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = '#7d2206';
    ctx.stroke();
    ctx.fillStyle = '#c93c10';
    ctx.beginPath();
    ctx.moveTo(16, 1.5);
    ctx.lineTo(28, 1.5);
    ctx.lineTo(16, 7);
    ctx.closePath();
    ctx.fill();

    // Eye
    if (!bird.alive) {
      // Surprised X eye on crash
      ctx.strokeStyle = '#1b2a38';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(7, -8.5);
      ctx.lineTo(13, -2.5);
      ctx.moveTo(13, -8.5);
      ctx.lineTo(7, -2.5);
      ctx.stroke();
    } else if (bird.blinking) {
      ctx.strokeStyle = '#1b2a38';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(6, -5);
      ctx.lineTo(14, -5);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(10, -5.5, 6.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = '#5c2d08';
      ctx.stroke();

      ctx.fillStyle = '#162534';
      ctx.beginPath();
      ctx.arc(12, -5.5, 3.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(13, -7, 1.25, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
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

    // Apply micro screen shake on impact
    if (shakeTime > 0) {
      const power = shakeMagnitude * (shakeTime / 0.28);
      ctx.translate(
        (Math.random() - 0.5) * 2 * power,
        (Math.random() - 0.5) * 2 * power
      );
    }

    const theme = getThemeAtScore(score);
    drawSkyAndBackdrop(theme);

    // Pipes
    for (const p of pipes) {
      drawPipeColumn(p.x, -4, PIPE_WIDTH, p.gapTop + 4, true);
      const bottomY = p.gapTop + p.gapHeight;
      drawPipeColumn(p.x, bottomY, PIPE_WIDTH, PLAY_H - bottomY + 4, false);
    }

    // Collectible bonus stars
    for (const s of stars) {
      if (!s.collected) drawStarToken(s);
    }

    drawParticles();
    drawGround();
    drawBird();
    drawFloaters();

    // Subtle white impact flash
    if (hitFlash > 0) {
      ctx.fillStyle = `rgba(255, 250, 236, ${(hitFlash / 0.22) * 0.58})`;
      ctx.fillRect(0, 0, worldW, WORLD_H);
    }

    ctx.restore();
  }

  function loop(now) {
    if (!lastFrame) lastFrame = now;
    const rawDt = (now - lastFrame) / 1000;
    lastFrame = now;
    const dt = clamp(rawDt, 0, 0.04); // Prevent teleporting after tab/app switch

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
      if (gameState === STATE.PLAYING || gameState === STATE.PAUSED) {
        togglePause();
      }
    }
  }

  canvas.addEventListener('pointerdown', handleStagePointerDown, { passive: false });
  window.addEventListener('keydown', handleKeyDown, { passive: false });
  window.addEventListener('resize', resize);

  playBtn.addEventListener('click', startReady);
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

  // Auto-pause when tab loses focus or Android app goes to background
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && gameState === STATE.PLAYING && bird.alive) {
      gameState = STATE.PAUSED;
      setOverlays();
    }
  });

  // Wire Capacitor App plugin lifecycle if running inside Android shell
  if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App) {
    const AppPlugin = window.Capacitor.Plugins.App;
    AppPlugin.addListener('appStateChange', ({ isActive }) => {
      if (!isActive && gameState === STATE.PLAYING && bird.alive) {
        gameState = STATE.PAUSED;
        setOverlays();
      }
    });
  }

  // Boot
  resize();
  seedBackdrop();
  updateBestScoreUI();
  updateMuteUI();
  setOverlays();

  if (window.AdManager && typeof window.AdManager.init === 'function') {
    window.AdManager.init();
  }

  requestAnimationFrame(loop);
})();
