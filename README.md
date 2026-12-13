<div align="center">
  <img src="public/logo.png" alt="Qalam Studio Logo" width="112" />
  <h1>Qalam Studio — قلم اسٹوڈیو</h1>
  <p><strong>Pro Urdu Photo, Video, Calligraphy &amp; Captions Studio — Mobile-First (Android PWA) &amp; Desktop</strong></p>

  <p>
    <a href="https://github.com/alihussain777/Qalam-studio/releases/download/latest-apk/Qalam-Studio-Android.apk">
      <img src="https://img.shields.io/badge/Download%20Direct%20APK-Qalam--Studio--Android.apk-22C55E?style=for-the-badge&logo=android&logoColor=white" alt="Download Direct Android APK" />
    </a>
  </p>

  <p>
    <img src="https://img.shields.io/badge/Urdu%20Fonts-50%2B%20Authentic-E5B85C?style=flat-square" alt="50+ Urdu Fonts" />
    <img src="https://img.shields.io/badge/React-19%20%2B%20TypeScript-61DAFB?style=flat-square" alt="React 19" />
    <img src="https://img.shields.io/badge/Android-Mobile%20PWA-22C55E?style=flat-square" alt="Android PWA" />
    <img src="https://img.shields.io/badge/Canvas-HD%20Image%20%26%20Video%20Export-6366F1?style=flat-square" alt="HD Export" />
  </p>
</div>

---

## Features

### 50+ Authentic Urdu Fonts (Offline-Ready + Custom Upload)
- **13 Nastaliq Fonts:** Jameel Noori Nastaleeq, Jameel Noori Kasheeda, Alvi Lahori Nastaleeq, AlQalam Taj Nastaliq, Mehr Nastaliq Web, Fajer Noori Nastaleeq, Emad Nastaleeq, Nafees Nastaleeq, Pak Nastaleeq, Beaconhouse Nastaliq, Gulzar, Noto Nastaliq Urdu, PDMS Nafees.
- **12 Calligraphy, KhushKhat, Ruqaa & Kufi:** Dehalvi KhushKhat, Jameel Khushkhati, Sameer Khashab Bold, PDMS Jauhar, Akbar, Aref Ruqaa, Reem Kufi, Qahiri, Rakkas, Katibeh, Marhey, Alkalami.
- **25 Naskh, Literary & Bold Social Media Fonts:** Nafees Web Naskh, Adobe Arabic, Amiri, Scheherazade New, Lateef, Lalezar, Dubai, Cairo, Baloo Bhaijaan 2, El Messiri, Alexandria, Readex Pro, Vazirmatn, and more.
- **Install Any Custom Font:** Upload `.ttf`, `.otf`, `.woff`, or `.woff2` files directly in the app — persisted permanently via IndexedDB.

### Stylish Urdu Photo & Poster Studio
- Upload photos from your device/gallery or choose from 10 built-in poetry & poster backgrounds and 5 aspect ratios (`1:1`, `9:16` Reels/TikTok, `16:9` YouTube, `4:5`, `4:3`).
- Full typography controls: solid & 2-stop gradient fills, opacity, drop shadow (color, blur, X/Y offset, opacity), outline/stroke, neon glow, 3D extrude depth, backdrop pill/box, and **12 one-click stylish presets**.
- Built-in **Virtual Urdu Phonetic Keyboard**, **Roman-to-Urdu** converter, live phonetic typing (`ا/A`), **Urdu Voice Typing (`ur-PK`)**, and a curated **Urdu Shayari & Quotes** library.

### Video Typography, Real Animations & Captions Studio
- Upload `MP4` / `WebM` / `MOV` videos or start immediately with 4 built-in animated motion scenes.
- **26 Real Canvas Animations:** 13 entrances (including ligature-safe **Urdu RTL Write Wipe** & Word Pop), 7 continuous loops (including RTL **Karaoke Active-Word Highlight**), and 6 exits.
- Dedicated **Video Urdu Captions** studio with multi-track timeline, **Auto-Script Caption Generator**, **Style All Captions**, and **`.SRT` Import / Export**.
- Real HD Image (`PNG`, `JPG`, `WebP` up to 4K), Animated Reels Clip, and Full Video export with custom animated SVG render progress ring & native Android Share Sheet support.

### Mobile-First Android Experience
- Native Android bottom-sheet dock (`Text`, `Fonts`, `Style`, `Motion`, `Captions`, `Canvas`), `100dvh` safe-area layout, and installable PWA manifest.
- Multi-touch canvas gestures: **1-finger drag** with magnetic center snap, **2-finger pinch to resize**, **2-finger twist to rotate**, **drag-to-bottom trash delete**, and **press-and-hold quick options menu**.
- Full **App Settings** with English / Roman Urdu / اردو UI switch, **Obsidian Dark / Warm Gold / Daylight** themes, safe-zone guides, custom watermark, and export quality controls.

---

## Download & Install Android APK

Every push to `main` automatically compiles a fresh installable Android APK via **GitHub Actions**:

1. **Direct APK (GitHub Releases):** Open the **[Releases](https://github.com/alihussain777/Qalam-studio/releases/latest)** page on your Android phone, download `Qalam-Studio-Android.apk`, and tap to install.
2. **From GitHub Actions:** Open the **[Actions](https://github.com/alihussain777/Qalam-studio/actions)** tab → click the latest **Build Android APK (Qalam Studio)** run → download the **`Qalam-Studio-Android-APK`** artifact.

---

## Quick Start

### Prerequisites
- [Node.js](https://nodejs.org/) v18 or higher

### Run Locally (PC & Android Phone on Same Wi-Fi)
```bash
git clone https://github.com/alihussain777/Qalam-studio.git
cd Qalam-studio
npm install
npm run dev -- --host
```
- Open `http://localhost:5173` on your PC, or open the **Network** URL printed by Vite on your Android phone (same Wi-Fi) and tap **Add to Home Screen** in Chrome to install as an app.

### Production Build
```bash
npm run build
npm run preview
```

---

## Tech Stack
- **React 19** + **TypeScript** + **Vite**
- **Tailwind CSS v4**
- **HTML5 Canvas 2D** custom RTL Urdu rendering, animation & hit-testing engine
- **MediaRecorder + Web Audio API** real client-side video rendering with audio
- **IndexedDB** custom font persistence + **PWA Web Manifest**
