import { createDrive, normalizeDriveSettings } from './drive.js';
import { circuitMap } from './physics/circuit.js';
import { CLUBS } from './physics/race.js';
import { DEFAULT_TRACK, TRACK_LIST, getTrack } from './tracks.js';

export function mountDrive(section, options) {
  let prefs = normalizeDriveSettings(options.preferences), paused = true, ready = false, disposed = false;
  let lesson = options.tutorialComplete ? 4 : 0;
  let track = getTrack(options.trackId || DEFAULT_TRACK), map = circuitMap(track.id);
  const formatTime = seconds => {
    const tenths = Math.round(seconds*10), minutes = Math.floor(tenths/600), rest = (tenths%600)/10;
    return minutes + ':' + rest.toFixed(1).padStart(4, '0');
  };
  let mode = 'race', finished = false;
  section.innerHTML = `
    <canvas class="drive-canvas" tabindex="0" aria-label="Driving practice area"></canvas>
    <div class="drive-hud">
      <div class="drive-top">
        <div class="track-ident"><i class="track-bar"></i><div><small>SPEEDY LANTERN / RACE SESSION</small><strong data-track-name>${track.name}</strong></div></div>
        <div class="drive-tools"><button data-drive="camera">Camera · C</button><button data-drive="pause">Ⅱ &nbsp; Pause</button></div>
      </div>
      <div class="race-status" data-race-status><strong data-position>6 / 6</strong><span data-lap>LAP 1 / 3</span><small data-time>0:00.0</small></div>
      <div class="race-order" data-race-order aria-label="Race standings"></div>
      <div class="race-countdown" data-countdown hidden></div>
      <div class="track-map"><small>CIRCUIT MAP</small>
        <svg viewBox="0 0 220 105" aria-label="Circuit position">
          <path d="${map.path}" fill="none" stroke="#111820" stroke-width="7" stroke-linejoin="round"/>
          <path d="${map.path}" fill="none" stroke="#c4cdd3" stroke-width="3" stroke-linejoin="round"/>
          <circle data-map-car cx="50" cy="96" r="4.5" fill="#f3c457" stroke="#172029" stroke-width="1.5"/>
        </svg>
      </div>
      <div class="drive-instruments">
        <div class="speed-cluster">
          <svg viewBox="0 0 160 135" aria-hidden="true">
            <path d="M19 108 A65 65 0 1 1 141 108" fill="none" stroke="#111820bb" stroke-width="12"/>
            <path d="M19 108 A65 65 0 1 1 141 108" fill="none" stroke="#d6dfe388" stroke-width="3" stroke-dasharray="2 5"/>
            <path data-speed-arc d="M19 108 A65 65 0 1 1 141 108" fill="none" stroke="#f3c457" stroke-width="5" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100"/>
          </svg>
          <div class="speed-readout"><strong data-hud="speed">0</strong><small>KM/H</small></div>
          <div class="gear-readout">G <span data-hud="gear">1</span></div>
        </div>
        <div class="telemetry-strip">
          <div><small>RPM</small><strong data-hud="rpm">900</strong></div>
          <div><small>DMG</small><strong data-hud="damage">0%</strong></div>
          <div><small>TYRE</small><strong data-hud="temp">70°C</strong></div>
          <div><small>WEAR</small><strong data-hud="wear">100%</strong></div>
          <div><small data-hud="surface">DRY</small></div>
          <div class="boost-meter"><small>BOOST</small><span><i data-hud="boost"></i></span></div>
        </div>
      </div>
      <div class="lesson-tip" hidden><span data-lesson></span><button data-drive="skip-lesson">Hide</button></div>
      <div class="touch-drive" aria-label="Touch driving controls">
        <div class="touch-steering" aria-label="Steering">
          <button data-touch="left" aria-label="Steer left">◀</button><button data-touch="right" aria-label="Steer right">▶</button>
        </div>
        <div class="touch-pedals" aria-label="Pedals and assist">
          <button data-touch="handbrake" aria-label="Handbrake">SLIDE</button><button data-touch="boost" aria-label="Boost">BOOST</button>
          <button data-touch="brake" aria-label="Brake">BRAKE</button><button data-touch="gas" aria-label="Accelerate">GAS</button>
        </div>
      </div>
      <div class="touch-shift" hidden><button data-drive="down">− Gear</button><button data-drive="up">+ Gear</button></div>
    </div>
    <div class="drive-overlay">
      <div class="drive-panel">
        <div class="eyebrow"><span></span> RACE CONTROL</div>
        <h2 data-drive-title>${track.name}</h2>
        <p data-drive-status>Loading your car…</p>
        <div class="drive-options">
          <label>Circuit<select name="track">${TRACK_LIST.map(item => `<option value="${item.id}" ${item.id === track.id ? 'selected' : ''}>${item.name}</option>`).join('')}</select></label>
          <label>Session<select name="session"><option value="race">3-lap race</option><option value="free">Free drive</option></select></label>
          <label>Keyboard layout<select name="layout"><option value="wasd">WASD</option><option value="arrows">Arrow keys</option></select></label>
          <label>Transmission<select name="gearbox"><option value="automatic">Automatic</option><option value="manual">Manual</option></select></label>
          <label>Surface conditions<select name="weather"><option value="dry">Dry</option><option value="wet">Wet</option></select></label>
          <label>On-screen controls<select name="onScreen"><option value="auto">Automatic</option><option value="always">Always show</option></select></label>
        </div>
        <div class="track-preview" aria-live="polite"><div><small data-track-region>${track.region}</small><b data-track-difficulty>${track.difficulty}</b></div><p data-track-description>${track.description}</p></div>
        <p class="drive-key-guide"></p>
        <div class="drive-actions">
          <button class="primary" data-drive="resume" disabled>Start race →</button>
          <button class="secondary" data-drive="reset">Reset car</button>
          <button class="secondary" data-drive="lesson">Replay tutorial</button>
          <button class="secondary" data-drive="exit">Exit</button>
        </div>
      </div>
    </div>`;
  const canvas = section.querySelector('canvas');
  const overlay = section.querySelector('.drive-overlay');
  const resume = section.querySelector('[data-drive=resume]');
  const status = section.querySelector('[data-drive-status]');
  const tip = section.querySelector('.lesson-tip');
  const guide = section.querySelector('.drive-key-guide');
  const selects = [...section.querySelectorAll('.drive-options select')];
  const sessionSelect = section.querySelector('[name=session]');
  function updateControls() {
    for (const select of selects) select.value = select.name === 'session' ? mode
      : select.name === 'track' ? track.id : prefs[select.name];
    section.querySelector('[data-race-status]').hidden = mode !== 'race';
    section.classList.toggle('force-controls', prefs.onScreen === 'always');
    const keys = prefs.layout === 'wasd' ? 'W / S / A / D' : '↑ / ↓ / ← / →';
    guide.textContent = `${keys} accelerate, brake and steer. Controller: left stick, RT gas, LT brake, RB boost, A slide. C camera, Shift boost, Space slide, R reset, Esc pause.` +
      (prefs.gearbox === 'manual' ? ' Q / E shift down and up. Shift down to reverse.' : ' Hold brake at a stop to reverse.');
    section.querySelector('.touch-shift').hidden = prefs.gearbox !== 'manual';
  }
  function updateLesson(telemetry) {
    if (lesson >= 4) { tip.hidden = true; return; }
    const messages = [
      '1 / 4 · Accelerate to 30 km/h.',
      '2 / 4 · Steer while moving.',
      '3 / 4 · Brake until you are below 10 km/h.',
      '4 / 4 · Accelerate to 80 km/h.'
    ];
    const achieved = [telemetry.speed >= 30, telemetry.speed >= 15 && telemetry.steer > 0.06,
      telemetry.braking && telemetry.speed < 10, telemetry.speed >= 80];
    if (achieved[lesson]) {
      lesson++;
      if (lesson === 4) { options.onTutorialComplete(); tip.hidden = true; return; }
    }
    tip.hidden = false;
    section.querySelector('[data-lesson]').textContent = messages[lesson];
  }
  const drive = createDrive(canvas, section, {
    car: options.car, paint: options.paint, preferences: prefs, sound: options.sound, trackId: track.id,
    quality: options.quality, clarity: options.clarity, tier: options.tier, seed: options.seed, exclude: options.exclude,
    onPause: () => pause(), onCamera: camera => {
      section.querySelector('[data-drive=camera]').textContent = `${camera} · C`;
    }, onTelemetry: telemetry => {
      updateLesson(telemetry);
      const [x, y] = map.point(telemetry.progress);
      const dot = section.querySelector('[data-map-car]');
      dot.setAttribute('cx', x); dot.setAttribute('cy', y);
      section.querySelector('[data-speed-arc]').setAttribute('stroke-dashoffset', 100-Math.min(100, telemetry.speed/340*100));
      const race = telemetry.race, countdown = section.querySelector('[data-countdown]');
      countdown.hidden = !race || !race.countdown || paused;
      if (race) {
        countdown.textContent = race.countdown;
        const position = race.standings.findIndex(r => r.player)+1;
        section.querySelector('[data-position]').textContent = position + ' / ' + race.standings.length;
        section.querySelector('[data-lap]').textContent = 'LAP ' + race.lap + ' / ' + race.laps;
        section.querySelector('[data-time]').textContent = formatTime(race.elapsed);
        const order = section.querySelector('[data-race-order]');
        const signature = race.standings.map(r => r.name).join('|');
        if (order.dataset.order !== signature) {
          order.dataset.order = signature;
          order.replaceChildren(...race.standings.map((r, i) => {
            const row = document.createElement('div');
            row.className = r.player ? 'is-player' : '';
            const place = document.createElement('b'); place.textContent = i+1;
            const club = CLUBS[r.club];
            if (club?.logo) {
              const logo = document.createElement('img');
              logo.src = import.meta.env.BASE_URL + 'club-logos/' + club.logo;
              logo.alt = club.name; row.append(place, logo);
            } else row.append(place);
            const name = document.createElement('span'); name.textContent = r.name; row.append(name);
            return row;
          }));
        }
      }
    },
    onFinish: result => {
      finished = true; paused = true; overlay.hidden = false;
      section.querySelector('[data-drive-title]').textContent = 'Race complete';
      status.textContent = track.name + ' · Position ' + result.position + ' of ' + result.total + ' · ' + formatTime(result.elapsed);
      resume.textContent = 'Race again →';
      const next = options.onFinish?.(result);
      if (next) drive.updateRaceOptions(next);
    }
  });
  function pause() {
    if (disposed) return;
    paused = true; drive.setPaused(true); overlay.hidden = false;
    section.querySelector('[data-drive-title]').textContent = ready ? 'Session paused' : track.name;
    resume.textContent = ready ? 'Resume session →' : mode === 'race' ? 'Start race →' : 'Start free drive →';
  }
  function start() {
    if (!ready) return;
    if (finished) { drive.reset(); finished = false; }
    paused = false; overlay.hidden = true; drive.setPaused(false); canvas.focus();
  }
  sessionSelect.onchange = () => {
    mode = sessionSelect.value; drive.setMode(mode); finished = false;
    section.querySelector('[data-race-order]').hidden = mode !== 'race';
    resume.textContent = mode === 'race' ? 'Start race →' : 'Start free drive →';
    updateControls();
  };
  selects.find(select => select.name === 'track').onchange = event => {
    track = getTrack(event.currentTarget.value);
    map = circuitMap(track.id);
    drive.setTrack(track.id);
    const paths = section.querySelectorAll('.track-map path');
    paths.forEach(path => path.setAttribute('d', map.path));
    section.querySelector('[data-track-name]').textContent = track.name;
    section.querySelector('[data-drive-title]').textContent = track.name;
    section.querySelector('[data-track-region]').textContent = track.region;
    section.querySelector('[data-track-difficulty]').textContent = track.difficulty;
    section.querySelector('[data-track-description]').textContent = track.description;
    status.textContent = ready ? `Race five rivals over ${track.laps} laps or explore the circuit in free drive.` : 'Loading your car…';
    resume.textContent = mode === 'race' ? 'Start race →' : 'Start free drive →';
    options.onTrackChange?.(track);
  };
  selects.filter(select => select !== sessionSelect && select.name !== 'track').forEach(select => select.onchange = () => {
    prefs = normalizeDriveSettings({ ...prefs, [select.name]: select.value });
    drive.setPreferences(prefs); updateControls(); options.onPreferences(prefs);
  });
  section.querySelectorAll('[data-drive]').forEach(button => button.onclick = () => {
    switch (button.dataset.drive) {
      case 'pause': pause(); break;
      case 'camera': drive.cycleCamera(); if (!paused) canvas.focus(); break;
      case 'resume': start(); break;
      case 'reset': drive.reset(); finished = false; if (!paused) canvas.focus(); break;
      case 'lesson': lesson = 0; tip.hidden = true; start(); break;
      case 'skip-lesson': lesson = 4; tip.hidden = true; canvas.focus(); break;
      case 'up': drive.shiftControl(1); break;
      case 'down': drive.shiftControl(-1); break;
      case 'exit': options.onExit(); break;
    }
  });
  const touchPointers = new Map();
  section.querySelectorAll('[data-touch]').forEach(button => {
    button.addEventListener('pointerdown', event => {
      event.preventDefault(); button.setPointerCapture(event.pointerId);
      touchPointers.set(event.pointerId, button.dataset.touch);
      drive.touchControl(button.dataset.touch, true);
    });
    const release = event => {
      const key = touchPointers.get(event.pointerId);
      if (key) { drive.touchControl(key, false); touchPointers.delete(event.pointerId); }
    };
    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
    button.addEventListener('lostpointercapture', release);
  });
  const escape = event => {
    if (event.code !== 'Escape') return;
    event.preventDefault(); event.stopPropagation();
    if (paused) start(); else pause();
  };
  document.addEventListener('keydown', escape, true);
  updateControls();
  drive.ready.then(() => {
    if (disposed) return;
    ready = true; resume.disabled = false;
    status.textContent = `Race five rivals over ${track.laps} laps or explore ${track.name} in free drive.`;
  }).catch(error => {
    console.error('Practice loading failed', error);
    if (!disposed) status.textContent = 'The car could not be loaded. Exit and try again.';
  });
  return {
    dispose() {
      disposed = true; document.removeEventListener('keydown', escape, true);
      drive.dispose(); section.innerHTML = '';
    }
  };
}
