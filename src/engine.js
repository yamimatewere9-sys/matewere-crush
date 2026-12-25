/* ============================================================
   MATEWERE CRUSH — High-Performance Canvas Match-3 Engine
   Crisp vector-rendered jewel candies, special combos, obstacles,
   smooth animations, hints, auto-shuffle, & low-end perf mode.
   ============================================================ */
(function (global) {
  'use strict';

  const PRAISE_WORDS = ['', '', 'SWEET!', 'TASTY!', 'DELICIOUS!', 'DIVINE!', 'MATEWERE!'];
  const CANDY_COLORS = ['#ff3b56', '#ffaa00', '#22c55e', '#2589ff', '#e040b5', '#8d4c2d'];

  let uidCounter = 1;

  function easeOutBack(t) {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }
  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }
  function easeInOutQuad(t) {
    return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  }

  class Match3Engine {
    constructor(canvas, callbacks = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: true });
      this.cb = callbacks; // onHud, onWin, onLose, onSpecialCombo, onBoosterUsed, onBanner

      this.level = null;
      this.rows = 8;
      this.cols = 8;
      this.numColors = 5;
      this.mask = [];
      this.frost = [];
      this.locks = [];
      this.crates = [];
      this.jam = [];
      this.grid = [];

      this.score = 0;
      this.movesLeft = 20;
      this.goals = [];
      this.goalProgress = {};
      this.starsEarned = 0;
      this.combo = 0;
      this.maxCombo = 0;
      this.matchesCount = 0;
      this.specialsMade = 0;
      this.jamClearedThisMove = false;
      this.movesMade = 0;

      this.state = 'idle'; // idle | swapping | reverting | resolving | falling | bonus | won | lost
      this.selected = null; // { r, c }
      this.activeBooster = null; // null | 'hammer' | 'swap' | 'rainbow'
      this.hintPair = null;
      this.idleTimer = 0;
      this.animTime = 0;
      this.shakeMag = 0;
      this.flashAlpha = 0;
      this.bonusTimer = 0;

      this.swapAnim = null;
      this.particles = [];
      this.beams = [];
      this.rings = [];
      this.arcs = [];
      this.popups = [];
      this.fallAnims = [];
      this.clearDelay = 0;
      this.pendingResolve = null;

      this.boardX = 0;
      this.boardY = 0;
      this.cellSize = 44;
      this.dpr = 1;
      this.width = 360;
      this.height = 360;

      this.perfMode = false;
      this.running = false;
      this.paused = false;
      this.rafId = null;
      this.lastTs = 0;

      // Input state
      this.dragStart = null;
      this.dragCell = null;
      this._bindEvents();
    }

    setPerfMode(enabled) {
      this.perfMode = !!enabled;
      this.resize();
    }

    resize() {
      const parent = this.canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      const maxW = Math.max(220, rect.width);
      const maxH = Math.max(220, rect.height);
      const size = Math.min(maxW, maxH);
      this.dpr = Math.min(this.perfMode ? 1.5 : 2, window.devicePixelRatio || 1);
      this.width = size;
      this.height = size;
      this.canvas.width = Math.round(size * this.dpr);
      this.canvas.height = Math.round(size * this.dpr);
      this.canvas.style.width = `${size}px`;
      this.canvas.style.height = `${size}px`;

      const pad = Math.max(8, Math.round(size * 0.025));
      this.cellSize = (size - pad * 2) / Math.max(this.rows, this.cols);
      this.boardX = (size - this.cols * this.cellSize) / 2;
      this.boardY = (size - this.rows * this.cellSize) / 2;
      this._snapAllPositions();
    }

    _snapAllPositions() {
      if (!this.grid.length) return;
      for (let r = 0; r < this.rows; r++) {
        for (let c = 0; c < this.cols; c++) {
          const item = this.grid[r][c];
          if (item) {
            item.x = c;
            item.y = r;
          }
        }
      }
    }

    loadLevel(levelDef) {
      this.level = levelDef;
      this.rows = levelDef.rows;
      this.cols = levelDef.cols;
      this.numColors = levelDef.colors;

      this.mask = levelDef.mask.map(row => row.slice());
      this.frost = levelDef.frost.map(row => row.slice());
      this.locks = levelDef.locks.map(row => row.slice());
      this.crates = levelDef.crates.map(row => row.slice());
      this.jam = levelDef.jam.map(row => row.slice());

      this.score = 0;
      this.movesLeft = levelDef.moves;
      this.movesMade = 0;
      this.starsEarned = 0;
      this.combo = 0;
      this.maxCombo = 0;
      this.matchesCount = 0;
      this.specialsMade = 0;
      this.selected = null;
      this.activeBooster = null;
      this.hintPair = null;
      this.idleTimer = 0;
      this.shakeMag = 0;
      this.flashAlpha = 0;
      this.particles = [];
      this.beams = [];
      this.rings = [];
      this.arcs = [];
      this.popups = [];
      this.swapAnim = null;
      this.clearDelay = 0;
      this.pendingResolve = null;
      this.state = 'idle';
      this.paused = false;

      // Clone goals & init progress
      this.goals = levelDef.goals.map((g, i) => ({ ...g, id: i, current: 0 }));
      this._initBoard();
      this.resize();
      this._syncObstacleGoals();
      this._emitHud();

      if (!this.running) {
        this.running = true;
        this.lastTs = performance.now();
        this.rafId = requestAnimationFrame(ts => this._loop(ts));
      }
    }

    stop() {
      this.running = false;
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    }

    setPaused(val) {
      this.paused = !!val;
    }

    addMoves(count) {
      this.movesLeft += count;
      this.state = 'idle';
      this._spawnPopup(this.cols / 2, this.rows / 2, `+${count} MOVES!`, '#22c55e', 1.3);
      this._emitHud();
    }

    setBooster(type) {
      if (this.state !== 'idle') return false;
      if (type === 'shuffle') {
        this.shuffleBoard(true);
        if (this.cb.onBoosterUsed) this.cb.onBoosterUsed('shuffle');
        return true;
      }
      this.activeBooster = this.activeBooster === type ? null : type;
      this.selected = null;
      return true;
    }

    _makeCandy(color, special = null, r = 0, c = 0) {
      return {
        id: uidCounter++,
        color,
        special,
        x: c,
        y: r,
        targetY: r,
        vy: 0,
        scale: 1,
        popping: false,
        popProgress: 0,
        alpha: 1,
        bounceT: 0
      };
    }

    _initBoard() {
      this.grid = Array.from({ length: this.rows }, () => Array(this.cols).fill(null));
      for (let r = 0; r < this.rows; r++) {
        for (let c = 0; c < this.cols; c++) {
          if (!this.mask[r][c] || this.crates[r][c] > 0 || this.jam[r][c] > 0) continue;
          let color;
          let tries = 0;
          do {
            color = Math.floor(Math.random() * this.numColors);
            tries++;
          } while (
            tries < 20 &&
            ((c >= 2 && this._sameColor(r, c - 1, color) && this._sameColor(r, c - 2, color)) ||
              (r >= 2 && this._sameColor(r - 1, c, color) && this._sameColor(r - 2, c, color)))
          );
          this.grid[r][c] = this._makeCandy(color, null, r, c);
        }
      }

      // Apply pre-placed specials for onboarding / bonus levels
      if (this.level.preSpecials) {
        for (const ps of this.level.preSpecials) {
          if (this._inBounds(ps.r, ps.c) && this.mask[ps.r][ps.c] && this.crates[ps.r][ps.c] === 0 && this.jam[ps.r][ps.c] === 0) {
            const col = ps.special === 'rainbow' ? -1 : Math.floor(Math.random() * this.numColors);
            this.grid[ps.r][ps.c] = this._makeCandy(col, ps.special, ps.r, ps.c);
          }
        }
      }

      // Guarantee at least one valid move
      if (!this._findValidMove()) {
        this.shuffleBoard(false);
      }
    }

    _inBounds(r, c) {
      return r >= 0 && r < this.rows && c >= 0 && c < this.cols;
    }

    _sameColor(r, c, color) {
      const it = this.grid[r] && this.grid[r][c];
      return it && it.special !== 'rainbow' && it.color === color;
    }

    _canSwapCell(r, c) {
      if (!this._inBounds(r, c) || !this.mask[r][c]) return false;
      if (this.crates[r][c] > 0 || this.jam[r][c] > 0) return false;
      if (this.locks[r][c] > 0) return false;
      return !!this.grid[r][c];
    }

    // ---------------- Input Handling ----------------
    _bindEvents() {
      const getCell = (clientX, clientY) => {
        const rect = this.canvas.getBoundingClientRect();
        const x = clientX - rect.left;
        const y = clientY - rect.top;
        const c = Math.floor((x - this.boardX) / this.cellSize);
        const r = Math.floor((y - this.boardY) / this.cellSize);
        if (!this._inBounds(r, c) || !this.mask[r][c]) return null;
        return { r, c, x, y };
      };

      const onDown = (e) => {
        if (this.paused) return;
        global.MatewereAudio && global.MatewereAudio.unlock();
        if (this.state !== 'idle') return;
        const pt = e.touches ? e.touches[0] : e;
        const cell = getCell(pt.clientX, pt.clientY);
        if (!cell) {
          this.selected = null;
          return;
        }
        e.preventDefault();
        this.idleTimer = 0;
        this.hintPair = null;

        // Booster active modes
        if (this.activeBooster === 'hammer') {
          this._useHammer(cell.r, cell.c);
          return;
        }
        if (this.activeBooster === 'rainbow') {
          this._useRainbowBooster(cell.r, cell.c);
          return;
        }

        this.dragStart = { x: cell.x, y: cell.y };
        this.dragCell = { r: cell.r, c: cell.c };

        if (!this._canSwapCell(cell.r, cell.c)) {
          global.MatewereAudio && global.MatewereAudio.invalid();
          this.selected = null;
          return;
        }

        if (this.selected) {
          const dr = Math.abs(this.selected.r - cell.r);
          const dc = Math.abs(this.selected.c - cell.c);
          if (dr + dc === 1) {
            this._attemptSwap(this.selected.r, this.selected.c, cell.r, cell.c);
            this.selected = null;
            this.dragCell = null;
            return;
          } else if (dr === 0 && dc === 0) {
            this.selected = null;
            return;
          }
        }
        this.selected = { r: cell.r, c: cell.c };
        global.MatewereAudio && global.MatewereAudio.select();
      };

      const onMove = (e) => {
        if (!this.dragStart || !this.dragCell || this.state !== 'idle' || this.paused) return;
        const pt = e.touches ? e.touches[0] : e;
        const rect = this.canvas.getBoundingClientRect();
        const x = pt.clientX - rect.left;
        const y = pt.clientY - rect.top;
        const dx = x - this.dragStart.x;
        const dy = y - this.dragStart.y;
        const threshold = Math.max(14, this.cellSize * 0.28);
        if (Math.hypot(dx, dy) >= threshold) {
          let tr = this.dragCell.r;
          let tc = this.dragCell.c;
          if (Math.abs(dx) > Math.abs(dy)) tc += dx > 0 ? 1 : -1;
          else tr += dy > 0 ? 1 : -1;
          const sr = this.dragCell.r;
          const sc = this.dragCell.c;
          this.dragStart = null;
          this.dragCell = null;
          this.selected = null;
          if (this._canSwapCell(sr, sc) && this._canSwapCell(tr, tc)) {
            this._attemptSwap(sr, sc, tr, tc);
          } else {
            global.MatewereAudio && global.MatewereAudio.invalid();
          }
        }
      };

      const onUp = () => {
        this.dragStart = null;
        this.dragCell = null;
      };

      this.canvas.addEventListener('pointerdown', onDown, { passive: false });
      window.addEventListener('pointermove', onMove, { passive: true });
      window.addEventListener('pointerup', onUp, { passive: true });
      window.addEventListener('pointercancel', onUp, { passive: true });
      this._cleanupListeners = () => {
        this.canvas.removeEventListener('pointerdown', onDown);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
      };
    }

    destroy() {
      this.stop();
      if (this._cleanupListeners) this._cleanupListeners();
    }

    // ---------------- Boosters ----------------
    _useHammer(r, c) {
      if (this.crates[r][c] > 0) {
        this.crates[r][c]--;
        this._burstParticles(c + 0.5, r + 0.5, '#c68642', 14);
        global.MatewereAudio && global.MatewereAudio.frostBreak();
      } else if (this.jam[r][c] > 0) {
        this.jam[r][c] = 0;
        this._burstParticles(c + 0.5, r + 0.5, '#5a1e47', 14);
        global.MatewereAudio && global.MatewereAudio.frostBreak();
      } else if (this.locks[r][c] > 0) {
        this.locks[r][c] = 0;
        this._burstParticles(c + 0.5, r + 0.5, '#ff85c0', 14);
        global.MatewereAudio && global.MatewereAudio.frostBreak();
      } else if (this.grid[r][c]) {
        this.activeBooster = null;
        if (this.cb.onBoosterUsed) this.cb.onBoosterUsed('hammer');
        global.MatewereAudio && global.MatewereAudio.booster();
        this._addRing(c + 0.5, r + 0.5, '#ffd166', 1.2);
        this.shakeMag = Math.max(this.shakeMag, 5);
        this._addScore(120, c + 0.5, r + 0.5, 'SMASH!');
        this.combo = 1;
        this.jamClearedThisMove = false;
        this._triggerClearSet([{ r, c }], []);
        return;
      } else {
        return;
      }
      this.activeBooster = null;
      if (this.cb.onBoosterUsed) this.cb.onBoosterUsed('hammer');
      global.MatewereAudio && global.MatewereAudio.booster();
      this._addRing(c + 0.5, r + 0.5, '#ffd166', 1.2);
      this.shakeMag = Math.max(this.shakeMag, 5);
      this._addScore(120, c + 0.5, r + 0.5);
      this._syncObstacleGoals();
      this._emitHud();
      this._startFalling();
    }

    _useRainbowBooster(r, c) {
      if (!this.grid[r][c] || this.crates[r][c] > 0 || this.jam[r][c] > 0) return;
      this.grid[r][c].special = 'rainbow';
      this.grid[r][c].color = -1;
      this.grid[r][c].bounceT = 1;
      this.locks[r][c] = 0;
      this.activeBooster = null;
      this.specialsMade++;
      if (this.cb.onBoosterUsed) this.cb.onBoosterUsed('rainbow');
      global.MatewereAudio && global.MatewereAudio.rainbow();
      this._addRing(c + 0.5, r + 0.5, '#ffffff', 1.6);
      this._burstParticles(c + 0.5, r + 0.5, '#ffd166', 18);
      this._spawnPopup(c + 0.5, r + 0.5, 'RAINBOW!', '#ff6b6b', 1.15);
      this._emitHud();
    }

    // ---------------- Swap & Match Logic ----------------
    _attemptSwap(r1, c1, r2, c2) {
      if (!this._canSwapCell(r1, c1) || !this._canSwapCell(r2, c2)) return;
      global.MatewereAudio && global.MatewereAudio.swap();
      const freeSwap = this.activeBooster === 'swap';
      this.swapAnim = {
        r1, c1, r2, c2,
        t: 0, dur: 0.16,
        freeSwap,
        reverting: false
      };
      this.state = 'swapping';
    }

    _doGridSwap(r1, c1, r2, c2) {
      const tmp = this.grid[r1][c1];
      this.grid[r1][c1] = this.grid[r2][c2];
      this.grid[r2][c2] = tmp;
      if (this.grid[r1][c1]) { this.grid[r1][c1].x = c1; this.grid[r1][c1].y = r1; }
      if (this.grid[r2][c2]) { this.grid[r2][c2].x = c2; this.grid[r2][c2].y = r2; }
    }

    _evaluateSwap(r1, c1, r2, c2, freeSwap) {
      this._doGridSwap(r1, c1, r2, c2);
      const a = this.grid[r1][c1];
      const b = this.grid[r2][c2];

      // Check special + special / rainbow combo
      const isSpecialCombo =
        (a && b) &&
        ((a.special === 'rainbow' || b.special === 'rainbow') ||
          (a.special && b.special));

      if (isSpecialCombo) {
        this.movesLeft = Math.max(0, this.movesLeft - 1);
        this.movesMade++;
        this.combo = 1;
        this.jamClearedThisMove = false;
        this._executeSpecialCombo(r1, c1, r2, c2);
        return;
      }

      const matches = this._findMatches();
      if (matches.groups.length > 0) {
        this.movesLeft = Math.max(0, this.movesLeft - 1);
        this.movesMade++;
        this.combo = 1;
        this.jamClearedThisMove = false;
        if (freeSwap) {
          this.activeBooster = null;
          if (this.cb.onBoosterUsed) this.cb.onBoosterUsed('swap');
        }
        this._resolveMatches(matches, { r1, c1, r2, c2 });
      } else if (freeSwap) {
        // Free swap succeeds even without a match!
        this.activeBooster = null;
        if (this.cb.onBoosterUsed) this.cb.onBoosterUsed('swap');
        global.MatewereAudio && global.MatewereAudio.booster();
        this._spawnPopup((c1 + c2 + 1) / 2, (r1 + r2 + 1) / 2, 'SWAPPED!', '#3b82f6', 1.0);
        this.state = 'idle';
        this._emitHud();
      } else {
        // Revert invalid swap
        this._doGridSwap(r1, c1, r2, c2);
        global.MatewereAudio && global.MatewereAudio.invalid();
        this.swapAnim = {
          r1, c1, r2, c2,
          t: 0, dur: 0.16,
          reverting: true
        };
        this.state = 'reverting';
      }
    }

    _executeSpecialCombo(r1, c1, r2, c2) {
      const a = this.grid[r1][c1];
      const b = this.grid[r2][c2];
      const sa = a.special;
      const sb = b.special;
      const clearSet = new Map();
      const key = (r, c) => `${r},${c}`;
      const addCell = (r, c) => {
        if (this._inBounds(r, c) && this.mask[r][c]) clearSet.set(key(r, c), { r, c });
      };
      addCell(r1, c1);
      addCell(r2, c2);

      const cx = (c1 + c2 + 1) / 2;
      const cy = (r1 + r2 + 1) / 2;

      if (sa === 'rainbow' && sb === 'rainbow') {
        // SUPER CRUSH: Clears entire board!
        for (let r = 0; r < this.rows; r++) {
          for (let c = 0; c < this.cols; c++) addCell(r, c);
        }
        this._addScore(1200, cx, cy, 'MATEWERE CRUSH!');
        this.shakeMag = 14;
        this.flashAlpha = 0.7;
        global.MatewereAudio && global.MatewereAudio.rainbow();
        this._addRing(cx, cy, '#ffffff', 5.5);
        this._emitBanner('SUPER CRUSH!');
      } else if (sa === 'rainbow' || sb === 'rainbow') {
        const other = sa === 'rainbow' ? b : a;
        const rainbowPos = sa === 'rainbow' ? { r: r1, c: c1 } : { r: r2, c: c2 };
        const targetColor = other.color >= 0 ? other.color : this._mostCommonColor();
        const convertTo = other.special && other.special !== 'rainbow' ? other.special : null;

        global.MatewereAudio && global.MatewereAudio.rainbow();
        this.shakeMag = 9;
        this.flashAlpha = 0.4;

        for (let r = 0; r < this.rows; r++) {
          for (let c = 0; c < this.cols; c++) {
            const it = this.grid[r][c];
            if (it && it.color === targetColor) {
              this._addArc(rainbowPos.c + 0.5, rainbowPos.r + 0.5, c + 0.5, r + 0.5, CANDY_COLORS[targetColor] || '#fff');
              if (convertTo === 'wrapped') {
                it.special = 'wrapped';
              } else if (convertTo === 'striped-h' || convertTo === 'striped-v') {
                it.special = Math.random() > 0.5 ? 'striped-h' : 'striped-v';
              }
              addCell(r, c);
            }
          }
        }
        this._addScore(convertTo ? 700 : 400, cx, cy, convertTo ? 'MEGA RAINBOW!' : 'RAINBOW ZAP!');
        this._emitBanner(convertTo ? 'MEGA ZAP!' : 'DIVINE!');
      } else if (sa === 'wrapped' && sb === 'wrapped') {
        // 5x5 Giant explosion
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) addCell(r2 + dr, c2 + dc);
        }
        this._addScore(600, cx, cy, 'MEGA BOOM!');
        this.shakeMag = 12;
        this.flashAlpha = 0.45;
        global.MatewereAudio && global.MatewereAudio.wrapped();
        this._addRing(cx, cy, '#ffaa00', 3.4);
        this._emitBanner('MEGA BOOM!');
      } else if (
        (sa === 'wrapped' && (sb === 'striped-h' || sb === 'striped-v')) ||
        (sb === 'wrapped' && (sa === 'striped-h' || sa === 'striped-v'))
      ) {
        // 3 rows x 3 cols giant cross blast!
        for (let d = -1; d <= 1; d++) {
          for (let c = 0; c < this.cols; c++) addCell(r2 + d, c);
          for (let r = 0; r < this.rows; r++) addCell(r, c2 + d);
          if (this._inBounds(r2 + d, 0)) this._addBeam(0, r2 + d + 0.5, this.cols, r2 + d + 0.5, '#ffd166');
          if (this._inBounds(0, c2 + d)) this._addBeam(c2 + d + 0.5, 0, c2 + d + 0.5, this.rows, '#ffd166');
        }
        this._addScore(550, cx, cy, 'GIANT CROSS!');
        this.shakeMag = 11;
        this.flashAlpha = 0.4;
        global.MatewereAudio && global.MatewereAudio.striped();
        global.MatewereAudio && global.MatewereAudio.wrapped();
        this._emitBanner('CROSS BLAST!');
      } else {
        // Striped + Striped = full row + full col cross
        for (let c = 0; c < this.cols; c++) addCell(r2, c);
        for (let r = 0; r < this.rows; r++) addCell(r, c2);
        this._addBeam(0, r2 + 0.5, this.cols, r2 + 0.5, '#7cc4ff');
        this._addBeam(c2 + 0.5, 0, c2 + 0.5, this.rows, '#ff8a95');
        this._addScore(350, cx, cy, 'CROSS!');
        this.shakeMag = 8;
        global.MatewereAudio && global.MatewereAudio.striped();
      }

      this._triggerClearSet(Array.from(clearSet.values()), []);
    }

    _mostCommonColor() {
      const counts = Array(this.numColors).fill(0);
      for (let r = 0; r < this.rows; r++) {
        for (let c = 0; c < this.cols; c++) {
          const it = this.grid[r][c];
          if (it && it.color >= 0 && it.color < this.numColors) counts[it.color]++;
        }
      }
      let best = 0;
      for (let i = 1; i < counts.length; i++) if (counts[i] > counts[best]) best = i;
      return best;
    }

    // Detects horizontal & vertical runs and merges overlapping same-color runs (T / L shapes)
    _findMatches() {
      const hRuns = [];
      const vRuns = [];

      // Horizontal runs
      for (let r = 0; r < this.rows; r++) {
        let c = 0;
        while (c < this.cols) {
          const it = this.grid[r][c];
          if (!it || it.special === 'rainbow' || it.color < 0) { c++; continue; }
          let end = c + 1;
          while (end < this.cols && this._sameColor(r, end, it.color)) end++;
          if (end - c >= 3) {
            const cells = [];
            for (let k = c; k < end; k++) cells.push({ r, c: k });
            hRuns.push({ color: it.color, dir: 'h', cells });
          }
          c = end;
        }
      }

      // Vertical runs
      for (let c = 0; c < this.cols; c++) {
        let r = 0;
        while (r < this.rows) {
          const it = this.grid[r][c];
          if (!it || it.special === 'rainbow' || it.color < 0) { r++; continue; }
          let end = r + 1;
          while (end < this.rows && this._sameColor(end, c, it.color)) end++;
          if (end - r >= 3) {
            const cells = [];
            for (let k = r; k < end; k++) cells.push({ r: k, c });
            vRuns.push({ color: it.color, dir: 'v', cells });
          }
          r = end;
        }
      }

      const allRuns = [...hRuns, ...vRuns];
      if (!allRuns.length) return { groups: [] };

      // Merge intersecting same-color runs into groups
      const used = Array(allRuns.length).fill(false);
      const groups = [];
      for (let i = 0; i < allRuns.length; i++) {
        if (used[i]) continue;
        used[i] = true;
        const queue = [allRuns[i]];
        const cellMap = new Map();
        let hasH = false;
        let hasV = false;
        let maxRun = 0;

        while (queue.length) {
          const run = queue.shift();
          if (run.dir === 'h') hasH = true;
          else hasV = true;
          maxRun = Math.max(maxRun, run.cells.length);
          for (const pt of run.cells) cellMap.set(`${pt.r},${pt.c}`, pt);

          for (let j = 0; j < allRuns.length; j++) {
            if (used[j] || allRuns[j].color !== run.color) continue;
            const overlaps = allRuns[j].cells.some(pt => cellMap.has(`${pt.r},${pt.c}`));
            if (overlaps) {
              used[j] = true;
              queue.push(allRuns[j]);
            }
          }
        }

        groups.push({
          color: allRuns[i].color,
          cells: Array.from(cellMap.values()),
          hasH,
          hasV,
          maxRun
        });
      }
      return { groups };
    }

    _resolveMatches(matchResult, preferredSwap) {
      const clearMap = new Map();
      const spawns = [];
      const key = (r, c) => `${r},${c}`;
      const mult = 1 + (this.combo - 1) * 0.45;
      let totalMatchCells = 0;

      for (const g of matchResult.groups) {
        totalMatchCells += g.cells.length;
        this.matchesCount++;

        // Choose spawn position (prefer player's swapped cell if inside group)
        let anchor = g.cells[Math.floor(g.cells.length / 2)];
        if (preferredSwap) {
          const found = g.cells.find(
            pt => (pt.r === preferredSwap.r1 && pt.c === preferredSwap.c1) ||
                  (pt.r === preferredSwap.r2 && pt.c === preferredSwap.c2)
          );
          if (found) anchor = found;
        }

        // Exact user scoring rules!
        let basePts = 60;
        let spawnSpecial = null;
        if (g.maxRun >= 5) {
          basePts = 250;
          spawnSpecial = 'rainbow';
        } else if (g.hasH && g.hasV && g.cells.length >= 5) {
          basePts = 200;
          spawnSpecial = 'wrapped';
        } else if (g.maxRun === 4) {
          basePts = 120;
          spawnSpecial = g.hasH ? 'striped-v' : 'striped-h';
        }

        const pts = Math.round(basePts * mult);
        this._addScore(pts, anchor.c + 0.5, anchor.r + 0.5);

        if (spawnSpecial) {
          this.specialsMade++;
          spawns.push({
            r: anchor.r,
            c: anchor.c,
            color: spawnSpecial === 'rainbow' ? -1 : g.color,
            special: spawnSpecial
          });
          if (spawnSpecial === 'rainbow') {
            this._incrementGoal('rainbow', 1);
          } else if (spawnSpecial === 'striped-h' || spawnSpecial === 'striped-v') {
            this._incrementGoal('striped', 1);
          }
        }

        for (const pt of g.cells) {
          clearMap.set(key(pt.r, pt.c), pt);
        }
      }

      global.MatewereAudio && global.MatewereAudio.match(this.combo, totalMatchCells);

      if (this.combo >= 2 && this.combo < PRAISE_WORDS.length) {
        this._emitBanner(PRAISE_WORDS[this.combo]);
      } else if (this.combo >= PRAISE_WORDS.length) {
        this._emitBanner('MATEWERE!');
      }
      this.maxCombo = Math.max(this.maxCombo, this.combo);

      this._triggerClearSet(Array.from(clearMap.values()), spawns);
    }

    _triggerClearSet(initialCells, spawns) {
      const queue = [...initialCells];
      const visited = new Set();
      const toClear = [];
      const key = (r, c) => `${r},${c}`;
      const adjacentDamaged = new Set();

      while (queue.length) {
        const { r, c } = queue.shift();
        const k = key(r, c);
        if (visited.has(k) || !this._inBounds(r, c) || !this.mask[r][c]) continue;
        visited.add(k);
        toClear.push({ r, c });

        // Damage adjacent crates/jam from normal clears
        const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
        for (const [dr, dc] of dirs) {
          const nr = r + dr, nc = c + dc;
          if (this._inBounds(nr, nc) && (this.crates[nr][nc] > 0 || this.jam[nr][nc] > 0)) {
            adjacentDamaged.add(key(nr, nc));
          }
        }

        const it = this.grid[r][c];
        if (!it) continue;

        // Chain-detonate special candies caught in blast!
        if (it.special === 'striped-h' && !this.locks[r][c]) {
          this._addBeam(0, r + 0.5, this.cols, r + 0.5, CANDY_COLORS[it.color] || '#ffd166');
          global.MatewereAudio && global.MatewereAudio.striped();
          this.shakeMag = Math.max(this.shakeMag, 6);
          for (let cc = 0; cc < this.cols; cc++) queue.push({ r, c: cc });
        } else if (it.special === 'striped-v' && !this.locks[r][c]) {
          this._addBeam(c + 0.5, 0, c + 0.5, this.rows, CANDY_COLORS[it.color] || '#ffd166');
          global.MatewereAudio && global.MatewereAudio.striped();
          this.shakeMag = Math.max(this.shakeMag, 6);
          for (let rr = 0; rr < this.rows; rr++) queue.push({ r: rr, c });
        } else if (it.special === 'wrapped' && !this.locks[r][c]) {
          this._addRing(c + 0.5, r + 0.5, CANDY_COLORS[it.color] || '#ffaa00', 2.2);
          global.MatewereAudio && global.MatewereAudio.wrapped();
          this.shakeMag = Math.max(this.shakeMag, 8);
          for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) queue.push({ r: r + dr, c: c + dc });
          }
        }
      }

      // Trigger popping visual on affected cells
      const spawnMap = new Set(spawns.map(s => key(s.r, s.c)));
      for (const { r, c } of toClear) {
        const it = this.grid[r][c];
        if (it) {
          it.popping = true;
          it.popProgress = 0;
        }
      }

      this.state = 'resolving';
      this.clearDelay = 0.14;
      this.pendingResolve = () => {
        for (const { r, c } of toClear) {
          if (this.locks[r][c] > 0) {
            this.locks[r][c] = 0;
            this._burstParticles(c + 0.5, r + 0.5, '#ff85c0', 9);
            global.MatewereAudio && global.MatewereAudio.frostBreak();
            if (this.grid[r][c]) {
              this.grid[r][c].popping = false;
              this.grid[r][c].scale = 1;
              this.grid[r][c].alpha = 1;
            }
            continue;
          }
          if (this.crates[r][c] > 0) {
            this.crates[r][c]--;
            this._burstParticles(c + 0.5, r + 0.5, '#c68642', 10);
            global.MatewereAudio && global.MatewereAudio.frostBreak();
            continue;
          }
          if (this.jam[r][c] > 0) {
            this.jam[r][c] = 0;
            this.jamClearedThisMove = true;
            this._burstParticles(c + 0.5, r + 0.5, '#6b2053', 10);
            global.MatewereAudio && global.MatewereAudio.frostBreak();
            continue;
          }
          if (this.frost[r][c] > 0) {
            this.frost[r][c]--;
            this._burstParticles(c + 0.5, r + 0.5, '#bae6fd', 8);
            global.MatewereAudio && global.MatewereAudio.frostBreak();
          }

          const it = this.grid[r][c];
          if (it) {
            const pColor = it.color >= 0 ? CANDY_COLORS[it.color] : '#ffd166';
            this._burstParticles(c + 0.5, r + 0.5, pColor, this.perfMode ? 5 : 9);
            if (it.color >= 0) this._incrementGoal('candy', 1, it.color);
            if (!spawnMap.has(key(r, c))) {
              this.grid[r][c] = null;
            }
          }
        }

        // Award crisp blast bonus for extra chain-cleared candies beyond direct 3-match
        if (toClear.length > 3) {
          const extra = Math.min(20, toClear.length - 3);
          this.score += extra * 25;
          this.starsEarned = this._computeStars();
          for (const g of this.goals) {
            if (g.kind === 'score') g.current = Math.min(g.target, this.score);
          }
        }

        // Apply adjacent obstacle damage
        for (const k of adjacentDamaged) {
          if (visited.has(k)) continue;
          const [rr, cc] = k.split(',').map(Number);
          if (this.crates[rr][cc] > 0) {
            this.crates[rr][cc]--;
            this._burstParticles(cc + 0.5, rr + 0.5, '#c68642', 8);
            global.MatewereAudio && global.MatewereAudio.frostBreak();
          } else if (this.jam[rr][cc] > 0) {
            this.jam[rr][cc] = 0;
            this.jamClearedThisMove = true;
            this._burstParticles(cc + 0.5, rr + 0.5, '#6b2053', 8);
            global.MatewereAudio && global.MatewereAudio.frostBreak();
          }
        }

        // Spawn newly earned special candies!
        for (const sp of spawns) {
          const newCandy = this._makeCandy(sp.color, sp.special, sp.r, sp.c);
          newCandy.bounceT = 1.0;
          this.grid[sp.r][sp.c] = newCandy;
          this._addRing(sp.c + 0.5, sp.r + 0.5, '#ffffff', 1.1);
        }

        this._syncObstacleGoals();
        this._emitHud();
        this._startFalling();
      };
    }

    _startFalling() {
      let moved = false;
      // Straight gravity per column
      for (let c = 0; c < this.cols; c++) {
        let writeRow = this.rows - 1;
        for (let r = this.rows - 1; r >= 0; r--) {
          if (!this.mask[r][c] || this.crates[r][c] > 0 || this.jam[r][c] > 0) {
            writeRow = r - 1;
            continue;
          }
          if (this.grid[r][c]) {
            while (writeRow > r && (!this.mask[writeRow][c] || this.crates[writeRow][c] > 0 || this.jam[writeRow][c] > 0 || this.grid[writeRow][c] !== null)) {
              writeRow--;
            }
            if (writeRow > r && !this.locks[r][c]) {
              const candy = this.grid[r][c];
              this.grid[writeRow][c] = candy;
              this.grid[r][c] = null;
              candy.targetY = writeRow;
              candy.vy = 0;
              moved = true;
              writeRow--;
            } else {
              writeRow = r - 1;
            }
          }
        }
      }

      // Diagonal slide fill under crates/holes so no dead empty voids remain!
      for (let pass = 0; pass < 3; pass++) {
        for (let r = this.rows - 1; r > 0; r--) {
          for (let c = 0; c < this.cols; c++) {
            if (!this.mask[r][c] || this.crates[r][c] > 0 || this.jam[r][c] > 0 || this.grid[r][c]) continue;
            const diagOpts = c % 2 === 0 ? [c - 1, c + 1] : [c + 1, c - 1];
            for (const dc of diagOpts) {
              if (this._inBounds(r - 1, dc) && this.grid[r - 1][dc] && !this.locks[r - 1][dc] && this.crates[r - 1][dc] === 0 && this.jam[r - 1][dc] === 0) {
                const candy = this.grid[r - 1][dc];
                this.grid[r][c] = candy;
                this.grid[r - 1][dc] = null;
                candy.x = dc;
                candy.y = r - 1;
                candy.targetY = r;
                candy.vy = 0;
                moved = true;
                break;
              }
            }
          }
        }
      }

      // Spawn fresh candies at top of playable empty cells
      for (let c = 0; c < this.cols; c++) {
        let spawnOffset = 1;
        for (let r = this.rows - 1; r >= 0; r--) {
          if (this.mask[r][c] && this.crates[r][c] === 0 && this.jam[r][c] === 0 && !this.grid[r][c]) {
            const color = Math.floor(Math.random() * this.numColors);
            const candy = this._makeCandy(color, null, -spawnOffset * 0.95, c);
            candy.targetY = r;
            candy.vy = 0;
            this.grid[r][c] = candy;
            spawnOffset++;
            moved = true;
          }
        }
      }

      if (moved) {
        this.state = 'falling';
      } else {
        this._afterFall();
      }
    }

    _afterFall() {
      // Check cascade matches
      const matches = this._findMatches();
      if (matches.groups.length > 0) {
        this.combo++;
        this._resolveMatches(matches, null);
        return;
      }

      // Spread berry jam once per move if any existed and none was cleared
      if (this.movesMade > 0 && !this.jamClearedThisMove) {
        const jamCells = [];
        for (let r = 0; r < this.rows; r++) {
          for (let c = 0; c < this.cols; c++) if (this.jam[r][c] > 0) jamCells.push({ r, c });
        }
        if (jamCells.length > 0) {
          const candidates = [];
          const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
          for (const j of jamCells) {
            for (const [dr, dc] of dirs) {
              const nr = j.r + dr, nc = j.c + dc;
              if (this._inBounds(nr, nc) && this.mask[nr][nc] && this.jam[nr][nc] === 0 && this.crates[nr][nc] === 0 && this.locks[nr][nc] === 0 && this.grid[nr][nc] && !this.grid[nr][nc].special) {
                candidates.push({ r: nr, c: nc });
              }
            }
          }
          if (candidates.length > 0) {
            const pick = candidates[Math.floor(Math.random() * candidates.length)];
            this.jam[pick.r][pick.c] = 1;
            this.grid[pick.r][pick.c] = null;
            this._burstParticles(pick.c + 0.5, pick.r + 0.5, '#6b2053', 10);
            this._syncObstacleGoals();
          }
        }
      }
      this.jamClearedThisMove = true;
      this.combo = 0;

      // Check victory condition!
      if (this._areAllGoalsMet()) {
        if (this.movesLeft > 0 && this.state !== 'bonus') {
          this.state = 'bonus';
          this.bonusTimer = 0.25;
          this._emitBanner('BONUS!');
          return;
        }
        this._finishWin();
        return;
      }

      // Check out of moves
      if (this.movesLeft <= 0) {
        this.state = 'lost';
        global.MatewereAudio && global.MatewereAudio.lose();
        this._emitHud();
        if (this.cb.onLose) this.cb.onLose({ score: this.score, goals: this.goals });
        return;
      }

      // Ensure at least one valid move exists
      if (!this._findValidMove()) {
        this.shuffleBoard(true);
      }

      this.state = 'idle';
      this.idleTimer = 0;
      this._emitHud();
    }

    _finishWin() {
      this.state = 'won';
      this.starsEarned = Math.max(1, this._computeStars());
      global.MatewereAudio && global.MatewereAudio.win();
      this._emitHud();
      if (this.cb.onWin) {
        this.cb.onWin({
          score: this.score,
          stars: this.starsEarned,
          levelId: this.level.id,
          rewardCoins: this.level.rewardCoins,
          statsDelta: {
            matches: this.matchesCount,
            maxCombo: this.maxCombo,
            specialsMade: this.specialsMade
          }
        });
      }
    }

    _areAllGoalsMet() {
      return this.goals.every(g => g.current >= g.target);
    }

    _incrementGoal(kind, amount, color) {
      for (const g of this.goals) {
        if (g.kind === kind && (kind !== 'candy' || g.color === color)) {
          g.current = Math.min(g.target, g.current + amount);
        }
      }
    }

    _syncObstacleGoals() {
      const fLeft = this.frost.flat().filter(v => v > 0).length;
      const lLeft = this.locks.flat().filter(v => v > 0).length;
      const cLeft = this.crates.flat().filter(v => v > 0).length;
      const jLeft = this.jam.flat().filter(v => v > 0).length;
      for (const g of this.goals) {
        if (g.kind === 'score') g.current = Math.min(g.target, this.score);
        else if (g.kind === 'frost') g.current = Math.max(0, g.target - fLeft);
        else if (g.kind === 'lock') g.current = Math.max(0, g.target - lLeft);
        else if (g.kind === 'crate') g.current = Math.max(0, g.target - cLeft);
        else if (g.kind === 'jam') g.current = Math.max(0, g.target - jLeft);
      }
    }

    _computeStars() {
      const [s1, s2, s3] = this.level.stars;
      if (this.score >= s3) return 3;
      if (this.score >= s2) return 2;
      if (this.score >= s1) return 1;
      return 0;
    }

    _addScore(pts, gx, gy, label) {
      this.score += pts;
      this.starsEarned = this._computeStars();
      for (const g of this.goals) {
        if (g.kind === 'score') g.current = Math.min(g.target, this.score);
      }
      this._spawnPopup(gx, gy, label ? `${label} +${pts}` : `+${pts}`, '#fff', pts >= 200 ? 1.2 : 1.0);
    }

    _findValidMove() {
      for (let r = 0; r < this.rows; r++) {
        for (let c = 0; c < this.cols; c++) {
          if (!this._canSwapCell(r, c)) continue;
          const neighbors = [[r, c + 1], [r + 1, c]];
          for (const [nr, nc] of neighbors) {
            if (!this._canSwapCell(nr, nc)) continue;
            const a = this.grid[r][c];
            const b = this.grid[nr][nc];
            if (a.special === 'rainbow' || b.special === 'rainbow' || (a.special && b.special)) {
              return [{ r, c }, { r: nr, c: nc }];
            }
            this._doGridSwap(r, c, nr, nc);
            const has = this._findMatches().groups.length > 0;
            this._doGridSwap(r, c, nr, nc);
            if (has) return [{ r, c }, { r: nr, c: nc }];
          }
        }
      }
      return null;
    }

    shuffleBoard(announce = true) {
      const movable = [];
      for (let r = 0; r < this.rows; r++) {
        for (let c = 0; c < this.cols; c++) {
          if (this._canSwapCell(r, c) && !this.grid[r][c].special) {
            movable.push({ r, c, candy: this.grid[r][c] });
          }
        }
      }
      for (let attempt = 0; attempt < 15; attempt++) {
        for (let i = movable.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          const tmpC = movable[i].candy.color;
          movable[i].candy.color = movable[j].candy.color;
          movable[j].candy.color = tmpC;
        }
        if (this._findMatches().groups.length === 0 && this._findValidMove()) break;
      }
      if (announce) {
        this._spawnPopup(this.cols / 2, this.rows / 2, 'SHUFFLE!', '#38bdf8', 1.25);
        global.MatewereAudio && global.MatewereAudio.booster();
      }
      this.hintPair = null;
      this.idleTimer = 0;
    }

    // ---------------- Effects ----------------
    _burstParticles(gx, gy, color, count) {
      const cap = this.perfMode ? 36 : 95;
      if (this.particles.length > cap) return;
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
        const spd = 1.8 + Math.random() * 4.2;
        this.particles.push({
          x: gx, y: gy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 1.2,
          size: 0.08 + Math.random() * 0.12,
          color: i % 3 === 0 ? '#ffffff' : color,
          life: 0,
          maxLife: 0.35 + Math.random() * 0.3
        });
      }
    }

    _addBeam(x1, y1, x2, y2, color) {
      this.beams.push({ x1, y1, x2, y2, color, life: 0, maxLife: 0.28 });
    }

    _addRing(gx, gy, color, maxR) {
      this.rings.push({ x: gx, y: gy, color, maxR, life: 0, maxLife: 0.34 });
    }

    _addArc(x1, y1, x2, y2, color) {
      this.arcs.push({ x1, y1, x2, y2, color, life: 0, maxLife: 0.36 });
    }

    _spawnPopup(gx, gy, text, color, scale = 1) {
      if (this.popups.length > 14) this.popups.shift();
      this.popups.push({ x: gx, y: gy, text, color, scale, life: 0, maxLife: 0.85 });
    }

    _emitBanner(word) {
      if (this.cb.onBanner) this.cb.onBanner(word);
    }

    _emitHud() {
      if (this.cb.onHud) {
        this.cb.onHud({
          score: this.score,
          movesLeft: this.movesLeft,
          goals: this.goals.map(g => ({ ...g })),
          starsEarned: this.starsEarned,
          starTargets: this.level ? this.level.stars : [1000, 1500, 2000],
          combo: this.combo,
          activeBooster: this.activeBooster
        });
      }
    }

    // ---------------- Game Loop ----------------
    _loop(ts) {
      if (!this.running) return;
      const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
      this.lastTs = ts;
      if (!this.paused) {
        this._update(dt);
      }
      this._render();
      this.rafId = requestAnimationFrame(t => this._loop(t));
    }

    _update(dt) {
      this.animTime += dt;
      if (this.shakeMag > 0) this.shakeMag = Math.max(0, this.shakeMag - dt * 36);
      if (this.flashAlpha > 0) this.flashAlpha = Math.max(0, this.flashAlpha - dt * 2.2);

      // Idle hint timer
      if (this.state === 'idle' && !this.activeBooster) {
        this.idleTimer += dt;
        if (this.idleTimer >= 4.5 && !this.hintPair) {
          this.hintPair = this._findValidMove();
        }
      }

      // Swap animation
      if ((this.state === 'swapping' || this.state === 'reverting') && this.swapAnim) {
        const s = this.swapAnim;
        s.t += dt;
        const p = Math.min(1, s.t / s.dur);
        const e = easeInOutQuad(p);
        const a = this.grid[s.r1][s.c1];
        const b = this.grid[s.r2][s.c2];
        if (s.reverting) {
          const rev = p < 0.5 ? p * 2 : 2 - p * 2;
          if (a) { a.x = s.c1 + (s.c2 - s.c1) * rev * 0.55; a.y = s.r1 + (s.r2 - s.r1) * rev * 0.55; }
          if (b) { b.x = s.c2 + (s.c1 - s.c2) * rev * 0.55; b.y = s.r2 + (s.r1 - s.r2) * rev * 0.55; }
          if (p >= 1) {
            this._snapAllPositions();
            this.swapAnim = null;
            this.state = 'idle';
          }
        } else {
          if (a) { a.x = s.c1 + (s.c2 - s.c1) * e; a.y = s.r1 + (s.r2 - s.r1) * e; }
          if (b) { b.x = s.c2 + (s.c1 - s.c2) * e; b.y = s.r2 + (s.r1 - s.r2) * e; }
          if (p >= 1) {
            this.swapAnim = null;
            this._evaluateSwap(s.r1, s.c1, s.r2, s.c2, s.freeSwap);
          }
        }
      }

      // Resolving clear animation
      if (this.state === 'resolving') {
        this.clearDelay -= dt;
        for (let r = 0; r < this.rows; r++) {
          for (let c = 0; c < this.cols; c++) {
            const it = this.grid[r][c];
            if (it && it.popping) {
              it.popProgress = Math.min(1, it.popProgress + dt / 0.14);
              it.scale = it.popProgress < 0.3 ? 1 + it.popProgress * 0.65 : Math.max(0.01, 1.2 - (it.popProgress - 0.3) * 1.7);
              it.alpha = Math.max(0, 1 - it.popProgress * 1.1);
            }
          }
        }
        if (this.clearDelay <= 0 && this.pendingResolve) {
          const fn = this.pendingResolve;
          this.pendingResolve = null;
          fn();
        }
      }

      // Falling physics with squash-and-stretch settle
      if (this.state === 'falling') {
        let anyMoving = false;
        const grav = 38;
        for (let r = 0; r < this.rows; r++) {
          for (let c = 0; c < this.cols; c++) {
            const it = this.grid[r][c];
            if (!it) continue;
            // Slide X smoothly for diagonal refills
            if (Math.abs(it.x - c) > 0.01) {
              it.x += (c - it.x) * Math.min(1, dt * 16);
              anyMoving = true;
            } else {
              it.x = c;
            }
            if (it.y < r - 0.001) {
              it.vy = Math.min(26, it.vy + grav * dt);
              it.y += it.vy * dt;
              if (it.y >= r) {
                it.y = r;
                if (it.vy > 7) it.bounceT = 0.7;
                it.vy = 0;
              } else {
                anyMoving = true;
              }
            } else {
              it.y = r;
            }
          }
        }
        if (!anyMoving) {
          global.MatewereAudio && global.MatewereAudio.drop();
          this._afterFall();
        }
      }

      // Bonus finale: convert remaining moves into celebratory blasts!
      if (this.state === 'bonus') {
        this.bonusTimer -= dt;
        if (this.bonusTimer <= 0) {
          if (this.movesLeft > 0) {
            this.movesLeft--;
            // Pick a random normal candy to turn into striped & blast for points!
            const pool = [];
            for (let r = 0; r < this.rows; r++) {
              for (let c = 0; c < this.cols; c++) {
                if (this.grid[r][c] && !this.crates[r][c] && !this.jam[r][c]) pool.push({ r, c });
              }
            }
            if (pool.length) {
              const pick = pool[Math.floor(Math.random() * pool.length)];
              const it = this.grid[pick.r][pick.c];
              const isH = Math.random() > 0.5;
              if (isH) this._addBeam(0, pick.r + 0.5, this.cols, pick.r + 0.5, CANDY_COLORS[it.color] || '#ffd166');
              else this._addBeam(pick.c + 0.5, 0, pick.c + 0.5, this.rows, CANDY_COLORS[it.color] || '#ffd166');
              this._burstParticles(pick.c + 0.5, pick.r + 0.5, '#ffd166', 10);
              this._addScore(250, pick.c + 0.5, pick.r + 0.5, 'BONUS');
              global.MatewereAudio && global.MatewereAudio.striped();
              this.shakeMag = 4;
            }
            this._emitHud();
            this.bonusTimer = 0.22;
          } else {
            this._finishWin();
          }
        }
      }

      // Bounce decay on spawned/landed candies
      for (let r = 0; r < this.rows; r++) {
        for (let c = 0; c < this.cols; c++) {
          const it = this.grid[r][c];
          if (it && it.bounceT > 0) it.bounceT = Math.max(0, it.bounceT - dt * 4.2);
        }
      }

      // Update FX lists
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life += dt;
        p.vy += 9.5 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.life >= p.maxLife) this.particles.splice(i, 1);
      }
      for (let i = this.beams.length - 1; i >= 0; i--) {
        this.beams[i].life += dt;
        if (this.beams[i].life >= this.beams[i].maxLife) this.beams.splice(i, 1);
      }
      for (let i = this.rings.length - 1; i >= 0; i--) {
        this.rings[i].life += dt;
        if (this.rings[i].life >= this.rings[i].maxLife) this.rings.splice(i, 1);
      }
      for (let i = this.arcs.length - 1; i >= 0; i--) {
        this.arcs[i].life += dt;
        if (this.arcs[i].life >= this.arcs[i].maxLife) this.arcs.splice(i, 1);
      }
      for (let i = this.popups.length - 1; i >= 0; i--) {
        const pop = this.popups[i];
        pop.life += dt;
        pop.y -= dt * 1.15;
        if (pop.life >= pop.maxLife) this.popups.splice(i, 1);
      }
    }

    // ---------------- Rendering ----------------
    _render() {
      const ctx = this.ctx;
      ctx.save();
      ctx.scale(this.dpr, this.dpr);
      ctx.clearRect(0, 0, this.width, this.height);

      // Subtle screen shake
      if (this.shakeMag > 0.2) {
        ctx.translate(
          (Math.random() - 0.5) * this.shakeMag,
          (Math.random() - 0.5) * this.shakeMag
        );
      }

      const cs = this.cellSize;
      const bx = this.boardX;
      const by = this.boardY;

      // 1. Draw board tiles & frost base
      for (let r = 0; r < this.rows; r++) {
        for (let c = 0; c < this.cols; c++) {
          if (!this.mask[r][c]) continue;
          const x = bx + c * cs;
          const y = by + r * cs;
          const isEven = (r + c) % 2 === 0;

          this._roundRect(ctx, x + 1.5, y + 1.5, cs - 3, cs - 3, Math.max(5, cs * 0.16));
          ctx.fillStyle = isEven ? 'rgba(255,252,245,0.88)' : 'rgba(230,244,255,0.82)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.65)';
          ctx.lineWidth = 1;
          ctx.stroke();

          // Frost obstacle under candy
          if (this.frost[r][c] > 0) {
            this._drawFrostTile(ctx, x + 2, y + 2, cs - 4, this.frost[r][c]);
          }
        }
      }

      // 2. Highlight selected cell & hint cells
      if (this.selected) {
        const sx = bx + this.selected.c * cs;
        const sy = by + this.selected.r * cs;
        const pulse = 0.5 + 0.5 * Math.sin(this.animTime * 8);
        this._roundRect(ctx, sx + 1.5, sy + 1.5, cs - 3, cs - 3, Math.max(6, cs * 0.18));
        ctx.fillStyle = `rgba(255, 224, 102, ${0.32 + pulse * 0.25})`;
        ctx.fill();
        ctx.strokeStyle = '#ff9f1c';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }

      if (this.hintPair && this.state === 'idle') {
        const pulse = 0.5 + 0.5 * Math.sin(this.animTime * 7);
        for (const pt of this.hintPair) {
          const hx = bx + pt.c * cs;
          const hy = by + pt.r * cs;
          this._roundRect(ctx, hx + 2, hy + 2, cs - 4, cs - 4, Math.max(6, cs * 0.18));
          ctx.strokeStyle = `rgba(255, 255, 255, ${0.45 + pulse * 0.55})`;
          ctx.lineWidth = 3;
          ctx.stroke();
        }
      }

      // 3. Draw candies (clipped neatly inside board vertically so top drops emerge cleanly)
      ctx.save();
      ctx.beginPath();
      ctx.rect(bx - 6, by - 4, this.cols * cs + 12, this.rows * cs + 12);
      ctx.clip();

      for (let r = 0; r < this.rows; r++) {
        for (let c = 0; c < this.cols; c++) {
          if (this.crates[r][c] > 0) {
            this._drawCrate(ctx, bx + c * cs, by + r * cs, cs, this.crates[r][c]);
            continue;
          }
          if (this.jam[r][c] > 0) {
            this._drawJam(ctx, bx + c * cs, by + r * cs, cs);
            continue;
          }
          const it = this.grid[r][c];
          if (!it) continue;

          let sc = it.scale;
          let sx = 1, sy = 1;
          if (it.bounceT > 0) {
            const b = Math.sin(it.bounceT * Math.PI * 2) * it.bounceT * 0.16;
            sx = 1 + b;
            sy = 1 - b;
          }
          if (this.selected && this.selected.r === r && this.selected.c === c) {
            sc *= 1.1 + Math.sin(this.animTime * 9) * 0.04;
          }
          if (this.hintPair && this.hintPair.some(p => p.r === r && p.c === c)) {
            sc *= 1.0 + Math.max(0, Math.sin(this.animTime * 7)) * 0.1;
          }

          const cx = bx + (it.x + 0.5) * cs;
          const cy = by + (it.y + 0.5) * cs;

          ctx.save();
          ctx.globalAlpha = it.alpha;
          ctx.translate(cx, cy);
          ctx.scale(sc * sx, sc * sy);
          this._drawCandy(ctx, it.color, it.special, cs * 0.43);
          ctx.restore();

          // Ribbon lock overlay
          if (this.locks[r][c] > 0) {
            this._drawLock(ctx, bx + c * cs, by + r * cs, cs);
          }
        }
      }
      ctx.restore();

      // 4. Beams, Lightning Arcs, Rings, Particles
      for (const beam of this.beams) {
        const p = beam.life / beam.maxLife;
        ctx.save();
        ctx.globalAlpha = 1 - p;
        ctx.strokeStyle = beam.color;
        ctx.lineWidth = cs * (0.62 - p * 0.45);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(bx + beam.x1 * cs, by + beam.y1 * cs);
        ctx.lineTo(bx + beam.x2 * cs, by + beam.y2 * cs);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = cs * (0.24 - p * 0.18);
        ctx.stroke();
        ctx.restore();
      }

      for (const arc of this.arcs) {
        const p = arc.life / arc.maxLife;
        ctx.save();
        ctx.globalAlpha = 1 - p;
        ctx.strokeStyle = arc.color;
        ctx.lineWidth = 4;
        ctx.beginPath();
        const x1 = bx + arc.x1 * cs, y1 = by + arc.y1 * cs;
        const x2 = bx + arc.x2 * cs, y2 = by + arc.y2 * cs;
        ctx.moveTo(x1, y1);
        const midX = (x1 + x2) / 2 + (Math.random() - 0.5) * 18;
        const midY = (y1 + y2) / 2 + (Math.random() - 0.5) * 18;
        ctx.lineTo(midX, midY);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }

      for (const ring of this.rings) {
        const p = easeOutCubic(ring.life / ring.maxLife);
        ctx.save();
        ctx.globalAlpha = 1 - p;
        ctx.strokeStyle = ring.color;
        ctx.lineWidth = 5 * (1 - p) + 1;
        ctx.beginPath();
        ctx.arc(bx + ring.x * cs, by + ring.y * cs, p * ring.maxR * cs, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      for (const pt of this.particles) {
        const p = pt.life / pt.maxLife;
        ctx.save();
        ctx.globalAlpha = 1 - p;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(bx + pt.x * cs, by + pt.y * cs, pt.size * cs * (1 - p * 0.5), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 5. Floating Score Popups
      for (const pop of this.popups) {
        const p = pop.life / pop.maxLife;
        const sc = p < 0.18 ? easeOutBack(p / 0.18) : 1;
        ctx.save();
        ctx.globalAlpha = p > 0.65 ? (1 - p) / 0.35 : 1;
        const px = bx + pop.x * cs;
        const py = by + pop.y * cs;
        ctx.translate(px, py);
        ctx.scale(sc * pop.scale, sc * pop.scale);
        ctx.font = `900 ${Math.max(14, Math.round(cs * 0.34))}px system-ui, -apple-system, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(40,18,5,0.75)';
        ctx.strokeText(pop.text, 0, 0);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, 0, 0);
        ctx.restore();
      }

      // 6. Booster target glow border
      if (this.activeBooster === 'hammer' || this.activeBooster === 'rainbow') {
        ctx.save();
        ctx.strokeStyle = this.activeBooster === 'hammer' ? '#f59e0b' : '#ec4899';
        ctx.lineWidth = 4;
        this._roundRect(ctx, bx - 2, by - 2, this.cols * cs + 4, this.rows * cs + 4, 14);
        ctx.stroke();
        ctx.restore();
      }

      // Screen blast flash
      if (this.flashAlpha > 0.01) {
        ctx.fillStyle = `rgba(255,255,255,${this.flashAlpha})`;
        ctx.fillRect(0, 0, this.width, this.height);
      }

      ctx.restore();
    }

    // ---------------- Candy & Obstacle Vector Art ----------------
    _drawCandy(ctx, color, special, r) {
      if (special === 'rainbow') {
        this._drawRainbowOrb(ctx, r * 1.04);
        return;
      }

      // Subtle grounded drop shadow
      if (!this.perfMode) {
        ctx.save();
        ctx.translate(0, r * 0.14);
        ctx.fillStyle = 'rgba(20, 12, 30, 0.22)';
        this._candyPath(ctx, color, r * 0.96);
        ctx.fill();
        ctx.restore();
      }

      // Base rich gradient matching our Matewere Crush icon!
      const pal = [
        ['#ff9aa8', '#ff3352', '#a80c24'], // 0 Ruby Heart
        ['#fff08a', '#ffaa00', '#b55600'], // 1 Mango Diamond
        ['#a4ffbe', '#22c55e', '#0d7a36'], // 2 Lime Cushion
        ['#99d5ff', '#2680f5', '#103b8c'], // 3 Blueberry Hex
        ['#ffb5e8', '#e642b0', '#8f1367'], // 4 Berry Star
        ['#d69870', '#8c4b27', '#421d0c']  // 5 Cocoa Swirl
      ][color] || ['#fff', '#f43f5e', '#9f1239'];

      const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.38, r * 0.08, 0, 0, r * 1.15);
      grad.addColorStop(0, pal[0]);
      grad.addColorStop(0.55, pal[1]);
      grad.addColorStop(1, pal[2]);

      ctx.save();
      this._candyPath(ctx, color, r);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.lineWidth = Math.max(1.5, r * 0.09);
      ctx.strokeStyle = 'rgba(255,255,255,0.52)';
      ctx.stroke();

      // Clip interior for crisp facet lines, stripes & gloss!
      ctx.clip();

      // Special inner detail per shape
      if (color === 0) {
        // Heart facet highlight
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.3);
        ctx.lineTo(r * 0.55, -r * 0.65);
        ctx.lineTo(0, r * 0.55);
        ctx.closePath();
        ctx.fill();
      } else if (color === 1) {
        // Diamond inner facet
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.52);
        ctx.lineTo(r * 0.44, 0);
        ctx.lineTo(0, r * 0.52);
        ctx.lineTo(-r * 0.44, 0);
        ctx.closePath();
        ctx.fill();
      } else if (color === 2) {
        // Cushion beveled pillow
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.lineWidth = r * 0.14;
        this._roundRect(ctx, -r * 0.56, -r * 0.56, r * 1.12, r * 1.12, r * 0.25);
        ctx.stroke();
      } else if (color === 3) {
        // Hexagon crystal star lines
        ctx.strokeStyle = 'rgba(255,255,255,0.25)';
        ctx.lineWidth = r * 0.08;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const ang = (Math.PI / 3) * i - Math.PI / 2;
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
        }
        ctx.stroke();
      } else if (color === 4) {
        // Star bright core
        ctx.fillStyle = 'rgba(255,255,255,0.26)';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
        ctx.fill();
      } else if (color === 5) {
        // Cocoa cream swirl
        ctx.strokeStyle = 'rgba(255,235,210,0.65)';
        ctx.lineWidth = r * 0.15;
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (let a = 0; a < Math.PI * 3.2; a += 0.25) {
          const rr = a * r * 0.068;
          const px = Math.cos(a) * rr;
          const py = Math.sin(a) * rr;
          if (a === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }

      // Striped candy bands!
      if (special === 'striped-h' || special === 'striped-v') {
        ctx.save();
        if (special === 'striped-v') ctx.rotate(Math.PI / 2);
        ctx.fillStyle = 'rgba(255,255,255,0.82)';
        const bw = r * 0.24;
        ctx.fillRect(-r * 1.2, -r * 0.56, r * 2.4, bw);
        ctx.fillRect(-r * 1.2, -bw / 2, r * 2.4, bw);
        ctx.fillRect(-r * 1.2, r * 0.32, r * 2.4, bw);
        ctx.restore();
      }

      // Glossy top specular shine
      ctx.fillStyle = 'rgba(255,255,255,0.62)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.26, -r * 0.38, r * 0.36, r * 0.17, -0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Wrapped candy outer golden pulsing wrapper!
      if (special === 'wrapped') {
        const pulse = 0.85 + 0.15 * Math.sin(this.animTime * 8);
        ctx.save();
        ctx.scale(pulse, pulse);
        ctx.strokeStyle = '#fff59d';
        ctx.lineWidth = Math.max(2.5, r * 0.16);
        this._roundRect(ctx, -r * 0.98, -r * 0.98, r * 1.96, r * 1.96, r * 0.36);
        ctx.stroke();
        ctx.strokeStyle = '#ff9f1c';
        ctx.lineWidth = Math.max(1.5, r * 0.08);
        ctx.stroke();
        ctx.restore();
      }

      // Striped sparkle chevrons
      if (special === 'striped-h' || special === 'striped-v') {
        ctx.save();
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = 'rgba(0,0,0,0.35)';
        ctx.lineWidth = 1.5;
        const a = Math.sin(this.animTime * 8) * r * 0.08;
        if (special === 'striped-h') {
          this._miniArrow(ctx, -r * 0.92 - a, 0, Math.PI, r * 0.24);
          this._miniArrow(ctx, r * 0.92 + a, 0, 0, r * 0.24);
        } else {
          this._miniArrow(ctx, 0, -r * 0.92 - a, -Math.PI / 2, r * 0.24);
          this._miniArrow(ctx, 0, r * 0.92 + a, Math.PI / 2, r * 0.24);
        }
        ctx.restore();
      }
    }

    _miniArrow(ctx, x, y, rot, s) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.moveTo(s * 0.7, 0);
      ctx.lineTo(-s * 0.5, -s * 0.7);
      ctx.lineTo(-s * 0.5, s * 0.7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    _candyPath(ctx, color, r) {
      ctx.beginPath();
      if (color === 0) {
        // Ruby Heart
        ctx.moveTo(0, r * 0.88);
        ctx.bezierCurveTo(-r * 1.18, r * 0.22, -r * 1.1, -r * 0.96, -r * 0.02, -r * 0.44);
        ctx.bezierCurveTo(r * 1.1, -r * 0.96, r * 1.18, r * 0.22, 0, r * 0.88);
      } else if (color === 1) {
        // Mango Diamond
        ctx.moveTo(0, -r * 0.96);
        ctx.quadraticCurveTo(r * 0.55, -r * 0.52, r * 0.92, 0);
        ctx.quadraticCurveTo(r * 0.55, r * 0.52, 0, r * 0.96);
        ctx.quadraticCurveTo(-r * 0.55, r * 0.52, -r * 0.92, 0);
        ctx.quadraticCurveTo(-r * 0.55, -r * 0.52, 0, -r * 0.96);
      } else if (color === 2) {
        // Lime Cushion
        this._roundRect(ctx, -r * 0.86, -r * 0.86, r * 1.72, r * 1.72, r * 0.42);
        return;
      } else if (color === 3) {
        // Blueberry Hexagon
        for (let i = 0; i < 6; i++) {
          const ang = (Math.PI / 3) * i - Math.PI / 2;
          const px = Math.cos(ang) * r * 0.95;
          const py = Math.sin(ang) * r * 0.95;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
      } else if (color === 4) {
        // Berry 5-point Star
        const spikes = 5;
        for (let i = 0; i < spikes * 2; i++) {
          const rad = i % 2 === 0 ? r * 1.02 : r * 0.54;
          const ang = (Math.PI * i) / spikes - Math.PI / 2;
          const px = Math.cos(ang) * rad;
          const py = Math.sin(ang) * rad;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
      } else {
        // Cocoa Truffle Dome
        ctx.arc(0, 0, r * 0.88, 0, Math.PI * 2);
      }
      ctx.closePath();
    }

    _drawRainbowOrb(ctx, r) {
      ctx.save();
      ctx.rotate(this.animTime * 1.6);
      // Swirling rainbow orb inspired by the Matewere Crush icon!
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.clip();

      const sliceColors = ['#ff4d6d', '#ffd166', '#2ec4b6', '#3a86ff', '#f72585', '#ffbe0b'];
      for (let i = 0; i < sliceColors.length; i++) {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        const a0 = (Math.PI * 2 * i) / sliceColors.length;
        const a1 = a0 + (Math.PI * 2) / sliceColors.length + 0.05;
        ctx.arc(0, 0, r * 1.15, a0, a1);
        ctx.closePath();
        ctx.fillStyle = sliceColors[i];
        ctx.fill();
      }
      ctx.restore();

      // Golden rim & bright glass sheen
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.lineWidth = Math.max(2, r * 0.14);
      ctx.strokeStyle = '#fff5c2';
      ctx.stroke();

      ctx.fillStyle = 'rgba(255,255,255,0.68)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.28, -r * 0.34, r * 0.34, r * 0.18, -0.5, 0, Math.PI * 2);
      ctx.fill();

      // Center twinkle star
      ctx.fillStyle = '#ffffff';
      const s = r * (0.28 + 0.08 * Math.sin(this.animTime * 9));
      ctx.beginPath();
      ctx.moveTo(0, -s); ctx.lineTo(s * 0.28, -s * 0.28);
      ctx.lineTo(s, 0); ctx.lineTo(s * 0.28, s * 0.28);
      ctx.lineTo(0, s); ctx.lineTo(-s * 0.28, s * 0.28);
      ctx.lineTo(-s, 0); ctx.lineTo(-s * 0.28, -s * 0.28);
      ctx.closePath();
      ctx.fill();
    }

    _drawFrostTile(ctx, x, y, s, level) {
      ctx.save();
      this._roundRect(ctx, x, y, s, s, Math.max(5, s * 0.16));
      if (level >= 2) {
        ctx.fillStyle = 'rgba(186, 230, 253, 0.92)';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        // Diagonal crystal gleam
        ctx.fillStyle = 'rgba(255,255,255,0.65)';
        ctx.fillRect(x + s * 0.18, y + s * 0.12, s * 0.14, s * 0.7);
      } else {
        ctx.fillStyle = 'rgba(125, 211, 252, 0.56)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(224, 242, 254, 0.92)';
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawLock(ctx, x, y, cs) {
      ctx.save();
      const pad = cs * 0.1;
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = Math.max(3, cs * 0.085);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x + pad, y + pad);
      ctx.lineTo(x + cs - pad, y + cs - pad);
      ctx.moveTo(x + cs - pad, y + pad);
      ctx.lineTo(x + pad, y + cs - pad);
      ctx.stroke();

      ctx.strokeStyle = '#e11d48';
      ctx.lineWidth = Math.max(1.5, cs * 0.042);
      ctx.stroke();

      // Center ribbon bow jewel
      ctx.fillStyle = '#ffd166';
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x + cs / 2, y + cs / 2, cs * 0.13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    _drawCrate(ctx, x, y, cs, hp) {
      ctx.save();
      const p = cs * 0.08;
      const w = cs - p * 2;
      this._roundRect(ctx, x + p, y + p, w, w, cs * 0.16);
      const grad = ctx.createLinearGradient(x, y, x, y + cs);
      grad.addColorStop(0, hp >= 2 ? '#e9b872' : '#d69f61');
      grad.addColorStop(1, hp >= 2 ? '#a96a35' : '#8d5324');
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = '#5c3110';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Cross brace
      ctx.strokeStyle = 'rgba(92,49,16,0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + p + 4, y + p + 4);
      ctx.lineTo(x + cs - p - 4, y + cs - p - 4);
      ctx.moveTo(x + cs - p - 4, y + p + 4);
      ctx.lineTo(x + p + 4, y + cs - p - 4);
      ctx.stroke();

      if (hp === 1) {
        // Crack line
        ctx.strokeStyle = '#fff6d9';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + cs * 0.35, y + cs * 0.2);
        ctx.lineTo(x + cs * 0.52, y + cs * 0.52);
        ctx.lineTo(x + cs * 0.42, y + cs * 0.8);
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawJam(ctx, x, y, cs) {
      ctx.save();
      const cx = x + cs / 2;
      const cy = y + cs / 2;
      const r = cs * 0.42;
      const wobble = Math.sin(this.animTime * 4 + x + y) * cs * 0.02;
      ctx.beginPath();
      ctx.ellipse(cx, cy, r + wobble, r - wobble, 0, 0, Math.PI * 2);
      const grad = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r);
      grad.addColorStop(0, '#c04b97');
      grad.addColorStop(0.55, '#6b1d4f');
      grad.addColorStop(1, '#3b0b2a');
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = '#ff99d6';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.ellipse(cx - r * 0.26, cy - r * 0.3, r * 0.26, r * 0.12, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    _roundRect(ctx, x, y, w, h, rad) {
      const r = Math.min(rad, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }
  }

  global.MatewereEngine = Match3Engine;
})(window);
