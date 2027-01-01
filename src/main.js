import './style.css';
import './racing-ui.css';
import { createCareer, DEFAULT_SETTINGS, normalizeSettings, applyRaceResult } from './career.js';
import { loadProgress, saveProgress } from './storage.js';
import { CARS } from './cars.js';
import { HOUSES, garageCapacity, purchase, rentalPrice } from './garage.js';
import { DEFAULT_TRACK_ID, TRACK_LIST } from './tracks.js';

const app = document.querySelector('#app');
const mark = `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M27 2 7 27h15l-2 19 22-28H27l3-16Z" fill="currentColor"/><path d="m9 35 9-3M32 10l8-3" stroke="currentColor" stroke-width="2"/></svg>`;
const arrow = '<span aria-hidden="true">↗</span>';
const icons = {
  flag: '<path d="M7 21V4m0 1c5-4 8 4 15 0v11c-7 4-10-4-15 0"/>',
  car: '<path d="m3 16 2-5 5-2 4-5h7l4 7 3 2v5H3Zm5 2a2 2 0 1 0 4 0m9 0a2 2 0 1 0 4 0"/>',
  trophy: '<path d="M9 4h14v7a7 7 0 0 1-14 0Zm0 2H4v3c0 4 3 6 6 6m13-9h5v3c0 4-3 6-6 6m-6 3v5m-6 3h12m-6-3v3"/>',
  book: '<path d="M16 7c-4-3-8-3-12-2v16c5-1 9 0 12 3 3-3 7-4 12-3V5c-4-1-8-1-12 2Zm0 0v17"/>'
};
const icon = key => `<svg viewBox="0 0 32 28" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[key]}</svg>`;
const escapeHTML = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let state = { career: null, settings: { ...DEFAULT_SETTINGS }, selectedCar: 'SL-03',
  trackId: DEFAULT_TRACK_ID, paints: {}, driveSettings: { layout: 'wasd', gearbox: 'automatic', weather: 'dry' }, driveTutorialComplete: false };
let showroom, driveSession, selectShowroomCar, page = null;
let saveQueue = Promise.resolve();
function persist() {
  const snapshot = structuredClone(state);
  saveQueue = saveQueue.catch(() => {}).then(() => saveProgress(snapshot));
  return saveQueue;
}

app.innerHTML = `
  <header class="topbar">
    <button class="brand" data-page="home" aria-label="Speedy Lantern home"><span class="brand-mark">${mark}</span><span>SPEEDY<span class="brand-light">LANTERN</span><small>MOTORSPORT</small></span></button>
    <nav aria-label="Main navigation">
      <button data-page="home">Overview</button><button data-page="career">Career</button><button data-page="garage">Garage</button><button data-page="drive">Race</button><button data-page="settings">Settings</button>
    </nav>
    <div class="status"><i></i><span>CIRCUIT OPEN</span></div>
  </header>
  <main>
    <section id="home" class="page race-home">
      <div class="home-scene">
        <canvas id="showroom" tabindex="0" aria-label="Drag to rotate the 3D car at Lantern Circuit"></canvas>
        <div id="scene-error" hidden>3D showroom is unavailable in this browser.</div>
      </div>
      <div class="home-shade"></div>
      <div class="race-home-content">
        <div class="race-kicker"><i></i> MOTORSPORT / VEHICLE SHOWCASE</div>
        <div class="car-index"><span id="car-class-label">GT3 CLASS</span> / <b id="car-index">03</b></div>
        <h1 id="car-title">Solstice GT3</h1>
        <p class="car-description" id="car-description">A track-focused GT racer with a sculpted body, sharp aero and a high-speed rear wing.</p>
        <div class="car-specs"><div><small>POWER</small><strong id="car-power">430 <em>kW</em></strong></div><div><small>WEIGHT</small><strong id="car-weight">1320 <em>kg</em></strong></div><div><small>CLASS</small><strong id="car-class">GT3</strong></div></div>
        <div class="hero-actions"><button class="primary race-cta" data-page="drive">Drive circuit <b>→</b></button><button class="secondary" id="start-career">Create career <b>→</b></button></div>
      </div>
      <div class="home-bottom">
        <div class="location-tag"><span class="location-marker">⌖</span><label><small>SELECT CIRCUIT</small><select id="track-select" aria-label="Select a circuit">${TRACK_LIST.map(track => `<option value="${track.id}">${track.name}</option>`).join('')}</select></label></div>
        <div class="car-selector" aria-label="Select a showcase car">
          <button data-car="SL-03" aria-pressed="true"><b>03</b><span>Solstice GT3</span></button>
          <button data-car="SL-01" aria-pressed="false"><b>01</b><span>Aurora GP</span></button>
          <button data-car="SL-02" aria-pressed="false"><b>02</b><span>Vesper F1</span></button>
        </div>
        <button class="guide-button" id="tutorial">ⓘ <span>Showroom guide</span></button>
      </div>
      <span class="orbit-hint">↔ &nbsp; DRAG TO ROTATE</span>
    </section>
    <section id="career" class="page inner" hidden></section>
    <section id="garage" class="page inner" hidden></section>
    <section id="settings" class="page inner" hidden></section>
    <section id="drive" class="page drive-page" hidden></section>
  </main>
  <footer><span>SPEEDY LANTERN <b> / </b> MOTORSPORT</span><span>LANTERN PARK</span></footer>
  <dialog id="dialog"><div id="dialog-content"></div></dialog>
  <div class="toast" role="status" aria-live="polite"></div>`;

