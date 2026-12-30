/**
 * Bird Skins catalog, unlock persistence, and shared Canvas 2D sprite renderer
 * (used both inside the live game loop and inside animated Skins Shop previews).
 */
(function (global) {
  'use strict';

  const STORAGE_UNLOCKED_KEY = 'rifraf_unlocked_skins_v1';
  const STORAGE_SELECTED_KEY = 'rifraf_selected_skin_v1';

  const SKINS = [
    {
      id: 'classic',
      name: 'رفراف الكلاسيكي',
      desc: 'المظهر الأصلي الدافئ',
      unlockScore: 0,
      defaultUnlocked: true,
      badge: 'مجاني',
      accent: '#f06224',
      particleColors: ['#ffcf54', '#ffe9a8', '#2bb3b1', '#fff8e6']
    },
    {
      id: 'golden',
      name: 'الطائر الذهبي',
      desc: 'ريش ملكي متوهّج بتاج صغير',
      unlockScore: 10,
      defaultUnlocked: false,
      badge: 'ذهبي',
      accent: '#d9900b',
      particleColors: ['#fff4a3', '#ffd54a', '#ffb300', '#fffce8']
    },
    {
      id: 'swift_blue',
      name: 'الأزرق السريع',
      desc: 'جناح سماوي سريع وشرر رياح',
      unlockScore: 25,
      defaultUnlocked: false,
      badge: 'سريع',
      accent: '#0288d1',
      particleColors: ['#81e6ff', '#29b6f6', '#e0f7ff', '#0288d1']
    },
    {
      id: 'ninja',
      name: 'طائر النينجا',
      desc: 'عصابة حمراء وريش ظل أنيق',
      unlockScore: 45,
      defaultUnlocked: false,
      badge: 'نينجا',
      accent: '#c62828',
      particleColors: ['#ff5252', '#37474f', '#cfd8dc', '#1c262b']
    }
  ];

  function loadUnlocked() {
    const base = new Set(['classic']);
    try {
      const raw = localStorage.getItem(STORAGE_UNLOCKED_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) {
          arr.forEach((id) => {
            if (SKINS.some((s) => s.id === id)) base.add(id);
          });
        }
      }
    } catch (_) {}
    return base;
  }

  function saveUnlocked(set) {
    try {
      localStorage.setItem(STORAGE_UNLOCKED_KEY, JSON.stringify(Array.from(set)));
    } catch (_) {}
  }

  function loadSelected(unlockedSet) {
    try {
      const id = localStorage.getItem(STORAGE_SELECTED_KEY);
      if (id && unlockedSet.has(id)) return id;
    } catch (_) {}
    return 'classic';
  }

  function saveSelected(id) {
    try {
      localStorage.setItem(STORAGE_SELECTED_KEY, id);
    } catch (_) {}
  }

  const unlockedSet = loadUnlocked();
  let selectedId = loadSelected(unlockedSet);

  const SkinManager = {
    getAll() {
      return SKINS.slice();
    },

    getById(id) {
      return SKINS.find((s) => s.id === id) || SKINS[0];
    },

    getSelectedId() {
      return selectedId;
    },

    getSelected() {
      return this.getById(selectedId);
    },

    isUnlocked(id) {
      return unlockedSet.has(id);
    },

    select(id) {
      if (!unlockedSet.has(id)) return false;
      selectedId = id;
      saveSelected(id);
      return true;
    },

    unlock(id) {
      if (!SKINS.some((s) => s.id === id)) return false;
      if (unlockedSet.has(id)) return false;
      unlockedSet.add(id);
      saveUnlocked(unlockedSet);
      return true;
    },

    /**
     * Automatically unlocks any skins whose score threshold is met.
     * Returns array of newly unlocked skin objects.
     */
    checkScoreUnlocks(bestScore) {
      const newlyUnlocked = [];
      SKINS.forEach((skin) => {
        if (!unlockedSet.has(skin.id) && bestScore >= skin.unlockScore) {
          unlockedSet.add(skin.id);
          newlyUnlocked.push(skin);
        }
      });
      if (newlyUnlocked.length > 0) {
        saveUnlocked(unlockedSet);
      }
      return newlyUnlocked;
    },

    /**
     * Draws a stylized bird sprite centered at (0, 0) using current transform.
     */
    drawBird(ctx, skinId, opts) {
      const {
        radius = 17,
        wingPhase = 0,
        alive = true,
        blinking = false,
        time = 0
      } = opts || {};

      // Soft drop shadow
      ctx.save();
      ctx.translate(-2, 4);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
      ctx.beginPath();
      ctx.ellipse(0, 0, radius + 4, radius - 1, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Golden skin warm aura halo
      if (skinId === 'golden') {
        const gHalo = ctx.createRadialGradient(0, 0, 8, 0, 0, radius + 16);
        gHalo.addColorStop(0, 'rgba(255, 232, 110, 0.45)');
        gHalo.addColorStop(1, 'rgba(255, 232, 110, 0)');
        ctx.fillStyle = gHalo;
        ctx.beginPath();
        ctx.arc(0, 0, radius + 16, 0, Math.PI * 2);
        ctx.fill();
      }

      // Ninja flowing crimson headband ribbons behind the head
      if (skinId === 'ninja') {
        const wave1 = Math.sin(time * 9.5) * 4;
        const wave2 = Math.cos(time * 8.2) * 3.5;
        ctx.save();
        ctx.fillStyle = '#d32f2f';
        ctx.beginPath();
        ctx.moveTo(-14, -7);
        ctx.quadraticCurveTo(-28, -11 + wave1, -39, -6 + wave2);
        ctx.lineTo(-36, -1 + wave2);
        ctx.quadraticCurveTo(-26, -5 + wave1, -13, -3);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#b71c1c';
        ctx.beginPath();
        ctx.moveTo(-13, -5);
        ctx.quadraticCurveTo(-25, 0 + wave2, -34, 6 + wave1);
        ctx.lineTo(-30, 9 + wave1);
        ctx.quadraticCurveTo(-22, 4 + wave2, -11, -1);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Palette per skin
      let tailColor = '#136b73';
      let bodyStops = ['#ffdc6b', '#f5a623', '#dc6c18'];
      let bodyStroke = '#6f3306';
      let bellyColor = '#fff5db';
      let wingStops = ['#44d0c7', '#0f6a73'];
      let wingStroke = '#0b454c';
      let beakTop = '#f05a28';
      let beakBot = '#c93c10';
      let beakStroke = '#7d2206';

      if (skinId === 'golden') {
        tailColor = '#b87a06';
        bodyStops = ['#fff7a6', '#ffd23f', '#d98c07'];
        bodyStroke = '#7c4c00';
        bellyColor = '#fffce3';
        wingStops = ['#ffe98a', '#c98206'];
        wingStroke = '#7c4c00';
        beakTop = '#ff9800';
        beakBot = '#cc6300';
        beakStroke = '#703200';
      } else if (skinId === 'swift_blue') {
        tailColor = '#025d94';
        bodyStops = ['#7ce7ff', '#1e9ef0', '#0a5da8'];
        bodyStroke = '#063666';
        bellyColor = '#e9f9ff';
        wingStops = ['#b8f6ff', '#0284c7'];
        wingStroke = '#05446b';
        beakTop = '#ffb74d';
        beakBot = '#e67e22';
        beakStroke = '#7a3b06';
      } else if (skinId === 'ninja') {
        tailColor = '#1e272e';
        bodyStops = ['#566573', '#2c3a47', '#141c22'];
        bodyStroke = '#090e12';
        bellyColor = '#465460';
        wingStops = ['#cfd8dc', '#455a64'];
        wingStroke = '#121a20';
        beakTop = '#e53935';
        beakBot = '#9a0f0f';
        beakStroke = '#4a0606';
      }

      // Tail feathers
      ctx.fillStyle = tailColor;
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
      bodyGrad.addColorStop(0, bodyStops[0]);
      bodyGrad.addColorStop(0.55, bodyStops[1]);
      bodyGrad.addColorStop(1, bodyStops[2]);
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.ellipse(0, 0, radius + 4, radius - 1, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = bodyStroke;
      ctx.stroke();

      // Belly
      ctx.fillStyle = bellyColor;
      ctx.beginPath();
      ctx.ellipse(3, 8, 12, 7.5, -0.1, 0, Math.PI * 2);
      ctx.fill();

      // Glossy highlight on golden/blue
      if (skinId === 'golden' || skinId === 'swift_blue') {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
        ctx.beginPath();
        ctx.ellipse(-3, -9, 9, 3.2, -0.22, 0, Math.PI * 2);
        ctx.fill();
      }

      // Swift blue lightning chevron accent on chest
      if (skinId === 'swift_blue') {
        ctx.fillStyle = '#fff59d';
        ctx.beginPath();
        ctx.moveTo(4, -2);
        ctx.lineTo(10, 2);
        ctx.lineTo(6, 3);
        ctx.lineTo(9, 8);
        ctx.lineTo(1, 3.5);
        ctx.lineTo(5, 2.5);
        ctx.closePath();
        ctx.fill();
      }

      // Ninja crimson headband wrapped across forehead
      if (skinId === 'ninja') {
        ctx.fillStyle = '#d32f2f';
        ctx.beginPath();
        ctx.moveTo(-17, -9);
        ctx.quadraticCurveTo(2, -13, 19, -7);
        ctx.lineTo(19, -1);
        ctx.quadraticCurveTo(2, -7, -18, -3);
        ctx.closePath();
        ctx.fill();
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = '#6c0a0a';
        ctx.stroke();
        // Metallic forehead badge
        ctx.fillStyle = '#cfd8dc';
        ctx.fillRect(1, -11, 10, 5.5);
        ctx.strokeStyle = '#263238';
        ctx.lineWidth = 1;
        ctx.strokeRect(1, -11, 10, 5.5);
      }

      // Animated flapping wing
      const wingAngle = Math.sin(wingPhase) * 0.62 - 0.1;
      ctx.save();
      ctx.translate(-4, 1);
      ctx.rotate(wingAngle);
      const wingGrad = ctx.createLinearGradient(-14, -8, 6, 10);
      wingGrad.addColorStop(0, wingStops[0]);
      wingGrad.addColorStop(1, wingStops[1]);
      ctx.fillStyle = wingGrad;
      ctx.beginPath();
      if (skinId === 'swift_blue') {
        // Sleek swept aero wing
        ctx.moveTo(7, -1);
        ctx.quadraticCurveTo(-8, -9, -22, 2);
        ctx.quadraticCurveTo(-8, 12, 7, 5);
        ctx.closePath();
      } else {
        ctx.ellipse(-6, 3, 13, 8, -0.25, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = wingStroke;
      ctx.stroke();
      ctx.restore();

      // Headgear per skin
      if (skinId === 'golden') {
        // Royal tiny golden crown
        ctx.save();
        ctx.translate(-1, -15);
        ctx.rotate(-0.08);
        ctx.fillStyle = '#ffe259';
        ctx.strokeStyle = '#7c4c00';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-9, 2);
        ctx.lineTo(-10, -8);
        ctx.lineTo(-4, -3);
        ctx.lineTo(0, -11);
        ctx.lineTo(4, -3);
        ctx.lineTo(10, -8);
        ctx.lineTo(9, 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Tiny ruby gem
        ctx.fillStyle = '#e53935';
        ctx.beginPath();
        ctx.arc(0, -3, 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (skinId === 'swift_blue') {
        // Swept aerodynamic crest
        ctx.fillStyle = '#e0f7ff';
        ctx.beginPath();
        ctx.moveTo(-2, -14);
        ctx.lineTo(-16, -24);
        ctx.lineTo(-4, -18);
        ctx.lineTo(-9, -27);
        ctx.lineTo(4, -15);
        ctx.closePath();
        ctx.fill();
      } else if (skinId === 'classic') {
        ctx.fillStyle = '#f06224';
        ctx.beginPath();
        ctx.moveTo(-2, -15);
        ctx.quadraticCurveTo(-8, -26, 2, -22);
        ctx.quadraticCurveTo(6, -18, 4, -15);
        ctx.closePath();
        ctx.fill();
      }

      // Beak
      ctx.fillStyle = beakTop;
      ctx.beginPath();
      ctx.moveTo(16, -4);
      ctx.lineTo(30, 1.5);
      ctx.lineTo(16, 7);
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = beakStroke;
      ctx.stroke();
      ctx.fillStyle = beakBot;
      ctx.beginPath();
      ctx.moveTo(16, 1.5);
      ctx.lineTo(28, 1.5);
      ctx.lineTo(16, 7);
      ctx.closePath();
      ctx.fill();

      // Eye
      if (!alive) {
        ctx.strokeStyle = skinId === 'ninja' ? '#ff8a80' : '#1b2a38';
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(7, -8.5);
        ctx.lineTo(13, -2.5);
        ctx.moveTo(13, -8.5);
        ctx.lineTo(7, -2.5);
        ctx.stroke();
      } else if (blinking) {
        ctx.strokeStyle = skinId === 'ninja' ? '#fff' : '#1b2a38';
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(6, -5);
        ctx.lineTo(14, -5);
        ctx.stroke();
      } else if (skinId === 'ninja') {
        // Sharp determined ninja eye
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.ellipse(10.5, -4.5, 5.8, 3.8, -0.18, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#111820';
        ctx.beginPath();
        ctx.arc(12.2, -4.5, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ff5252';
        ctx.beginPath();
        ctx.arc(13, -5.6, 0.9, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(10, -5.5, 6.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = skinId === 'swift_blue' ? '#063666' : '#5c2d08';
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
    }
  };

  global.SkinManager = SkinManager;
})(window);
