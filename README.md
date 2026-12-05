# Flora Generator

**Lightweight Native Procedural 3D Plant & Grass Generator Studio** built with **Rust + Tauri v2**, **React + TypeScript**, **Three.js**, **Phosphor Icons Duotone**, and an **ExodeUI-inspired Liquid Glass UI** (Light & Dark themes).

[![Release](https://img.shields.io/github/v/release/MooPuu/Flora-Generator?style=flat-square&color=22C55E)](https://github.com/MooPuu/Flora-Generator/releases/latest)
[![Live Demo](https://img.shields.io/badge/live%20demo-GitHub%20Pages-0A84FF?style=flat-square)](https://moopuu.github.io/Flora-Generator/)
[![Platform](https://img.shields.io/badge/platform-Windows%20x64%20%7C%20Web-34C759?style=flat-square)](#download-windows-x64)
[![Stack](https://img.shields.io/badge/stack-Tauri%20v2%20%2B%20Three.js%20%2B%20React-FF9F0A?style=flat-square)](#development)

---

## Website & Live Web Demo

- **Project Website:** [https://moopuu.github.io/Flora-Generator/](https://moopuu.github.io/Flora-Generator/)
- **Interactive 3D Web Demo:** [https://moopuu.github.io/Flora-Generator/app/](https://moopuu.github.io/Flora-Generator/app/)

---

## Download (Windows x64)

Grab the latest lightweight native builds from [GitHub Releases](https://github.com/MooPuu/Flora-Generator/releases/latest):

- **`Flora-Generator-1.0.0-Setup.exe`** — Windows NSIS Installer (Start Menu shortcut + uninstaller)
- **`Flora-Generator-1.0.0-Portable.exe`** — Single-file portable executable (zero installation required, all assets embedded inside)

---

## Key Features

### 1. Procedural 3D Botanical Engine (`Plant` Tab)
- **4 Core Archetypes:** Grass Blades (multi-tuft clustering), Fern / Frond (pinnate arching fronds), Broadleaf (5-vertex cupped leaves on curved petioles), and Succulent (golden-angle phyllotaxis rosettes).
- **14 Curated Presets:** Meadow Grass, Tall Prairie, Fountain Grass, Golden Wheat, Boston Fern, Tropical Frond, Autumn Bracken, Broadleaf Monstera, Hosta Rosette, Garden Bush, Bamboo Shoot, Wildflower Patch, Lavender Cluster, and Agave Succulent.
- **Sculpted 3D Blooms:** Optional double-layered cupped petals, green calyx cups, and multi-ring pollen domes.
- **Organic Controls:** Seed randomizer, Patch shapes (Clump, Circle, Square, Ring), Tightness, Growth Stage maturity, Droop, Tip Curl, Splay, Twist, V-Fold, Dry Blades ratio, and baked Prevailing Wind Lean + Direction.
- **Instant LOD Switching:** Real-time **Full**, **LOD1**, and **LOD2** preview with live Triangle, Vertex, and Build-time (ms) stats.

### 2. High-Resolution Procedural PBR & Custom Textures (`Look` Tab)
- **Selectable Texture Quality:** `256px`, `512px`, `1K`, and `2K` procedural Albedo detail, Sobel tangent-space Normal, and Roughness maps (`Ribbed Grass`, `Veined Leaf`, `Serrated Fern`, `Smooth Waxy`).
- **6 Quick Biome Palettes:** Spring, Tropical, Autumn, Savanna, Frost, and Forest 1-click recoloring.
- **Custom Texture Uploads:** Load your own `.png` / `.jpg` / `.webp` **Albedo / Leaf**, **Normal**, and **Roughness** maps with live previews, **Alpha Cutout**, **Tint Gradient**, and **UV Tile X/Y** controls.
- **Subsurface Glow & Dew Sheen:** Real-time backlit foliage translucency (SSS), Normal depth, Roughness, and Root AO controls.

### 3. Real-Time Studio Viewport (`Scene` Tab)
- **PMREM Studio Environment** + **2K Soft Shadows** + ACES Filmic tone mapping.
- **Live Vertex Wind Simulation** (Strength & Speed).
- **Lighting & Camera Controls:** 4 lighting moods (`Studio Soft`, `Daylight`, `Golden Hour`, `Twilight`), Sun Azimuth & Elevation, Exposure, 4 ground styles (`Studio Grid`, `Rich Soil`, `Meadow Moss`, `None`), Turntable Auto-Rotate, Wireframe mode, and 1-click Camera Presets (`3/4`, `Front`, `Top`, `Low`).

### 4. Game-Ready Export & Integration Guide (`Export` Tab)
- **`.glb` (glTF 2.0 Binary)** with embedded vertex colors and PBR textures, **Batch Export All LODs** (`Full` + `LOD1` + `LOD2`), **`.obj`**, **Transparent `.png` Snapshots**, and **`.json` Presets**.
- **Export Scale Multiplier:** `0.1×`, `1×` (meters — Blender/Unity/Godot), `10×`, and `100×` (cm — Unreal Engine 5).
- **Built-in Engine Setup Guide:** Step-by-step instructions inside the app and in [ASSET_SETUP_GUIDE.md](./ASSET_SETUP_GUIDE.md) for **Blender**, **Unity (URP/HDRP)**, **Unreal Engine 5**, **Godot 4**, and **Three.js**.

### 5. ExodeUI-Inspired Liquid Glass UI
- Compact, modern frosted Liquid Glass panels with **Dark** & **Light** themes, **Phosphor Icons Duotone** (`@phosphor-icons/react`), collapsible inspector, and **Undo / Redo** (`Ctrl+Z` / `Ctrl+Y`).

---

## Development

```bash
# Install dependencies
npm install

# Run web dev server
npm run dev

# Build production web bundle
npm run build

# Build native Windows Setup (.exe) & Portable (.exe) with Tauri v2
npm run tauri:build
```

---

## License

MIT