const dialog = document.querySelector('#dialog');
const content = document.querySelector('#dialog-content');
function toast(message) {
  const el = document.querySelector('.toast');
  el.textContent = message; el.classList.add('visible');
  clearTimeout(toast.timer); toast.timer = setTimeout(() => el.classList.remove('visible'), 3500);
}
function showDialog(html) {
  content.innerHTML = `<button class="close" aria-label="Close dialog">×</button>${html}`;
  content.querySelector('.close').onclick = () => dialog.close();
  if (!dialog.open) dialog.showModal();
}
function careerDialog() {
  showDialog(`<div class="eyebrow"><span></span> DRIVER PROFILE</div><h2>Create your career</h2>
    <p>Start in Bronze with $25,000. Your progress is saved on this device.</p>
    <form id="career-form"><label for="driver-name">Driver name</label><input id="driver-name" name="name" minlength="2" maxlength="24" required autocomplete="nickname" placeholder="Enter driver name" />
    <p class="error" role="alert"></p><button class="primary" type="submit">Create career <b>→</b></button></form>`);
  content.querySelector('form').onsubmit = async event => {
    event.preventDefault();
    try {
      const career = createCareer(new FormData(event.currentTarget).get('name'));
      const previous = state.career;
      state.career = career;
      try { await persist(); } catch (error) { state.career = previous; throw error; }
      dialog.close(); renderPages(); navigate('career'); toast('Career saved on this device.');
    } catch (error) { content.querySelector('.error').textContent = error.message || 'Unable to save career.'; }
  };
}
function renderPages() {
  const c = state.career;
  document.querySelector('#career').innerHTML = `<div class="eyebrow"><span></span> CAREER</div><h2>${c ? escapeHTML(c.driver.name) : 'Your racing career'}</h2>
    <p>${c ? 'Your driver profile is saved on this device.' : 'Create a driver profile to begin your journey through the tiers.'}</p>
    ${c ? `<div class="metrics"><div><small>RACING TIER</small><strong>${escapeHTML(c.tier)}</strong></div><div><small>BALANCE</small><strong>$${Number(c.money).toLocaleString('en-US')}</strong></div><div><small>RACE WINS</small><strong>${Number(c.wins)}</strong></div></div>` : '<button class="primary" id="create-profile">Create career →</button>'}
    ${c ? `<p class="note">${(c.raceHistory || []).length} races completed · Win races to advance through Bronze, Silver, Gold, Platinum and SSL.</p>
      <button class="primary" data-page="drive">Race at Lantern Park →</button>` : ''}`;
  document.querySelector('#create-profile')?.addEventListener('click', careerDialog);
  const garage = document.querySelector('#garage');
  garage.innerHTML = `<div class="eyebrow"><span></span> PADDOCK</div><h2>Garage & properties</h2>
    <p>${c ? `$${Number(c.money).toLocaleString('en-US')} balance · ${c.cars.length} / ${garageCapacity(c)} garage spaces occupied` : 'Create a career to purchase cars and properties.'}</p>
    ${c ? `<h3>Vehicle collection</h3><div class="garage-grid">${Object.entries(CARS).map(([id, car]) => {
      const owned = c.cars.includes(id), selected = state.selectedCar === id;
      return `<article class="garage-card"><div class="garage-art">
        <img src="${import.meta.env.BASE_URL}thumbnails/${id}.png" alt="${car.name} in its factory livery" loading="lazy"/></div>
        <small>${car.className} / ${id}</small><h4>${car.name}</h4><p>${car.power} kW · ${car.weight} kg</p>
        <div class="garage-actions"><button class="secondary" data-preview="${id}">Preview</button>
        <button class="primary" ${owned ? `data-equip="${id}" ${selected ? 'disabled' : ''}` : `data-buy-car="${id}"`}>${owned ? selected ? 'Equipped' : 'Equip' : 'Buy $'+car.price.toLocaleString('en-US')}</button></div>
        ${owned ? `<label class="paint-control">Body paint <input type="color" data-paint="${id}" value="${state.paints[id] || car.color}"/></label>` : ''}</article>`;
    }).join('')}</div><h3>Properties</h3><div class="garage-grid">${Object.entries(HOUSES).map(([id, house]) =>
      `<article class="garage-card property-card"><small>GARAGE PROPERTY</small><h4>${house.name}</h4><p>${house.slots} additional spaces</p>
      <button class="primary" data-buy-house="${id}" ${c.houses.includes(id) ? 'disabled' : ''}>${c.houses.includes(id) ? 'Owned' : 'Buy $'+house.price.toLocaleString('en-US')}</button></article>`).join('')}</div>`
    : '<button class="primary" id="garage-career">Create career →</button>'}
    <button class="secondary" data-page="home">Return to showroom</button>`;
  garage.querySelector('#garage-career')?.addEventListener('click', careerDialog);
  garage.querySelectorAll('[data-buy-car], [data-buy-house]').forEach(button => button.onclick = async () => {
    try {
      const next = purchase(state.career, button.dataset.buyCar ? 'car' : 'house', button.dataset.buyCar || button.dataset.buyHouse);
      const previous = state.career; state.career = next;
      try { await persist(); } catch (error) { state.career = previous; throw error; }
      renderPages(); toast('Purchase saved.');
    } catch (error) { toast(error.message); }
  });
  garage.querySelectorAll('[data-preview], [data-equip]').forEach(button => button.onclick = async () => {
    const id = button.dataset.preview || button.dataset.equip;
    if (await selectShowroomCar?.(id, true)) {
      renderPages();
      if (button.dataset.preview) navigate('home');
      else toast('Car equipped.');
    }
  });
  garage.querySelectorAll('[data-paint]').forEach(input => input.onchange = async () => {
    state.paints[input.dataset.paint] = input.value;
    if (state.selectedCar === input.dataset.paint) await selectShowroomCar?.(state.selectedCar, false);
    try { await persist(); toast('Paint saved.'); } catch { toast('Could not save paint.'); }
  });
  const s = state.settings;
  document.querySelector('#settings').innerHTML = `<div class="eyebrow"><span></span> PREFERENCES</div><h2>Settings</h2>
    <form id="settings-form" class="settings-form">
      <label>Graphics quality<select name="quality">${['auto','low','high'].map(q => `<option value="${q}" ${s.quality === q ? 'selected' : ''}>${q[0].toUpperCase()+q.slice(1)}</option>`).join('')}</select></label>
      <label class="check"><input name="motion" type="checkbox" ${s.motion ? 'checked' : ''}/> Showroom camera motion</label>
      <label class="check"><input name="sound" type="checkbox" ${s.sound ? 'checked' : ''}/> Enable game audio when available</label>
      <button class="primary">Save settings →</button>
    </form>`;
  document.querySelector('#settings-form').onsubmit = async event => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    state.settings = normalizeSettings({ quality: form.get('quality'), motion: form.has('motion'), sound: form.has('sound') });
    showroom?.applySettings(state.settings);
    try { await persist(); toast('Settings saved.'); } catch { toast('Could not save settings on this device.'); }
  };
  document.querySelector('#start-career').innerHTML = c ? 'Continue career <b>→</b>' : 'Create career <b>→</b>';
}
function navigate(next, rentalApproved = false) {
  if (!['home','career','garage','settings','drive'].includes(next) || next === page) return;
  if (next === 'drive' && state.career && !state.career.cars.includes(state.selectedCar) && !rentalApproved) {
    const fee = rentalPrice(state.selectedCar, state.career.tier);
    showDialog(`<div class="eyebrow"><span></span> RACE RENTAL</div><h2>Rent ${CARS[state.selectedCar].name}</h2>
      <p>This car costs $${fee.toLocaleString('en-US')} to rent for this session.</p>
      <div class="hero-actions"><button class="primary" id="rent-car">Rent for $${fee.toLocaleString('en-US')}</button>
      <button class="secondary" id="rent-garage">Open garage</button></div>`);
    content.querySelector('#rent-garage').onclick = () => { dialog.close(); navigate('garage'); };
    content.querySelector('#rent-car').onclick = async () => {
      const previous = state.career;
      state.career = { ...previous, money: previous.money-fee };
      try {
        await persist(); dialog.close(); renderPages(); navigate('drive', true);
      } catch { state.career = previous; toast('Could not save the rental.'); }
    };
    return;
  }
  if (page === 'drive') {
    driveSession?.dispose(); driveSession = null;
    document.body.classList.remove('driving');
    showroom?.setActive(true);
  }
  page = next;
  if (next !== 'drive') showroom?.setActive(next === 'home');
  document.querySelectorAll('.page').forEach(el => { el.hidden = el.id !== next; });
  document.querySelectorAll('nav [data-page]').forEach(el => {
    if (el.dataset.page === next) el.setAttribute('aria-current', 'page'); else el.removeAttribute('aria-current');
  });
  if (next === 'home') window.dispatchEvent(new Event('resize'));
  if (next === 'drive') {
    document.body.classList.add('driving');
    showroom?.setActive(false);
    const section = document.querySelector('#drive');
    section.innerHTML = '<div class="drive-loading">Loading test facility…</div>';
    import('./drive-ui.js').then(({ mountDrive }) => {
      if (page !== 'drive') return;
      driveSession = mountDrive(section, {
        car: state.selectedCar, paint: state.paints[state.selectedCar], preferences: state.driveSettings, trackId: state.trackId,
        sound: state.settings.sound, quality: state.settings.quality,
        tier: state.career?.tier || 'Bronze', seed: (state.career?.raceHistory?.length || 0)+1,
        exclude: state.career?.driver?.name || '',
        tutorialComplete: state.driveTutorialComplete,
        onFinish: result => {
          if (!state.career) return;
          state.career = applyRaceResult(state.career, result);
          persist().catch(() => toast('Could not save the race result.'));
          renderPages();
          return { tier: state.career.tier, seed: state.career.raceHistory.length+1 };
        },
        onExit: () => navigate('home'),
        onPreferences: prefs => { state.driveSettings = prefs; persist().catch(() => toast('Could not save driving settings.')); },
        onTutorialComplete: () => { state.driveTutorialComplete = true; persist().catch(() => {}); }
      });
    }).catch(error => {
      console.error('Practice initialization failed', error);
      navigate('home'); toast('Could not start the test facility.');
    });
  }
}
document.addEventListener('click', event => {
  const target = event.target.closest('[data-page]');
  if (target) navigate(target.dataset.page);
});
document.querySelector('#start-career').onclick = () => state.career ? navigate('career') : careerDialog();
document.querySelector('#tutorial').onclick = () => showDialog(`<div class="eyebrow"><span></span> SHOWROOM GUIDE</div><h2>Explore the car</h2>
  <ol><li>Drag the showroom with your mouse or finger to rotate the camera.</li><li>Use the mouse wheel or pinch to zoom.</li><li>Open Settings to change graphics quality or pause the automatic camera movement.</li></ol>
  <button class="primary" id="guide-done">Got it →</button>`);
