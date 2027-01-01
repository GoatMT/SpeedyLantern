# Speedy Lantern

A browser racing game built with JavaScript, Babylon.js, Vite and original Blender models. The static build works on GitHub Pages.

## Play

Open the showroom, choose a car and circuit, then select **Drive circuit**. Race five opponents over three laps or choose free drive. The four venues are Lantern Park, Lantern Bay, Crystal Ridge and Sunset Speedway. Each has its own route, scenery, track map and rival pace. The circuit selection is saved in the current browser.

A career starts in Bronze and advances through Silver, Gold, Platinum and SSL by winning races. Opponents are drawn from the local LSL 2024–2026 rosters by rating, with unique clubs in each grid.

Create a career to earn prize money, pay last-place fees, purchase cars and houses, expand garage capacity and customize paint. Unowned cars can be rented for a session. Progress saves in the current browser. Signing in enables cloud saves; if the account has no cloud career yet, the current device save is copied to it.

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

If the published page is blank and DevTools reports a `main.js` 404, GitHub Pages is serving the unbuilt source. Set **Settings → Pages → Build and deployment → Source** to **GitHub Actions**, then run the **Deploy Speedy Lantern** workflow. Vite must build the project first; the workflow publishes `dist/` with the correct repository-relative asset paths.

## Firebase accounts, cloud saves and race alerts

The web app uses the Firebase project `speedy-lantern`. Firebase Authentication uses email and password. Firestore stores one private progress document per account, and the Firestore rules restrict each account to its own document. Local saves continue to work if Firebase is offline or not configured.

Set up the project in the Firebase console:

1. In **Authentication → Sign-in method**, enable **Email/Password**. In **Authentication → Settings → Authorized domains**, add `goatmt.github.io` if it is not already listed.
2. Create a **Cloud Firestore** database in production mode.
3. In **Project settings → Cloud Messaging → Web configuration**, confirm the Web Push certificate matches the VAPID public key supplied for this project.
4. From the project folder, install or use the Firebase CLI, sign in, and deploy the rules plus race alert, account deletion and setup-check functions:

   ```sh
   npm install -g firebase-tools
   firebase login
   firebase use speedy-lantern
   firebase deploy --only firestore:rules,functions
   ```

Cloud Functions deployment requires the Firebase project to use the Blaze billing plan. The browser app itself remains a static GitHub Pages site; Firebase hosts account data and the notification function. The function uses its managed runtime identity, so do not add an Admin SDK service-account JSON file to this repository.

After setup, players can create accounts from the **Sign in** button. **Account → Enable race alerts** asks the browser for notification permission and registers that browser for result alerts. The browser must support service workers and web push, and the notification function must be deployed for completed races to send alerts.

Players can delete an account from **Account → Delete account and saves**. The game asks for the current password and a typed confirmation, then removes the Firebase account and cloud profile. It also clears the local save in the browser where deletion is requested. Local-only saves on other devices have to be cleared on those devices. Account deletion uses a callable Cloud Function, so deploy the functions before announcing that feature.

Signed-in players can use **Account → Check Firebase services** to check the authenticated cloud profile, whether the server check is deployed, and whether the current browser supports web push. The check does not send a notification; opt in and complete a race for the full delivery check.

The [Privacy & data page](public/privacy.html) explains local saves, Firebase account data and optional race alerts.

## Go-live checklist

1. Complete the Firebase Console setup above, deploy `firestore:rules,functions`, and set a billing budget alert before enabling Cloud Functions on Blaze.
2. Confirm the GitHub Pages URL is listed as an authorized Firebase Authentication domain. Open the deployed site over HTTPS.
3. Create an account, create a career, finish a race, sign in on a second browser or device, and confirm the cloud career and balance load there.
4. Enable race alerts, finish a race, and confirm a notification arrives. Turn alerts off and confirm the account panel still works.
5. Delete a test account. Confirm sign-in is rejected afterward and its cloud career is gone. Confirm the save is removed from the browser used for deletion.
6. Check the deployed game on a desktop browser and a phone. Try touch steering, the tutorial, the circuit picker, page navigation, privacy link and an offline/reconnect cycle.

The repository checks can be run locally with `npm test`, `npm run build` and `npm run check:pages`. The Pages workflow runs all three before deployment. Live account, cloud, push and deletion checks require the Firebase project and a deployed HTTPS site.

## Project layout

- `src/main.js` and `src/racing-ui.css` provide navigation, the showcase, garage and responsive styling.
- `src/circuit-scene.js` builds the circuit, scenery and lighting reflections.
- `src/tracks.js` defines the playable venues and their layout, environment and race settings.
- `src/showroom.js`, `src/drive.js` and `src/drive-ui.js` handle 3D views, driving and HUD controls.
- `src/physics/` contains the circuit, fixed-step vehicle simulation, collisions, race timing and rival behavior.
- `src/career.js`, `src/garage.js` and `src/storage.js` handle career progression, purchases and local saves.
- `src/firebase.js`, `src/cloud-storage.js`, `src/push.js` and `functions/index.js` handle accounts, cloud saves, web push and account deletion.
- `public/privacy.html` and `public/privacy.css` explain the game’s data handling.
- `src/lsl-roster.json` and `public/club-logos/` contain the selected LSL roster data and club logos.
- `public/models/` contains the GLB exports. Editable projects live in `blender/cars/`.
- `tests/` contains automated simulation, asset, career and storage checks.

## 3D asset pipeline

`npm run assets:build` uses Blender 5.3+ to export each source car twice: a render model and a separate collision proxy. glTF Transform then builds LOD0–LOD3 with Meshopt compression and quantized vertex attributes. The game loads the compressed LOD0 model through a local Meshopt decoder, so the runtime does not fetch its decoder from a CDN. The other LODs are generated and validated for future distance based selection.

On engines with CSM support, each venue uses three stabilized cascades with a 420 m shadow distance, depth and normal bias, and camera-frustum caster culling. PCF is used at Auto/Low quality; High selects PCSS. Engines without CSM support keep the scene running without the cascade pass.

To add imported or photogrammetry assets, save Blender projects under `blender/assets/<category>/`. The same build command recursively processes every `.blend` file there and writes matching render LODs and separate collision proxies under `public/models/optimized/assets/` and `public/models/collision/assets/`.

The current three car sources are authored Blender models; this repository does not yet contain photoscanned car, tree or rock source files. Current GLBs also have no image textures, so there is no texture data to convert to KTX2. When textured scan assets are added, install KTX-Software 4.4+ so `ktx` is on `PATH`, then use `npm run assets:build:ktx2` to encode their textures as KTX2.

Collision output is separate from render geometry. Deliberately authored visible meshes prefixed `COLLISION_` are exported alone; when none exist, the pipeline makes a conservative bounds box.

## Regenerate assets

With Blender 5.3 or later, run these commands from the project folder, replacing the executable path.

```powershell
& "C:\path\to\blender.exe" --background --python-exit-code 1 --python blender/create_cars.py -- (Get-Location).Path
& "C:\path\to\blender.exe" --background --python-exit-code 1 --python blender/create_gt.py -- (Get-Location).Path
& "C:\path\to\blender.exe" --background --python-exit-code 1 --python blender/render_thumbnails.py -- (Get-Location).Path
npm run assets:build
```

These scripts replace generated Blender projects and GLB exports. Preserve any manual edits before regenerating.

```sh
node scripts/generate-asphalt.mjs
node scripts/sync-lsl-roster.mjs
```

Roster synchronization expects the sibling `LSL Game` folder with its season JSON files and logos. The committed output is sufficient to build the website independently.

Online multiplayer and pit stops remain future phases.
