# PangyaXlab Shot Calculator (Offline PWA)

Fast, tablet-friendly shot and wind calculator designed for **PangyaXlab** (Pangya Season 8). Built with pure HTML5, CSS3, and vanilla JavaScript with zero external dependencies so it works 100% offline.

### Online (GitHub Pages)
Live app via GitHub Pages: `https://pholx.github.io/Pangya-kalkylator/`

## Features
- **Instant Hit Distance (`yd`) & Aim Offset (`cells` / `yd`):** Replaces manual calculator steps and paper table lookups under the shot clock (`1 green grid square = 1 yd`).
- **1° Horizontal Angle Spin Wheel (`0°–90°`):** Drag or flick the ruler wheel to dial any wind angle at 1° precision with exact `sin(θ)` / `cos(θ)` values, momentum gliding, `−1°/+1°` steppers, and `15°` milestone jumps (`0°`, `15°`, `30°`, `45°`, `60°`, `75°`, `90°`).
- **Interactive 360° Wind Compass:** Two-way synced with the angle wheel to automatically set headwind/tailwind and counter-wind aim direction (`←` / `→`).
- **Two Calculation Modes:**
  - **Cheat Sheet Mode (Default):** Uses exact `1°` `sin(θ)` / `cos(θ)` trigonometry, 30-step elevation lookup table, club `C`-values (`1W = 1.20` default), and special shot rules.
  - **Extended Physics Mode (Optional):** Adds terrain/lie scaling (`100%`–`80%`), asymmetric headwind/tailwind factors (`1.15×` / `0.85×`), elevation hang-time wind scaling, asymmetric uphill/downhill factors, and manual ball slope (`± cells`).
- **Custom Club C-Values:** Adjust `C` values for `1W`, `2W–3W`, `Long Iron`, `Mid Iron`, and `Short Iron` with automatic `localStorage` persistence.

## Core Formulas
1. **Hit Distance (yards):**
   `Hit = Hole Distance ± Elevation ± (Wind × cos(θ)) + Spin/Special Offset`
   - Uphill (`+`) adds yards; downhill (`−`) subtracts yards.
   - Headwind adds yards; tailwind subtracts yards.
   - **Cobra (`→ ↑`):** Woods only. Because the ball rolls `+10 to +15 yd` farther after landing, the calculator subtracts `−10 to −15 yd` from hit distance and halves side wind (`× 0.50`).
2. **Aim Offset (Cells / yd):**
   `Offset (yd) = Wind × sin(θ) × Club C × Shot Wind Multiplier`
   - Always shift your aim **against** the wind direction.

## Installing on Android Tablet (Offline PWA)
1. Open the hosted GitHub Pages URL in **Chrome** on your Android tablet.
2. Tap the menu (`⋮`) and select **Add to Home screen** / **Install app**.
3. Launch from the home screen for full-screen standalone mode without internet access.
