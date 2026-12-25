/* ============================================================
   MATEWERE CRUSH — UI Controller & App Orchestrator
   Connects screens, modals, map, boosters, audio, saves & engine.
   ============================================================ */
(function () {
  'use strict';

  const Audio = window.MatewereAudio;
  const Save = window.MatewereSave;
  const Cfg = window.MatewereConfig;
  const Lvls = window.MatewereLevels;

  const $ = id => document.getElementById(id);

  let engine = null;
  let currentLevelId = 1;
  let activeKingdom = 0;
  let lbSort = 'stars';
  let confettiRAF = null;
  let toastTimer = null;
  let bannerTimer = null;
  let selectedAvatarDraft = Save.data.avatar;

  // Mini SVG icons for gameplay goals matching our jewel candy shapes!
  const CANDY_SVGS = [
    `<svg viewBox="0 0 24 24" width="18" height="18"><path d="M12 20.5 C4 14.5 2.5 5.5 9.2 6.8 C10.7 7.1 11.6 8 12 8.9 C12.4 8 13.3 7.1 14.8 6.8 C21.5 5.5 20 14.5 12 20.5Z" fill="#ff3352" stroke="#fff" stroke-width="1.6"/></svg>`,
    `<svg viewBox="0 0 24 24" width="18" height="18"><path d="M12 2.5 L21 12 L12 21.5 L3 12 Z" fill="#ffaa00" stroke="#fff" stroke-width="1.6"/></svg>`,
    `<svg viewBox="0 0 24 24" width="18" height="18"><rect x="3.5" y="3.5" width="17" height="17" rx="5" fill="#22c55e" stroke="#fff" stroke-width="1.6"/></svg>`,
    `<svg viewBox="0 0 24 24" width="18" height="18"><polygon points="12,2.5 20.5,7.2 20.5,16.8 12,21.5 3.5,16.8 3.5,7.2" fill="#2680f5" stroke="#fff" stroke-width="1.6"/></svg>`,
    `<svg viewBox="0 0 24 24" width="18" height="18"><polygon points="12,2.2 14.9,8.3 21.6,9.2 16.7,13.9 17.9,20.5 12,17.3 6.1,20.5 7.3,13.9 2.4,9.2 9.1,8.3" fill="#e642b0" stroke="#fff" stroke-width="1.4"/></svg>`,
    `<svg viewBox="0 0 24 24" width="18" height="18"><circle cx="12" cy="12" r="9" fill="#8c4b27" stroke="#fff" stroke-width="1.6"/></svg>`
  ];

  function showToast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2100);
  }

  function showBanner(word) {
    const el = $('combo-banner');
    el.textContent = word;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => el.classList.remove('show'), 980);
  }

  function fmtTime(ms) {
    const total = Math.ceil(ms / 1000);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  function getAvatarObj(id) {
    return Cfg.AVATARS.find(a => a.id === id) || Cfg.AVATARS[1];
  }

  function clearConfetti() {
    cancelAnimationFrame(confettiRAF);
    const canvas = $('confetti-canvas');
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }

  // ---------------- Screen & Modal Routing ----------------
  function showScreen(name) {
    clearConfetti();
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    $(`screen-${name}`).classList.add('active');
    if (name === 'home') {
      refreshHome();
      if (engine) engine.setPaused(true);
    } else if (name === 'map') {
      activeKingdom = Math.min(5, Math.floor((Save.data.highestUnlocked - 1) / 20));
      renderMap();
      if (engine) engine.setPaused(true);
    } else if (name === 'game') {
      if (engine) {
        engine.setPaused(false);
        setTimeout(() => engine.resize(), 60);
      }
    }
  }

  function openModal(id) {
    Audio.click();
    $(id).classList.add('open');
  }
  function closeModal(id) {
    $(id).classList.remove('open');
    if (id === 'modal-daily' || id === 'modal-win') clearConfetti();
    if (id === 'modal-pause' && $('screen-game').classList.contains('active') && engine) {
      engine.setPaused(false);
    }
  }

  // ---------------- Apply Audio & Perf Settings ----------------
  function applySettings() {
    const s = Save.data.settings;
    Audio.configure({
      musicEnabled: s.music,
      sfxEnabled: s.sfx,
      hapticsEnabled: s.haptics
    });
    document.body.classList.toggle('perf-mode', !!s.perfMode);
    if (engine) engine.setPerfMode(!!s.perfMode);

    $('tgl-music').classList.toggle('on', !!s.music);
    $('tgl-sfx').classList.toggle('on', !!s.sfx);
    $('tgl-haptics').classList.toggle('on', !!s.haptics);
    $('tgl-perf').classList.toggle('on', !!s.perfMode);
    $('btn-game-sound').textContent = s.music || s.sfx ? '🔊' : '🔇';
  }

  // ---------------- Home Screen Refresh ----------------
  function refreshHome() {
    const remMs = Save.syncLives();
    const av = getAvatarObj(Save.data.avatar);
    $('home-avatar').textContent = av.emoji;
    $('home-avatar').style.background = av.bg;
    $('home-username').textContent = Save.data.username || 'Player';
    $('home-lives').textContent = Save.data.lives;
    $('home-life-timer').textContent = remMs > 0 ? fmtTime(remMs) : '';
    $('home-coins').textContent = Save.data.coins;
    $('home-stars').textContent = Save.getTotalStars();
    $('home-best').textContent = (Save.data.stats.highScore || 0).toLocaleString();
    $('btn-play-label').textContent = `PLAY · LVL ${Save.data.highestUnlocked}`;
    $('daily-notif').style.display = Save.canClaimDailyReward() ? 'block' : 'none';

    const dcDone = Save.isDailyChallengeDone();
    $('daily-challenge-cta').textContent = dcDone ? 'DONE ✓' : 'PLAY';
    $('daily-challenge-cta').classList.toggle('done', dcDone);
    $('daily-challenge-sub').textContent = dcDone
      ? `Streak: ${Save.data.dailyChallengeStreak || 1} day(s) · Replay for coins`
      : 'Fresh puzzle · +350 Coins';

    // Update shop modal text if open
    $('shop-lives').textContent = Save.data.lives;
    $('shop-life-status').textContent = remMs > 0 ? `Next life in ${fmtTime(remMs)}` : 'Lives are full! Ready to crush!';
  }

  // ---------------- Level Map ----------------
  function renderMap() {
    const tabsEl = $('kingdom-tabs');
    tabsEl.innerHTML = '';
    Lvls.KINGDOMS.forEach(k => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `kingdom-tab ${k.id === activeKingdom ? 'active' : ''}`;
      btn.textContent = `${k.name.split(' ')[0]} ${k.range[0]}-${k.range[1]}`;
      btn.onclick = () => {
        Audio.click();
        activeKingdom = k.id;
        renderMap();
      };
      tabsEl.appendChild(btn);
    });

    const k = Lvls.getKingdom(activeKingdom);
    $('map-kingdom-name').textContent = `${k.name} (${k.range[0]}–${k.range[1]})`;
    $('map-total-stars').textContent = Save.getTotalStars();
    $('map-scroll').style.background = k.sky;

    const grid = $('level-grid');
    grid.innerHTML = '';
    for (let num = k.range[0]; num <= k.range[1]; num++) {
      const lv = Lvls.getLevel(num);
      const saved = Save.data.levels[String(num)];
      const unlocked = num <= Save.data.highestUnlocked;
      const isCurrent = num === Save.data.highestUnlocked;
      const stars = saved ? saved.stars : 0;

      const node = document.createElement('button');
      node.type = 'button';
      node.className = [
        'level-node',
        unlocked ? 'unlocked' : 'locked',
        isCurrent ? 'current' : '',
        stars > 0 && !isCurrent ? 'completed' : '',
        lv.isBonus && unlocked ? 'bonus' : ''
      ].filter(Boolean).join(' ');

      const starsHtml = unlocked
        ? `<div class="node-stars">${[1, 2, 3].map(s => `<span class="node-star ${s <= stars ? 'on' : 'off'}">★</span>`).join('')}</div>`
        : `<div class="node-stars"><span class="node-star off" style="font-size:11px;">🔒</span></div>`;

      node.innerHTML = `
        <div class="level-disc">
          ${lv.isBonus ? '<span class="bonus-tag">BONUS</span>' : ''}
          ${unlocked ? num : '🔒'}
        </div>
        ${starsHtml}
      `;
      node.onclick = () => {
        if (!unlocked) {
          Audio.invalid();
          showToast(`Clear Level ${num - 1} to unlock!`);
          return;
        }
        Audio.click();
        startLevel(num);
      };
      grid.appendChild(node);
    }
  }

  // ---------------- Start / Play Level ----------------
  function startLevel(levelId) {
    Save.syncLives();
    if (levelId !== 'daily' && Save.data.lives <= 0) {
      refreshHome();
      openModal('modal-lives');
      showToast('Out of lives! Refill or wait a bit.');
      return;
    }

    currentLevelId = levelId;
    const lv = Lvls.getLevel(levelId);

    // Apply kingdom sky mood to game screen
    const k = Lvls.getKingdom(lv.kingdom);
    if (window.innerWidth >= 540) {
      $('app-stage').style.background = k.sky;
    }

    $('game-level-label').textContent = lv.isDaily
      ? 'DAILY CHALLENGE'
      : (lv.isBonus ? `BONUS · LEVEL ${lv.id}` : `LEVEL ${lv.id} · ${lv.title}`);

    if (!engine) {
      engine = new window.MatewereEngine($('game-canvas'), {
        onHud: updateGameHud,
        onBanner: showBanner,
        onWin: handleWin,
        onLose: handleLose,
        onBoosterUsed: handleBoosterUsed
      });
      engine.setPerfMode(!!Save.data.settings.perfMode);
    }

    showScreen('game');
    engine.loadLevel(lv);
    refreshBoosterCounts();
    updateBoosterHint(null);
  }

  function goalChipHtml(g) {
    let icon = '⭐';
    if (g.kind === 'score') icon = '🏆';
    else if (g.kind === 'candy') icon = CANDY_SVGS[g.color] || '🍬';
    else if (g.kind === 'frost') icon = '❄️';
    else if (g.kind === 'lock') icon = '🎀';
    else if (g.kind === 'crate') icon = '📦';
    else if (g.kind === 'jam') icon = '🫐';
    else if (g.kind === 'striped') icon = '⚡';
    else if (g.kind === 'rainbow') icon = '🌈';

    const done = g.current >= g.target;
    const rem = Math.max(0, g.target - g.current);
    const label = done ? '✓' : (g.kind === 'score' ? rem.toLocaleString() : rem);
    return `<div class="goal-chip ${done ? 'done' : ''}"><span class="goal-icon">${icon}</span><span>${label}</span></div>`;
  }

  function updateGameHud(hud) {
    $('game-moves').textContent = hud.movesLeft;
    $('moves-box').classList.toggle('low', hud.movesLeft <= 5 && hud.movesLeft > 0);
    $('game-score').textContent = hud.score.toLocaleString();
    $('game-goals').innerHTML = hud.goals.map(goalChipHtml).join('');

    const maxScore = Math.max(1, hud.starTargets[2]);
    const pct = Math.min(100, (hud.score / maxScore) * 100);
    $('star-fill').style.width = `${pct}%`;

    [0, 1, 2].forEach(i => {
      const m = $(`star-mark-${i + 1}`);
      const posPct = Math.min(97, Math.max(12, (hud.starTargets[i] / maxScore) * 100));
      m.style.left = `${posPct}%`;
      const wasEarned = m.classList.contains('earned');
      const nowEarned = hud.starsEarned > i;
      m.classList.toggle('earned', nowEarned);
      if (!wasEarned && nowEarned) Audio.starPop(i + 1);
    });

    updateBoosterHint(hud.activeBooster);
    refreshBoosterCounts();
  }

  function refreshBoosterCounts() {
    ['hammer', 'swap', 'rainbow', 'shuffle'].forEach(key => {
      const count = Save.data.boosters[key] || 0;
      const badge = $(`cnt-${key}`);
      badge.textContent = count > 0 ? count : '+';
      badge.classList.toggle('empty', count <= 0);
      $(`bst-${key}`).classList.toggle('active', engine && engine.activeBooster === key);
    });
  }

  function updateBoosterHint(active) {
    const bar = $('booster-hint-bar');
    if (active === 'hammer') {
      bar.textContent = '🔨 Tap any candy or obstacle to smash!';
      bar.classList.add('show');
    } else if (active === 'swap') {
      bar.textContent = '🔀 Swap any two adjacent candies freely!';
      bar.classList.add('show');
    } else if (active === 'rainbow') {
      bar.textContent = '🌈 Tap any candy to turn it into a Rainbow Bomb!';
      bar.classList.add('show');
    } else {
      bar.classList.remove('show');
    }
  }

  function handleBoosterUsed(type) {
    if (Save.data.boosters[type] > 0) {
      Save.data.boosters[type] -= 1;
      Save.save();
    }
    refreshBoosterCounts();
  }

  // ---------------- Win / Lose Handlers ----------------
  function handleWin(result) {
    Save.recordLevelWin(result.levelId, result.score, result.stars, result.rewardCoins, result.statsDelta);
    $('win-score').textContent = result.score.toLocaleString();
    $('win-coins').textContent = `+${result.rewardCoins}`;

    [1, 2, 3].forEach(i => {
      const el = $(`win-s${i}`);
      el.classList.remove('earned');
      if (i <= result.stars) {
        setTimeout(() => el.classList.add('earned'), i * 240);
      }
    });

    const isLast = result.levelId === 120 || result.levelId === 'daily';
    $('btn-win-next').style.display = isLast ? 'none' : 'inline-flex';
    $('btn-win-next').textContent = `▶ Level ${result.levelId + 1}`;
    openModal('modal-win');
    launchConfetti();
    refreshHome();
  }

  function handleLose(result) {
    if (currentLevelId !== 'daily') {
      Save.spendLife();
    }
    $('lose-score').textContent = result.score.toLocaleString();
    openModal('modal-lose');
    refreshHome();
  }

  // ---------------- Daily Rewards Modal ----------------
  function renderDailyRewards() {
    const grid = $('rewards-grid');
    grid.innerHTML = '';
    const canClaim = Save.canClaimDailyReward();
    const curStreak = Save.data.dailyStreak || 0;
    const targetDay = canClaim ? (curStreak % 7) + 1 : curStreak;

    Cfg.DAILY_REWARDS.forEach(r => {
      const claimed = canClaim ? r.day < targetDay : r.day <= curStreak;
      const isToday = canClaim && r.day === targetDay;
      const tile = document.createElement('div');
      tile.className = `reward-tile ${r.day === 7 ? 'day7' : ''} ${claimed ? 'claimed' : ''} ${isToday ? 'today' : ''}`;
      tile.innerHTML = `
        <span class="reward-day">Day ${r.day}</span>
        <span class="reward-ico">${claimed ? '✅' : r.icon}</span>
        <span class="reward-lbl">${r.label}</span>
      `;
      grid.appendChild(tile);
    });

    const btn = $('btn-claim-daily');
    btn.disabled = !canClaim;
    btn.style.opacity = canClaim ? '1' : '0.6';
    btn.textContent = canClaim ? `CLAIM DAY ${targetDay} REWARD` : 'COME BACK TOMORROW!';
    $('daily-streak-note').textContent = `Current streak: ${curStreak} day(s)`;
  }

  // ---------------- Leaderboard Modal ----------------
  function renderLeaderboard() {
    const list = Save.getLeaderboard(lbSort);
    const el = $('lb-list');
    el.innerHTML = '';
    list.forEach((p, idx) => {
      const av = getAvatarObj(p.avatar);
      const rank = idx + 1;
      const row = document.createElement('div');
      row.className = `lb-row ${p.isPlayer ? 'you' : ''}`;
      const medal = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : rank;
      const rightVal = lbSort === 'stars' ? `⭐ ${p.stars}` : p.highScore.toLocaleString();
      row.innerHTML = `
        <span class="lb-rank ${rank <= 3 ? 'top1' : ''}">${medal}</span>
        <span class="avatar-dot" style="background:${av.bg};width:34px;height:34px;">${av.emoji}</span>
        <div class="lb-info">
          <div class="lb-name">${p.name}${p.isPlayer ? ' (YOU)' : ''}</div>
          <div class="lb-sub">Lvl ${p.level} · ${p.country}</div>
        </div>
        <span class="lb-score">${rightVal}</span>
      `;
      el.appendChild(row);
    });
  }

  // ---------------- Profile Modal ----------------
  function openProfile() {
    selectedAvatarDraft = Save.data.avatar;
    $('input-username').value = Save.data.username || 'Player';
    $('prof-stars').textContent = Save.getTotalStars();
    $('prof-won').textContent = Save.data.stats.levelsWon || 0;
    $('prof-high').textContent = (Save.data.stats.highScore || 0).toLocaleString();
    $('prof-combo').textContent = `${Save.data.stats.maxCombo || 0}x`;

    const picker = $('avatar-picker');
    picker.innerHTML = '';
    Cfg.AVATARS.forEach(a => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `avatar-opt ${a.id === selectedAvatarDraft ? 'selected' : ''}`;
      btn.style.background = a.bg;
      btn.textContent = a.emoji;
      btn.onclick = () => {
        Audio.click();
        selectedAvatarDraft = a.id;
        picker.querySelectorAll('.avatar-opt').forEach(x => x.classList.remove('selected'));
        btn.classList.add('selected');
      };
      picker.appendChild(btn);
    });
    openModal('modal-profile');
  }

  // ---------------- Confetti Celebration ----------------
  function launchConfetti() {
    const canvas = $('confetti-canvas');
    const ctx = canvas.getContext('2d');
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    const count = Save.data.settings.perfMode ? 45 : 105;
    const colors = ['#ff4d6d', '#ffbe0b', '#2ec4b6', '#3a86ff', '#e040b5', '#4ade80'];
    const pieces = Array.from({ length: count }, () => ({
      x: Math.random() * canvas.width,
      y: -20 - Math.random() * 140,
      w: 7 + Math.random() * 6,
      h: 5 + Math.random() * 7,
      vx: (Math.random() - 0.5) * 4.5,
      vy: 3.5 + Math.random() * 4.5,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.25,
      color: colors[Math.floor(Math.random() * colors.length)]
    }));

    let ticks = 0;
    cancelAnimationFrame(confettiRAF);
    function step() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      pieces.forEach(p => {
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vrot;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      });
      ticks++;
      if (ticks < 165) confettiRAF = requestAnimationFrame(step);
      else ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    step();
  }

  // ---------------- Event Wiring ----------------
  function bindUI() {
    // Unlock Web Audio on first user interaction anywhere
    document.addEventListener('pointerdown', () => Audio.unlock(), { once: true, passive: true });

    // Close modal buttons & backdrop click
    document.querySelectorAll('[data-close]').forEach(btn => {
      btn.addEventListener('click', () => {
        Audio.click();
        closeModal(btn.dataset.close);
      });
    });
    document.querySelectorAll('.modal-backdrop').forEach(bd => {
      bd.addEventListener('click', e => {
        if (e.target === bd) closeModal(bd.id);
      });
    });

    // Home Screen exact buttons
    $('btn-play').onclick = () => { Audio.click(); startLevel(Save.data.highestUnlocked); };
    $('btn-levels').onclick = () => { Audio.click(); showScreen('map'); };
    $('btn-daily-rewards').onclick = () => { renderDailyRewards(); openModal('modal-daily'); };
    $('btn-leaderboard').onclick = () => { renderLeaderboard(); openModal('modal-leaderboard'); };
    $('btn-settings').onclick = () => { applySettings(); openModal('modal-settings'); };
    $('btn-daily-challenge').onclick = () => { Audio.click(); startLevel('daily'); };

    $('btn-profile').onclick = openProfile;
    $('btn-lives').onclick = () => { refreshHome(); openModal('modal-lives'); };
    $('btn-coins').onclick = () => { refreshHome(); openModal('modal-lives'); };

    // Map
    $('btn-map-back').onclick = () => { Audio.click(); showScreen('home'); };

    // Game top controls
    $('btn-game-pause').onclick = () => {
      if (engine) engine.setPaused(true);
      $('pause-title').textContent = currentLevelId === 'daily' ? 'Daily Challenge' : `Level ${currentLevelId}`;
      openModal('modal-pause');
    };
    $('btn-game-sound').onclick = () => {
      const anyOn = Save.data.settings.music || Save.data.settings.sfx;
      Save.data.settings.music = !anyOn;
      Save.data.settings.sfx = !anyOn;
      Save.save();
      applySettings();
      Audio.click();
    };

    // Boosters
    document.querySelectorAll('.booster-btn').forEach(btn => {
      btn.onclick = () => {
        const key = btn.dataset.booster;
        if ((Save.data.boosters[key] || 0) <= 0) {
          Audio.invalid();
          refreshHome();
          openModal('modal-lives');
          showToast(`Need more ${key}s! Get some in the shop.`);
          return;
        }
        Audio.click();
        if (engine) {
          engine.setBooster(key);
          refreshBoosterCounts();
          updateBoosterHint(engine.activeBooster);
        }
      };
    });

    // Pause Modal
    $('btn-resume').onclick = () => { Audio.click(); closeModal('modal-pause'); };
    $('btn-restart').onclick = () => { Audio.click(); closeModal('modal-pause'); startLevel(currentLevelId); };
    $('btn-pause-map').onclick = () => { Audio.click(); closeModal('modal-pause'); showScreen('map'); };
    $('btn-pause-home').onclick = () => { Audio.click(); closeModal('modal-pause'); showScreen('home'); };

    // Win Modal
    $('btn-win-next').onclick = () => { Audio.click(); closeModal('modal-win'); startLevel(Math.min(120, currentLevelId + 1)); };
    $('btn-win-replay').onclick = () => { Audio.click(); closeModal('modal-win'); startLevel(currentLevelId); };
    $('btn-win-map').onclick = () => { Audio.click(); closeModal('modal-win'); showScreen('map'); };

    // Lose Modal
    $('btn-add-moves').onclick = () => {
      if (Save.spendCoins(150)) {
        Audio.reward();
        closeModal('modal-lose');
        if (engine) engine.addMoves(5);
        refreshHome();
      } else {
        Audio.invalid();
        showToast('Not enough coins!');
      }
    };
    $('btn-lose-retry').onclick = () => { Audio.click(); closeModal('modal-lose'); startLevel(currentLevelId); };
    $('btn-lose-map').onclick = () => { Audio.click(); closeModal('modal-lose'); showScreen('map'); };

    // Daily Rewards Claim
    $('btn-claim-daily').onclick = () => {
      const reward = Save.claimDailyReward();
      if (!reward) return;
      Audio.reward();
      launchConfetti();
      renderDailyRewards();
      refreshHome();
      showToast(`Claimed: ${reward.label}!`);
    };

    // Leaderboard Sort Tabs
    document.querySelectorAll('.lb-tab').forEach(tab => {
      tab.onclick = () => {
        Audio.click();
        lbSort = tab.dataset.lb;
        document.querySelectorAll('.lb-tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        renderLeaderboard();
      };
    });

    // Settings Toggles
    const bindToggle = (id, key) => {
      $(id).onclick = () => {
        Save.data.settings[key] = !Save.data.settings[key];
        Save.save();
        applySettings();
        Audio.click();
      };
    };
    bindToggle('tgl-music', 'music');
    bindToggle('tgl-sfx', 'sfx');
    bindToggle('tgl-haptics', 'haptics');
    bindToggle('tgl-perf', 'perfMode');

    $('btn-reset-save').onclick = () => {
      if (window.confirm('Reset ALL MATEWERE CRUSH progress, coins, and stars?')) {
        Save.reset();
        applySettings();
        refreshHome();
        closeModal('modal-settings');
        showScreen('home');
        showToast('Progress reset.');
      }
    };

    // Profile Save
    $('btn-save-profile').onclick = () => {
      const name = $('input-username').value.trim().slice(0, 16) || 'Player';
      Save.data.username = name;
      Save.data.avatar = selectedAvatarDraft;
      Save.save();
      Audio.reward();
      closeModal('modal-profile');
      refreshHome();
      showToast(`Welcome, ${name}!`);
    };

    // Lives & Shop purchases
    $('btn-refill-lives').onclick = () => {
      if (Save.data.lives >= Cfg.MAX_LIVES) { showToast('Lives are already full!'); return; }
      if (Save.spendCoins(200)) { Save.refillLives(); Audio.reward(); refreshHome(); showToast('Lives refilled to 5/5!'); }
      else { Audio.invalid(); showToast('Not enough coins!'); }
    };
    $('btn-buy-hammers').onclick = () => {
      if (Save.spendCoins(180)) { Save.data.boosters.hammer += 2; Save.save(); Audio.reward(); refreshHome(); refreshBoosterCounts(); showToast('+2 Hammers added!'); }
      else { Audio.invalid(); showToast('Not enough coins!'); }
    };
    $('btn-buy-swaps').onclick = () => {
      if (Save.spendCoins(160)) { Save.data.boosters.swap += 2; Save.save(); Audio.reward(); refreshHome(); refreshBoosterCounts(); showToast('+2 Free Swaps added!'); }
      else { Audio.invalid(); showToast('Not enough coins!'); }
    };
    $('btn-buy-rainbow').onclick = () => {
      if (Save.spendCoins(240)) { Save.data.boosters.rainbow += 1; Save.save(); Audio.reward(); refreshHome(); refreshBoosterCounts(); showToast('+1 Rainbow Bomb added!'); }
      else { Audio.invalid(); showToast('Not enough coins!'); }
    };

    // Responsive resize
    window.addEventListener('resize', () => {
      if (engine && $('screen-game').classList.contains('active')) {
        engine.resize();
      }
    });

    // Live life regen countdown ticker
    setInterval(() => {
      if ($('screen-home').classList.contains('active') || $('modal-lives').classList.contains('open')) {
        refreshHome();
      }
    }, 1000);
  }

  // Boot
  applySettings();
  bindUI();
  refreshHome();
})();
