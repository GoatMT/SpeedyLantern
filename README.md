# Speedy Lantern

A browser racing game built with JavaScript, Babylon.js, Vite and original Blender models. The static build works on GitHub Pages.

## Play

Open the showroom, choose a car and select **Drive circuit**. Race five opponents over three laps at Lantern Park or choose free drive. A career starts in Bronze and advances through Silver, Gold, Platinum and SSL by winning races. Opponents are drawn from the local LSL 2024–2026 rosters by rating, with unique clubs in each grid.

Create a career to earn prize money, pay last-place fees, purchase cars and houses, expand garage capacity and customize paint. Unowned cars can be rented for a session. Progress is saved in the current browser. Clearing browser data removes it.

## Controls

- WASD or arrow keys accelerate, brake and steer.
- Shift boosts while accelerating. Space applies the handbrake.
- Q and E shift in manual mode. Hold the brake at a stop to reverse in automatic mode.
- R resets the car. Esc pauses. The camera button cycles chase, close and cockpit views.
- Touch controls appear on touch devices or can be enabled in the session settings.

The driving tutorial, circuit map, race standings, speed, gear, damage, tire temperature and boost are shown in the driving interface.

## Run locally

Install Node.js 20.19+ or 22.12+, then run these commands from this folder.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. Drag the showroom to rotate the car and use the wheel or pinch to zoom.

## Build and test

```sh
npm test
npm run build
npm run preview
```

The production site is in `dist/`. Relative asset paths support GitHub Pages repository URLs.

## GitHub Pages

Place this project at the root of its own GitHub repository. In Settings → Pages, choose GitHub Actions as the source. The included workflow builds and deploys on pushes to `main` and supports manual runs from Actions.

## Project layout

- `src/main.js` and `src/racing-ui.css` provide navigation, the showcase, garage and responsive styling.
- `src/circuit-scene.js` builds the circuit, scenery and lighting reflections.
- `src/showroom.js`, `src/drive.js` and `src/drive-ui.js` handle 3D views, driving and HUD controls.
- `src/physics/` contains the circuit, fixed-step vehicle simulation, collisions, race timing and rival behavior.
- `src/career.js`, `src/garage.js` and `src/storage.js` handle career progression, purchases and local saves.
- `src/lsl-roster.json` and `public/club-logos/` contain the selected LSL roster data and club logos.
- `public/models/` contains the GLB exports. Editable projects live in `blender/cars/`.
- `tests/` contains automated simulation, asset, career and storage checks.

## Regenerate assets

With Blender 4.5 or later, run these commands from the project folder, replacing the executable path.

```powershell
& "C:\path\to\blender.exe" --background --python-exit-code 1 --python blender/create_cars.py -- (Get-Location).Path
& "C:\path\to\blender.exe" --background --python-exit-code 1 --python blender/create_gt.py -- (Get-Location).Path
& "C:\path\to\blender.exe" --background --python-exit-code 1 --python blender/render_thumbnails.py -- (Get-Location).Path
```

These scripts replace generated Blender projects and GLB exports. Preserve any manual edits before regenerating.

```sh
node scripts/generate-asphalt.mjs
node scripts/sync-lsl-roster.mjs
```

Roster synchronization expects the sibling `LSL Game` folder with its season JSON files and logos. The committed output is sufficient to build the website independently.

Accounts, cloud saves, online multiplayer and pit stops remain future phases.
