# Speedy Lantern

Speedy Lantern is a browser-based Formula-style racing game. Phase 1 provides a responsive website, an interactive Babylon.js showroom, local career profiles, settings and a showroom guide.

## Run locally

Install Node.js 20.19+ or 22.12+, then run these commands in this folder.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. Drag the showroom to rotate the car and use the wheel or pinch to zoom.

## Build and test

```sh
npm test
npm run build
npm run preview
```

The production website is generated in `dist/`. The build uses relative asset URLs so it can be hosted under a GitHub Pages repository path.

## GitHub Pages

Put this project in its own GitHub repository. The included Pages workflow builds and deploys the site when changes are pushed to the `main` branch. In the repository's Settings → Pages, select GitHub Actions as the source. The workflow also supports a manual run from the Actions tab.

## Project layout

- `src/main.js` contains navigation, dialogs and interface interactions.
- `src/style.css` contains responsive styling.
- `src/showroom.js` creates the Babylon.js scene and procedural display car.
- `src/career.js` defines initial career data and settings.
- `src/storage.js` saves progress in IndexedDB with a localStorage fallback.
- `tests/` contains automated checks for the career model.

Saves belong to the current browser and origin. Clearing browser data removes them. Accounts, cloud synchronization, playable races, vehicle purchases and multiplayer are planned for later phases. The showroom car is a procedural preview and will be replaced or supplemented by optimized Blender assets.
