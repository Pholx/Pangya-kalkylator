# PangyaXlab Shot Calculator (Offline PWA)

Fast, tablet-friendly shot and wind calculator designed for **PangyaXlab** (Pangya Season 8). Built with pure HTML5, CSS3, and vanilla JavaScript with zero external dependencies so it works 100% offline.

### Online (GitHub Pages)
Besök appen via GitHub Pages: `https://pholx.github.io/Pangya-kalkylator/`

## Features
- **Instant Hit Distance (`yd`) & Aim Offset (`PB` / Cells):** Replaces manual calculator steps and paper table lookups under the shot clock.
- **Interactive 360° Wind Compass:** Drag or tap the wind arrow direction to automatically determine headwind/tailwind, counter-wind aim direction (`←` / `→`), and angle factors.
- **Two Calculation Modes:**
  - **Cheat Sheet Mode (Default):** Uses the exact discrete angle multipliers (`0°`, `30°`, `45°`, `60°`, `90°`), 30-step elevation lookup table, club `C`-values, and special shot rules.
  - **Extended Physics Mode (Optional):** Enables exact `cos(θ)` / `sin(θ)` trigonometry, terrain/lie scaling (`100%`–`80%`), asymmetric headwind/tailwind factors (`1.15×` / `0.85×`), elevation hang-time wind scaling, asymmetric uphill/downhill factors, and manual ball slope (`± PB`).
- **Custom Club C-Values:** Adjust `C` values for `1W`, `2W–3W`, `Long Iron`, `Mid Iron`, and `Short Iron` with automatic `localStorage` persistence.

## Core Formulas
1. **Hit Distance (yards):**
   `Hit = Hole Distance ± Elevation ± (Wind × AngleDist) + Spin/Special Offset`
   - Uphill (`+`) adds yards; downhill (`−`) subtracts yards.
   - Headwind adds yards; tailwind subtracts yards.
   - **Cobra (`→ ↑`):** Woods only. Because the ball rolls `+10 to +15 yd` farther after landing, the calculator subtracts `−10 to −15 yd` from hit distance and halves side wind (`× 0.50`).
2. **Aim Offset (Cells / PB):**
   `Cells (PB) = Wind × AngleSide × Club C × Shot Wind Multiplier`
   - Always shift your aim **against** the wind direction.

## Installing on Android Tablet (Offline PWA)
1. Open the hosted GitHub Pages URL in **Chrome** on your Android tablet.
2. Tap the menu (`⋮`) and select **Add to Home screen** / **Install app**.
3. Launch from the home screen for full-screen standalone mode without internet access.
