/* ============================================================
   MATEWERE CRUSH — Save System, Lives, Daily Rewards & Leaderboard
   Auto-saves every state change safely to localStorage.
   ============================================================ */
(function (global) {
  'use strict';

  const SAVE_KEY = 'matewere_crush_save_v1';
  const MAX_LIVES = 5;
  const LIFE_REGEN_MS = 15 * 60 * 1000; // 15 minutes per life

  const AVATARS = [
    { id: 'ruby', label: 'Ruby Heart', emoji: '🍓', bg: 'linear-gradient(135deg,#ff6b81,#e63946)' },
    { id: 'mango', label: 'Mango Sun', emoji: '🥭', bg: 'linear-gradient(135deg,#ffd166,#f77f00)' },
    { id: 'lime', label: 'Lime Spark', emoji: '🍋', bg: 'linear-gradient(135deg,#7bf1a8,#1b9aaa)' },
    { id: 'berry', label: 'Blueberry', emoji: '🫐', bg: 'linear-gradient(135deg,#66b3ff,#277da1)' },
    { id: 'star', label: 'Berry Star', emoji: '⭐', bg: 'linear-gradient(135deg,#ff85c0,#c9184a)' },
    { id: 'crown', label: 'Royal Gem', emoji: '👑', bg: 'linear-gradient(135deg,#ffe66d,#f4a261)' }
  ];

  const DAILY_REWARDS = [
    { day: 1, label: '150 Coins', coins: 150, icon: '🪙' },
    { day: 2, label: '1 Hammer', hammer: 1, icon: '🔨' },
    { day: 3, label: '250 Coins', coins: 250, icon: '💰' },
    { day: 4, label: '1 Free Swap', swap: 1, icon: '🔀' },
    { day: 5, label: 'Full Lives', fullLives: true, icon: '❤️' },
    { day: 6, label: '1 Rainbow', rainbow: 1, icon: '🌈' },
    { day: 7, label: 'Mega Chest', coins: 600, hammer: 2, rainbow: 1, extraMoves: 1, icon: '🎁' }
  ];

  const BASE_LEADERBOARD = [
    { name: 'Chisomo M.', avatar: 'crown', stars: 312, highScore: 28450, level: 108, country: 'MW' },
    { name: 'Thandiwe K.', avatar: 'ruby', stars: 284, highScore: 24900, level: 98, country: 'MW' },
    { name: 'Kondwani B.', avatar: 'mango', stars: 251, highScore: 22120, level: 87, country: 'MW' },
    { name: 'Amara N.', avatar: 'star', stars: 226, highScore: 19840, level: 79, country: 'KE' },
    { name: 'Dalitso P.', avatar: 'berry', stars: 198, highScore: 17650, level: 68, country: 'MW' },
    { name: 'Zuri T.', avatar: 'lime', stars: 164, highScore: 15420, level: 58, country: 'TZ' },
    { name: 'Madalitso C.', avatar: 'mango', stars: 132, highScore: 13180, level: 46, country: 'MW' },
    { name: 'Mphatso G.', avatar: 'ruby', stars: 98, highScore: 11240, level: 35, country: 'MW' },
    { name: 'Sipho D.', avatar: 'berry', stars: 72, highScore: 9360, level: 26, country: 'ZA' },
    { name: 'Tamanda Z.', avatar: 'star', stars: 45, highScore: 7180, level: 17, country: 'MW' },
    { name: 'Luka S.', avatar: 'lime', stars: 21, highScore: 4920, level: 9, country: 'ZM' },
    { name: 'Alinafe J.', avatar: 'crown', stars: 9, highScore: 2850, level: 4, country: 'MW' }
  ];

  function todayStr() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function defaultState() {
    return {
      username: 'Player',
      avatar: 'mango',
      coins: 500,
      lives: MAX_LIVES,
      lastLifeTime: Date.now(),
      highestUnlocked: 1,
      levels: {}, // { "1": { stars: 3, bestScore: 4500 } }
      boosters: {
        hammer: 3,
        swap: 3,
        rainbow: 2,
        shuffle: 3,
        extraMoves: 2
      },
      dailyStreak: 0,
      lastDailyClaim: '',
      dailyChallengeDate: '',
      dailyChallengeStreak: 0,
      settings: {
        music: true,
        sfx: true,
        haptics: true,
        perfMode: false
      },
      stats: {
        totalMatches: 0,
        totalScore: 0,
        highScore: 0,
        maxCombo: 0,
        levelsWon: 0,
        specialsMade: 0
      }
    };
  }

  class SaveManager {
    constructor() {
      this.data = this.load();
      this.syncLives();
    }

    load() {
      try {
        const raw = localStorage.getItem(SAVE_KEY);
        if (!raw) return defaultState();
        const parsed = JSON.parse(raw);
        const def = defaultState();
        return {
          ...def,
          ...parsed,
          boosters: { ...def.boosters, ...(parsed.boosters || {}) },
          settings: { ...def.settings, ...(parsed.settings || {}) },
          stats: { ...def.stats, ...(parsed.stats || {}) },
          levels: parsed.levels && typeof parsed.levels === 'object' ? parsed.levels : {}
        };
      } catch (e) {
        return defaultState();
      }
    }

    save() {
      try {
        localStorage.setItem(SAVE_KEY, JSON.stringify(this.data));
      } catch (e) {
        // Storage full or unavailable
      }
    }

    reset() {
      this.data = defaultState();
      this.save();
    }

    syncLives() {
      if (this.data.lives >= MAX_LIVES) {
        this.data.lives = MAX_LIVES;
        this.data.lastLifeTime = Date.now();
        return 0;
      }
      const now = Date.now();
      const elapsed = now - (this.data.lastLifeTime || now);
      if (elapsed >= LIFE_REGEN_MS) {
        const gained = Math.floor(elapsed / LIFE_REGEN_MS);
        this.data.lives = Math.min(MAX_LIVES, this.data.lives + gained);
        if (this.data.lives >= MAX_LIVES) {
          this.data.lastLifeTime = now;
        } else {
          this.data.lastLifeTime = now - (elapsed % LIFE_REGEN_MS);
        }
        this.save();
      }
      if (this.data.lives >= MAX_LIVES) return 0;
      return Math.max(0, LIFE_REGEN_MS - (now - this.data.lastLifeTime));
    }

    spendLife() {
      this.syncLives();
      if (this.data.lives <= 0) return false;
      if (this.data.lives === MAX_LIVES) {
        this.data.lastLifeTime = Date.now();
      }
      this.data.lives -= 1;
      this.save();
      return true;
    }

    refillLives() {
      this.data.lives = MAX_LIVES;
      this.data.lastLifeTime = Date.now();
      this.save();
    }

    addCoins(amount) {
      this.data.coins = Math.max(0, (this.data.coins || 0) + amount);
      this.save();
    }

    spendCoins(amount) {
      if (this.data.coins < amount) return false;
      this.data.coins -= amount;
      this.save();
      return true;
    }

    getTotalStars() {
      let total = 0;
      for (const k of Object.keys(this.data.levels)) {
        total += this.data.levels[k].stars || 0;
      }
      return total;
    }

    recordLevelWin(levelId, score, stars, rewardCoins, statsDelta) {
      if (levelId === 'daily') {
        const t = todayStr();
        if (this.data.dailyChallengeDate !== t) {
          const yesterday = new Date(Date.now() - 86400000);
          const yStr = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;
          this.data.dailyChallengeStreak = this.data.dailyChallengeDate === yStr ? (this.data.dailyChallengeStreak || 0) + 1 : 1;
          this.data.dailyChallengeDate = t;
          this.data.coins += rewardCoins;
        } else {
          this.data.coins += Math.round(rewardCoins * 0.25);
        }
      } else {
        const key = String(levelId);
        const prev = this.data.levels[key] || { stars: 0, bestScore: 0 };
        const isFirstWin = prev.stars === 0;
        const newStars = Math.max(prev.stars, stars);
        this.data.levels[key] = {
          stars: newStars,
          bestScore: Math.max(prev.bestScore, score)
        };
        if (levelId >= this.data.highestUnlocked && levelId < 120) {
          this.data.highestUnlocked = levelId + 1;
        }
        this.data.coins += isFirstWin ? rewardCoins : Math.round(rewardCoins * 0.35);
      }

      if (statsDelta) {
        this.data.stats.totalMatches += statsDelta.matches || 0;
        this.data.stats.totalScore += score;
        this.data.stats.highScore = Math.max(this.data.stats.highScore, score);
        this.data.stats.maxCombo = Math.max(this.data.stats.maxCombo, statsDelta.maxCombo || 0);
        this.data.stats.specialsMade += statsDelta.specialsMade || 0;
        this.data.stats.levelsWon += 1;
      }
      this.save();
    }

    canClaimDailyReward() {
      return this.data.lastDailyClaim !== todayStr();
    }

    claimDailyReward() {
      if (!this.canClaimDailyReward()) return null;
      const t = todayStr();
      const yesterday = new Date(Date.now() - 86400000);
      const yStr = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;
      let nextStreak = this.data.lastDailyClaim === yStr ? (this.data.dailyStreak % 7) + 1 : 1;
      if (this.data.dailyStreak === 0) nextStreak = 1;
      const reward = DAILY_REWARDS[nextStreak - 1];
      this.data.dailyStreak = nextStreak;
      this.data.lastDailyClaim = t;

      if (reward.coins) this.data.coins += reward.coins;
      if (reward.hammer) this.data.boosters.hammer += reward.hammer;
      if (reward.swap) this.data.boosters.swap += reward.swap;
      if (reward.rainbow) this.data.boosters.rainbow += reward.rainbow;
      if (reward.extraMoves) this.data.boosters.extraMoves += reward.extraMoves;
      if (reward.fullLives) {
        this.data.lives = MAX_LIVES;
        this.data.lastLifeTime = Date.now();
      }
      this.save();
      return reward;
    }

    isDailyChallengeDone() {
      return this.data.dailyChallengeDate === todayStr();
    }

    getLeaderboard(sortBy = 'stars') {
      const playerEntry = {
        name: this.data.username || 'Player',
        avatar: this.data.avatar || 'mango',
        stars: this.getTotalStars(),
        highScore: this.data.stats.highScore || 0,
        level: Math.max(1, this.data.highestUnlocked),
        country: 'YOU',
        isPlayer: true
      };
      const list = [...BASE_LEADERBOARD.map(x => ({ ...x, isPlayer: false })), playerEntry];
      list.sort((a, b) => {
        if (sortBy === 'highScore') {
          return b.highScore - a.highScore || b.stars - a.stars;
        }
        return b.stars - a.stars || b.highScore - a.highScore;
      });
      return list;
    }
  }

  global.MatewereConfig = {
    MAX_LIVES,
    LIFE_REGEN_MS,
    AVATARS,
    DAILY_REWARDS,
    todayStr
  };
  global.MatewereSave = new SaveManager();
})(window);
