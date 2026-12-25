# 🍬 MATEWERE CRUSH

A colourful, addictive match-3 candy puzzle game built for **Android phones, iPhones, and desktop browsers**.

## 📥 Download & Play

- **Android APK (`MATEWERE-CRUSH.apk`, 298 KB)**: Download from the [v1.0.0 Release](https://github.com/yamimatewere9-sys/matewere-crush/releases/tag/v1.0.0) and tap to install (enable *Install unknown apps* if prompted).
- **Web / iPhone / Desktop (`index.html`, 180 KB)**: Download `index.html` from the release and open it in any browser — works fully offline!

## ✨ Features

- **120 Progressively Challenging Levels** across 6 vibrant kingdoms:
  - *Sunrise Orchard*, *Mango Lagoon*, *Citrus Bazaar*, *Berry Highlands*, *Honeycomb Valley*, and *Matewere Summit*
- **All Challenge Types**: Score challenges, limited-move missions, candy & special collection missions, frosted ice tiles, ribbon locks, crates, spreading berry jam, **Bonus Fiesta** levels every 10th level, and a **Daily Challenge**.
- **Scoring & Special Candies**:
  - 3 match: **60 pts**
  - 4 match: **120 pts** → **Striped Candy**
  - 5 match: **250 pts** → **Rainbow Bomb**
  - T / L match: **200 pts** → **Wrapped Bomb**
  - All 7 special candy combinations including **Rainbow + Rainbow Super Crush**!
- **Extras**: Player profile & avatar picker, live leaderboard, 7-day daily rewards calendar, 5 regenerating lives, boosters (Hammer, Free Swap, Rainbow, Shuffle, +5 Moves), Web Audio music & SFX, haptics, Performance Mode for low-end Android phones, and automatic local saving.

## 🛠 Project Structure

- `src/` — Modular HTML5/CSS/JS game engine (`audio.js`, `storage.js`, `levels.js`, `engine.js`, `ui.js`, `style.css`, `index.html`)
- `build_single.py` — Bundles `src/` into a single self-contained `dist/index.html`
- `dist/` — Production web bundle, PWA `manifest.json` + `sw.js`, icons, and compiled Android APK
- `android/` — Native Android WebView shell (`MainActivity.java`, manifest, mipmap icons, Gradle project)

## Android Package Info

- **Package**: `com.matewere.crush`
- **Version**: `1.0.0` (versionCode `1`)
- **Min SDK**: API 23 (Android 6.0+) · **Target SDK**: API 35 (Android 15)
- **Permissions**: `VIBRATE` only