content.addEventListener('click', event => { if (event.target.closest('#guide-done')) dialog.close(); });

try {
  const saved = await loadProgress();
  if (saved) {
    state.settings = normalizeSettings(saved.settings);
    if (TRACK_LIST.some(track => track.id === saved.trackId)) state.trackId = saved.trackId;
    if (saved.driveSettings) state.driveSettings = saved.driveSettings;
    state.driveTutorialComplete = saved.driveTutorialComplete === true;
    if (saved.paints && typeof saved.paints === 'object') {
      for (const id of Object.keys(CARS)) if (/^#[0-9a-f]{6}$/i.test(saved.paints[id] || '')) state.paints[id] = saved.paints[id];
    }
    if (Object.hasOwn(CARS, saved.selectedCar)) state.selectedCar = saved.selectedCar;
    if (saved.career?.version === 1 && saved.career.driver?.name) state.career = saved.career;
  }
} catch { toast('Saved progress could not be loaded.'); }
renderPages(); navigate('home');
try {
  const { createShowroom } = await import('./showroom.js');
  showroom = createShowroom(document.querySelector('#showroom'), state.settings, state.trackId);
  const trackSelect = document.querySelector('#track-select');
  trackSelect.value = state.trackId;
  trackSelect.onchange = async () => {
    const previous = state.trackId;
    state.trackId = trackSelect.value;
    showroom.selectTrack(state.trackId);
    try { await persist(); }
    catch {
      state.trackId = previous;
      trackSelect.value = previous;
      showroom.selectTrack(previous);
      toast('Could not save the circuit selection.');
    }
  };
  const carButtons = [...document.querySelectorAll('[data-car]')];
  function markCar(id) {
    carButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.car === id)));
    const car = CARS[id];
    document.querySelector('#car-title').textContent = car.name;
    document.querySelector('#car-index').textContent = id.slice(-2);
    document.querySelector('#car-description').textContent = car.description;
    document.querySelector('#car-power').innerHTML = car.power + ' <em>kW</em>';
    document.querySelector('#car-weight').innerHTML = car.weight + ' <em>kg</em>';
    document.querySelector('#car-class').textContent = car.className;
    document.querySelector('#car-class-label').textContent = car.className.toUpperCase() + ' CLASS';
  }
  async function displayCar(id, save = false) {
    carButtons.forEach(button => { button.disabled = true; });
    try {
      if (await showroom.selectCar(id, state.paints[id])) {
        markCar(id);
        state.selectedCar = id;
        document.querySelector('#scene-error').hidden = true;
        if (save) await persist();
        return true;
      }
    } catch (error) {
      console.error('Car loading or saving failed', error);
      if (save) toast('Could not load or save the car selection.');
      else document.querySelector('#scene-error').hidden = false;
      return false;
    } finally {
      carButtons.forEach(button => { button.disabled = false; });
    }
  }
  selectShowroomCar = displayCar;
  carButtons.forEach(button => button.onclick = () => displayCar(button.dataset.car, true));
  await displayCar(state.selectedCar);
} catch (error) {
  console.error('Showroom initialization failed', error);
  document.querySelector('#scene-error').hidden = false;
  document.querySelector('#showroom').hidden = true;
}
