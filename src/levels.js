/* ============================================================
   MATEWERE CRUSH — 120 Progressive Levels + Daily Challenge
   6 Vibrant Kingdoms, 6 Challenge Types, Bonus Levels every 10th
   ============================================================ */
(function (global) {
  'use strict';

  const KINGDOMS = [
    {
      id: 0,
      name: 'Sunrise Orchard',
      range: [1, 20],
      sky: 'linear-gradient(180deg, #4ec6ff 0%, #9ee6ff 45%, #fff2d6 100%)',
      hill1: '#65d18c',
      hill2: '#3bb273',
      accent: '#ff6b6b'
    },
    {
      id: 1,
      name: 'Mango Lagoon',
      range: [21, 40],
      sky: 'linear-gradient(180deg, #27b3d8 0%, #7be6ec 48%, #ffe8a3 100%)',
      hill1: '#f9c74f',
      hill2: '#f39c12',
      accent: '#00a8cc'
    },
    {
      id: 2,
      name: 'Citrus Bazaar',
      range: [41, 60],
      sky: 'linear-gradient(180deg, #ff9f68 0%, #ffd59e 50%, #fff6d9 100%)',
      hill1: '#f77f51',
      hill2: '#d9534f',
      accent: '#ff7f11'
    },
    {
      id: 3,
      name: 'Berry Highlands',
      range: [61, 80],
      sky: 'linear-gradient(180deg, #5c9eff 0%, #a5d8ff 46%, #ffd6e7 100%)',
      hill1: '#ff7aa2',
      hill2: '#e05780',
      accent: '#c9184a'
    },
    {
      id: 4,
      name: 'Honeycomb Valley',
      range: [81, 100],
      sky: 'linear-gradient(180deg, #ffd166 0%, #ffe89e 50%, #d8f8e1 100%)',
      hill1: '#72cf82',
      hill2: '#2d936c',
      accent: '#e09f00'
    },
    {
      id: 5,
      name: 'Matewere Summit',
      range: [101, 120],
      sky: 'linear-gradient(180deg, #24a0ed 0%, #7ce7f7 42%, #ffda9e 78%, #ff99b8 100%)',
      hill1: '#f4a261',
      hill2: '#e76f51',
      accent: '#d62828'
    }
  ];

  const CANDY_META = [
    { id: 0, name: 'Ruby Heart', color: '#e63946', light: '#ff8a95', dark: '#9e1925' },
    { id: 1, name: 'Mango Gem', color: '#f59e0b', light: '#ffe07a', dark: '#b45309' },
    { id: 2, name: 'Lime Cushion', color: '#22c55e', light: '#86efac', dark: '#15803d' },
    { id: 3, name: 'Blueberry Hex', color: '#2563eb', light: '#7cc4ff', dark: '#1e3a8a' },
    { id: 4, name: 'Berry Star', color: '#d946a6', light: '#ff9ee0', dark: '#86196a' },
    { id: 5, name: 'Cocoa Swirl', color: '#7c4328', light: '#c98963', dark: '#4a2412' }
  ];

  // Seeded deterministic PRNG (Mulberry32)
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makeGrid(rows, cols, val) {
    return Array.from({ length: rows }, () => Array(cols).fill(val));
  }

  // Safe playable masks where gravity flows naturally without weird empty islands
  function buildMask(rows, cols, style) {
    const mask = makeGrid(rows, cols, true);
    if (style === 'corners') {
      mask[0][0] = mask[0][cols - 1] = false;
      mask[rows - 1][0] = mask[rows - 1][cols - 1] = false;
    } else if (style === 'diamond') {
      mask[0][0] = mask[0][1] = mask[0][cols - 2] = mask[0][cols - 1] = false;
      mask[1][0] = mask[1][cols - 1] = false;
      mask[rows - 1][0] = mask[rows - 1][1] = mask[rows - 1][cols - 2] = mask[rows - 1][cols - 1] = false;
      mask[rows - 2][0] = mask[rows - 2][cols - 1] = false;
    } else if (style === 'notches') {
      mask[0][3] = mask[0][4] = false;
      mask[rows - 1][0] = mask[rows - 1][cols - 1] = false;
    } else if (style === 'crown') {
      mask[0][0] = mask[0][cols - 1] = false;
      mask[0][2] = mask[0][5] = false;
      mask[rows - 1][3] = mask[rows - 1][4] = false;
    } else if (style === 'wings') {
      mask[3][0] = mask[4][0] = false;
      mask[3][cols - 1] = mask[4][cols - 1] = false;
    }
    return mask;
  }

  function countTrue(mask) {
    let n = 0;
    for (let r = 0; r < mask.length; r++) {
      for (let c = 0; c < mask[r].length; c++) if (mask[r][c]) n++;
    }
    return n;
  }

  const TITLES = [
    'Sweet Meadow', 'Sugar Rush', 'Berry Pop', 'Crisp Frost', 'Honey Glow',
    'Citrus Twist', 'Sunbeam Drop', 'Lagoon Mist', 'Ruby Spark', 'Candy Fiesta',
    'Dewdrop Lane', 'Sparkle Trail', 'Mango Breeze', 'Velvet Ribbon', 'Starlit Crunch',
    'Minty Fresh', 'Golden Swirl', 'Frosty Peak', 'Peach Delight', 'Royal Crown'
  ];

  function generateLevel(levelNum) {
    const rng = mulberry32(levelNum * 7919 + 4219);
    const rows = 8;
    const cols = 8;
    const kingdom = Math.min(5, Math.floor((levelNum - 1) / 20));
    const isBonus = levelNum % 10 === 0;
    const tier = (levelNum - 1) / 119; // 0 .. 1

    // Color count: 5 colors early for big joyful combos, 6 colors on select higher levels
    let colors = 5;
    if (!isBonus && levelNum >= 28 && (levelNum % 3 === 0 || levelNum >= 75)) {
      colors = 6;
    }

    // Choose board mask variety
    let maskStyle = 'full';
    if (!isBonus) {
      if (levelNum >= 14 && levelNum % 7 === 0) maskStyle = 'corners';
      else if (levelNum >= 26 && levelNum % 9 === 0) maskStyle = 'notches';
      else if (levelNum >= 43 && levelNum % 11 === 0) maskStyle = 'wings';
      else if (levelNum >= 55 && levelNum % 13 === 0) maskStyle = 'diamond';
      else if (levelNum >= 82 && levelNum % 12 === 0) maskStyle = 'crown';
    }
    const mask = buildMask(rows, cols, maskStyle);
    const frost = makeGrid(rows, cols, 0);
    const locks = makeGrid(rows, cols, 0);
    const crates = makeGrid(rows, cols, 0);
    const jam = makeGrid(rows, cols, 0);
    const preSpecials = [];
    const goals = [];

    // Hand-tuned first 6 levels for an unforgettable onboarding curve!
    let type = 'score';
    let moves = Math.max(16, Math.round(24 - tier * 3 + (rng() * 6 - 2)));
    let star1 = Math.round(900 + levelNum * 155 + (isBonus ? 1800 : 0));

    if (levelNum === 1) {
      type = 'score';
      moves = 20;
      star1 = 1000;
      goals.push({ kind: 'score', target: 1000 });
      preSpecials.push({ r: 3, c: 3, special: 'striped-h' });
    } else if (levelNum === 2) {
      type = 'collect';
      moves = 22;
      star1 = 1200;
      goals.push({ kind: 'candy', color: 0, target: 14 });
      goals.push({ kind: 'candy', color: 1, target: 14 });
    } else if (levelNum === 3) {
      type = 'frost';
      moves = 22;
      star1 = 1400;
      for (let c = 2; c <= 5; c++) { frost[3][c] = 1; frost[4][c] = 1; }
      goals.push({ kind: 'frost', target: 8 });
    } else if (levelNum === 4) {
      type = 'special';
      moves = 20;
      star1 = 1500;
      preSpecials.push({ r: 2, c: 2, special: 'striped-v' });
      preSpecials.push({ r: 5, c: 5, special: 'striped-h' });
      goals.push({ kind: 'striped', target: 3 });
      goals.push({ kind: 'score', target: 1500 });
    } else if (levelNum === 5) {
      type = 'lock';
      moves = 22;
      star1 = 1600;
      for (let c = 2; c <= 5; c++) { locks[3][c] = 1; }
      locks[4][3] = 1; locks[4][4] = 1;
      goals.push({ kind: 'lock', target: 6 });
    } else if (levelNum === 6) {
      type = 'mixed';
      moves = 24;
      star1 = 1800;
      for (let r = 2; r <= 5; r++) { frost[r][3] = 1; frost[r][4] = 1; }
      crates[3][2] = 1; crates[4][5] = 1;
      goals.push({ kind: 'frost', target: 8 });
      goals.push({ kind: 'crate', target: 2 });
    } else if (isBonus) {
      // Bonus fiesta every 10th level!
      type = 'bonus';
      moves = 18 + Math.floor(rng() * 5);
      colors = 5;
      star1 = Math.round(2400 + levelNum * 180);
      preSpecials.push({ r: 2, c: 2, special: 'striped-h' });
      preSpecials.push({ r: 2, c: 5, special: 'striped-v' });
      preSpecials.push({ r: 5, c: 2, special: 'wrapped' });
      preSpecials.push({ r: 5, c: 5, special: 'striped-h' });
      preSpecials.push({ r: 3, c: 4, special: 'rainbow' });
      goals.push({ kind: 'score', target: star1 });
    } else {
      // Cycle rich challenge types cleanly
      const pool = ['frost', 'collect', 'special', 'lock', 'score', 'mixed'];
      type = pool[(levelNum + kingdom) % pool.length];

      if (type === 'score') {
        moves = 18 + Math.floor(rng() * 6);
        star1 = Math.round(1400 + levelNum * 165);
        goals.push({ kind: 'score', target: star1 });
        if (rng() > 0.55) {
          preSpecials.push({ r: 3, c: 3 + Math.floor(rng() * 2), special: rng() > 0.5 ? 'striped-h' : 'striped-v' });
        }
      } else if (type === 'collect') {
        moves = 20 + Math.floor(rng() * 8);
        const c1 = Math.floor(rng() * colors);
        let c2 = Math.floor(rng() * colors);
        if (c2 === c1) c2 = (c1 + 1) % colors;
        const t1 = Math.round(14 + tier * 16 + rng() * 6);
        const t2 = Math.round(12 + tier * 14 + rng() * 6);
        goals.push({ kind: 'candy', color: c1, target: t1 });
        goals.push({ kind: 'candy', color: c2, target: t2 });
        if (levelNum >= 35 && rng() > 0.45) {
          let c3 = (c2 + 1) % colors;
          if (c3 === c1) c3 = (c3 + 1) % colors;
          goals.push({ kind: 'candy', color: c3, target: Math.round(10 + tier * 10) });
        }
        // Light accent crates for extra depth on higher levels
        if (levelNum >= 18) {
          const pairs = Math.min(4, 1 + Math.floor(tier * 3));
          for (let i = 0; i < pairs; i++) {
            const rr = 2 + Math.floor(rng() * 4);
            const cc = 1 + Math.floor(rng() * 6);
            if (mask[rr][cc]) crates[rr][cc] = levelNum >= 60 && rng() > 0.5 ? 2 : 1;
          }
        }
      } else if (type === 'frost') {
        moves = 22 + Math.floor(rng() * 8);
        const targetCount = Math.min(28, 8 + Math.floor(tier * 18) + Math.floor(rng() * 5));
        let placed = 0;
        const doubleLayer = levelNum >= 16;
        // Symmetrical appealing frost patterns
        for (let r = 1; r < rows - 1 && placed < targetCount; r++) {
          for (let c = 1; c < cols / 2 && placed < targetCount; c++) {
            if (mask[r][c] && mask[r][cols - 1 - c] && rng() > 0.32) {
              const lvl = doubleLayer && rng() < 0.25 + tier * 0.45 ? 2 : 1;
              frost[r][c] = lvl;
              frost[r][cols - 1 - c] = lvl;
              placed += 2;
            }
          }
        }
        if (placed === 0) {
          for (let c = 2; c <= 5; c++) { frost[3][c] = 1; frost[4][c] = 1; placed += 2; }
        }
        goals.push({ kind: 'frost', target: placed });
      } else if (type === 'special') {
        moves = 20 + Math.floor(rng() * 7);
        const stripedTarget = Math.min(9, 3 + Math.floor(tier * 5));
        goals.push({ kind: 'striped', target: stripedTarget });
        if (levelNum >= 24 && rng() > 0.45) {
          goals.push({ kind: 'rainbow', target: levelNum >= 70 ? 2 : 1 });
          moves += 4;
          preSpecials.push({ r: 3, c: 3, special: 'striped-h' });
        } else {
          goals.push({ kind: 'score', target: Math.round(1600 + levelNum * 150) });
        }
      } else if (type === 'lock') {
        moves = 22 + Math.floor(rng() * 7);
        let placed = 0;
        const want = Math.min(18, 6 + Math.floor(tier * 11));
        for (let r = 2; r < rows - 1 && placed < want; r++) {
          for (let c = 1; c < cols / 2 && placed < want; c++) {
            if (mask[r][c] && mask[r][cols - 1 - c] && rng() > 0.4) {
              locks[r][c] = 1;
              locks[r][cols - 1 - c] = 1;
              placed += 2;
            }
          }
        }
        if (placed === 0) {
          for (let c = 2; c <= 5; c++) { locks[3][c] = 1; placed++; }
        }
        goals.push({ kind: 'lock', target: placed });
        if (levelNum >= 32) {
          const colPick = Math.floor(rng() * colors);
          goals.push({ kind: 'candy', color: colPick, target: Math.round(12 + tier * 12) });
        }
      } else {
        // mixed obstacle + collection / jam
        moves = 24 + Math.floor(rng() * 8);
        let frostPlaced = 0;
        for (let r = 2; r <= 5; r++) {
          for (let c = 2; c <= 5; c++) {
            if (mask[r][c] && rng() > 0.35) {
              frost[r][c] = levelNum >= 40 && rng() > 0.5 ? 2 : 1;
              frostPlaced++;
            }
          }
        }
        if (frostPlaced < 4) {
          frost[3][3] = frost[3][4] = frost[4][3] = frost[4][4] = 1;
          frostPlaced = 4;
        }
        goals.push({ kind: 'frost', target: frostPlaced });

        if (levelNum >= 22 && rng() > 0.45) {
          // Spreadable berry jam!
          let jamPlaced = 0;
          const jCount = Math.min(6, 2 + Math.floor(tier * 4));
          for (let i = 0; i < jCount; i++) {
            const jr = 1 + Math.floor(rng() * 6);
            const jc = 1 + Math.floor(rng() * 6);
            if (mask[jr][jc] && !jam[jr][jc] && frost[jr][jc] === 0) {
              jam[jr][jc] = 1;
              jamPlaced++;
            }
          }
          if (jamPlaced > 0) {
            goals.push({ kind: 'jam', target: jamPlaced });
          }
        } else {
          let cratePlaced = 0;
          const cSpots = [[3, 1], [3, 6], [4, 1], [4, 6], [2, 3], [5, 4]];
          for (const [cr, cc] of cSpots) {
            if (mask[cr][cc] && cratePlaced < Math.min(6, 2 + Math.floor(tier * 4))) {
              frost[cr][cc] = 0;
              crates[cr][cc] = levelNum >= 50 && rng() > 0.5 ? 2 : 1;
              cratePlaced++;
            }
          }
          if (cratePlaced > 0) {
            goals.push({ kind: 'crate', target: cratePlaced });
          }
        }
      }
    }

    // Ensure score target is fair & aligned with moves
    const playable = countTrue(mask);
    const star2 = Math.round(star1 * 1.48);
    const star3 = Math.round(star1 * 2.05);
    const rewardCoins = isBonus ? 250 + levelNum * 3 : 60 + kingdom * 25 + (levelNum % 5 === 0 ? 40 : 0);

    // Ensure goal references don't overlap crates/jam awkwardly
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (!mask[r][c]) {
          frost[r][c] = 0;
          locks[r][c] = 0;
          crates[r][c] = 0;
          jam[r][c] = 0;
        }
        if (crates[r][c] > 0) {
          locks[r][c] = 0;
          jam[r][c] = 0;
        }
        if (jam[r][c] > 0) {
          locks[r][c] = 0;
        }
      }
    }

    // Recompute exact obstacle goals from final cleaned grids
    for (const g of goals) {
      if (g.kind === 'frost') {
        g.target = frost.flat().filter(v => v > 0).length;
      } else if (g.kind === 'lock') {
        g.target = locks.flat().filter(v => v > 0).length;
      } else if (g.kind === 'crate') {
        g.target = crates.flat().filter(v => v > 0).length;
      } else if (g.kind === 'jam') {
        g.target = jam.flat().filter(v => v > 0).length;
      }
    }

    return {
      id: levelNum,
      kingdom,
      title: isBonus ? `Bonus Fiesta #${levelNum / 10}` : TITLES[(levelNum - 1) % TITLES.length],
      type,
      isBonus,
      isDaily: false,
      rows,
      cols,
      playable,
      colors,
      moves,
      goals,
      stars: [star1, star2, star3],
      mask,
      frost,
      locks,
      crates,
      jam,
      preSpecials,
      rewardCoins
    };
  }

  function generateDailyChallenge() {
    const today = global.MatewereConfig ? global.MatewereConfig.todayStr() : new Date().toISOString().slice(0, 10);
    const seed = today.split('-').reduce((acc, p) => acc * 101 + parseInt(p, 10), 17);
    const rng = mulberry32(seed);
    const rows = 8;
    const cols = 8;
    const mask = buildMask(rows, cols, rng() > 0.5 ? 'corners' : 'notches');
    const frost = makeGrid(rows, cols, 0);
    const locks = makeGrid(rows, cols, 0);
    const crates = makeGrid(rows, cols, 0);
    const jam = makeGrid(rows, cols, 0);
    const colors = 5;

    let fCount = 0;
    for (let r = 2; r <= 5; r++) {
      for (let c = 2; c <= 5; c++) {
        if (mask[r][c] && rng() > 0.25) {
          frost[r][c] = rng() > 0.55 ? 2 : 1;
          fCount++;
        }
      }
    }
    if (fCount < 6) {
      for (let c = 2; c <= 5; c++) frost[3][c] = 1;
      fCount = frost.flat().filter(v => v > 0).length;
    }

    const preSpecials = [
      { r: 2, c: 2, special: 'striped-h' },
      { r: 5, c: 5, special: 'wrapped' }
    ];
    const cPick = Math.floor(rng() * colors);
    const star1 = 2600;

    return {
      id: 'daily',
      kingdom: seed % 6,
      title: `Daily Challenge · ${today}`,
      type: 'mixed',
      isBonus: false,
      isDaily: true,
      rows,
      cols,
      colors,
      moves: 24,
      goals: [
        { kind: 'frost', target: fCount },
        { kind: 'candy', color: cPick, target: 18 },
        { kind: 'striped', target: 3 }
      ],
      stars: [star1, Math.round(star1 * 1.45), Math.round(star1 * 2.0)],
      mask,
      frost,
      locks,
      crates,
      jam,
      preSpecials,
      rewardCoins: 350
    };
  }

  // Pre-build 120 levels once (instant, <2ms)
  const LEVELS = Array.from({ length: 120 }, (_, i) => generateLevel(i + 1));

  global.MatewereLevels = {
    KINGDOMS,
    CANDY_META,
    LEVELS,
    getLevel(id) {
      if (id === 'daily') return generateDailyChallenge();
      return LEVELS[Math.max(0, Math.min(119, (id | 0) - 1))];
    },
    getKingdom(idx) {
      return KINGDOMS[Math.max(0, Math.min(KINGDOMS.length - 1, idx | 0))];
    }
  };
})(window);
