import './style.css';
import './racing-ui.css';
import { createCareer, DEFAULT_SETTINGS, normalizeSettings, applyRaceResult } from './career.js';
import { clearProgress, loadProgress, saveProgress } from './storage.js';
import { CARS } from './cars.js';
import { HOUSES, garageCapacity, purchase, rentalPrice } from './garage.js';
import { DEFAULT_TRACK, TRACK_LIST, getTrack } from './tracks.js';
import { createUserWithEmailAndPassword, EmailAuthProvider, onAuthStateChanged, reauthenticateWithCredential,
  sendPasswordResetEmail, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { firebaseAuth } from './firebase.js';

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
const defaultState = () => ({ career: null, settings: { ...DEFAULT_SETTINGS }, selectedCar: 'SL-03',
  selectedTrack: DEFAULT_TRACK, paints: {}, driveSettings: { layout: 'wasd', gearbox: 'automatic', weather: 'dry' }, driveTutorialComplete: false });
let state = defaultState();
let showroom, driveSession, selectShowroomCar, page = null;
let currentUser = null, cloudReady = false, cloudSyncing = false, cloudDirty = false, authGeneration = 0, foregroundUnsubscribe = null;
let saveQueue = Promise.resolve(), stateRevision = 0;
function persist() {
  stateRevision++;
  const snapshot = structuredClone(state);
  const userId = currentUser?.uid;
  const syncToCloud = !!userId && cloudReady;
  if (userId && !syncToCloud) cloudDirty = true;
  saveQueue = saveQueue.catch(() => {}).then(async () => {
    await saveProgress(snapshot);
    if (!syncToCloud || currentUser?.uid !== userId) return;
    try {
      const { saveCloudProgress } = await import('./cloud-storage.js');
      await saveCloudProgress(userId, snapshot);
      cloudDirty = false;
      persist.cloudWarningShown = false;
    } catch (error) {
      cloudDirty = true;
      console.warn('Cloud progress save failed; local progress is safe.', error);
      if (!persist.cloudWarningShown) {
        persist.cloudWarningShown = true;
        toast('Cloud sync paused. Your progress is still saved on this device.');
      }
    }
  });
  return saveQueue;
}

function restoreProgress(saved, replace = false) {
  if (!saved || typeof saved !== 'object') return;
  if (replace) state = defaultState();
  state.settings = normalizeSettings(saved.settings);
  if (saved.driveSettings) state.driveSettings = saved.driveSettings;
  if (saved.selectedTrack) state.selectedTrack = getTrack(saved.selectedTrack).id;
  state.driveTutorialComplete = saved.driveTutorialComplete === true;
  if (saved.paints && typeof saved.paints === 'object') {
    for (const id of Object.keys(CARS)) if (/^#[0-9a-f]{6}$/i.test(saved.paints[id] || '')) state.paints[id] = saved.paints[id];
  }
  if (Object.hasOwn(CARS, saved.selectedCar)) state.selectedCar = saved.selectedCar;
  if (saved.career?.version === 1 && saved.career.driver?.name) state.career = saved.career;
}

app.innerHTML = `
  <header class="topbar">
    <button class="brand" data-page="home" aria-label="Speedy Lantern home"><span class="brand-mark">${mark}</span><span>SPEEDY<span class="brand-light">LANTERN</span><small>MOTORSPORT</small></span></button>
    <nav aria-label="Main navigation">
      <button data-page="home">Overview</button><button data-page="career">Career</button><button data-page="garage">Garage</button><button data-page="drive">Race</button><button data-page="settings">Settings</button>
    </nav>
    <div class="status"><i></i><span>CIRCUIT OPEN</span></div>
    <button id="account-button" class="account-button" type="button">Sign in</button>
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
        <div class="location-tag"><span class="location-marker">⌖</span><label class="home-track-picker"><small>SELECTED CIRCUIT</small>
          <select id="home-track-select" aria-label="Select circuit">${TRACK_LIST.map(track => `<option value="${track.id}">${track.name}</option>`).join('')}</select>
        </label></div>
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
  <footer><span>SPEEDY LANTERN <b> / </b> MOTORSPORT</span><span id="footer-track">LANTERN PARK</span><a href="${import.meta.env.BASE_URL}privacy.html">Privacy &amp; data</a></footer>
  <dialog id="dialog"><div id="dialog-content"></div></dialog>
  <div class="toast" role="status" aria-live="polite"></div>`;

const dialog = document.querySelector('#dialog');
const content = document.querySelector('#dialog-content');
function toast(message) {
  const el = document.querySelector('.toast');
  el.textContent = message; el.classList.add('visible');
  clearTimeout(toast.timer); toast.timer = setTimeout(() => el.classList.remove('visible'), 3500);
}
function blockWhileCloudSyncs() {
  if (!cloudSyncing) return false;
  toast('Loading your cloud save. Try again in a moment.');
  return true;
}
function showDialog(html) {
  content.innerHTML = `<button class="close" aria-label="Close dialog">×</button>${html}`;
  content.querySelector('.close').onclick = () => dialog.close();
  if (!dialog.open) dialog.showModal();
}
function updateAccountButton() {
  const button = document.querySelector('#account-button');
  button.textContent = currentUser ? 'Account' : 'Sign in';
  button.setAttribute('aria-label', currentUser ? `Account for ${currentUser.email || 'driver'}` : 'Sign in or create an account');
}
function updateAccountConnectionStatus() {
  const status = content.querySelector('.account-sync span:last-child');
  if (status) status.textContent = cloudReady ? 'Cloud saves are connected.'
    : cloudSyncing ? 'Connecting to cloud saves…' : 'Local saves are active; cloud setup is not connected yet.';
  const description = content.querySelector('.account-sync + p');
  if (description) description.textContent = cloudReady
    ? 'Race alerts can notify you after a result is saved, even when the game is closed.'
    : 'Connect cloud saves before registering race alerts.';
  const enable = content.querySelector('#enable-race-alerts');
  const disable = content.querySelector('#disable-race-alerts');
  const check = content.querySelector('#check-firebase');
  const remove = content.querySelector('#account-delete');
  if (enable) enable.disabled = !cloudReady;
  if (disable) disable.disabled = !cloudReady;
  if (check) check.disabled = !cloudReady;
  if (remove) remove.disabled = cloudSyncing;
}
function authErrorMessage(error) {
  return ({
    'auth/email-already-in-use': 'An account already uses that email address.',
    'auth/invalid-email': 'Enter a valid email address.',
    'auth/invalid-credential': 'That email and password did not match.',
    'auth/wrong-password': 'That password did not match.',
    'auth/requires-recent-login': 'Sign in again before continuing.',
    'auth/user-disabled': 'This account is disabled. Contact support.',
    'auth/weak-password': 'Choose a stronger password.',
    'auth/too-many-requests': 'Too many attempts. Wait a little, then try again.',
    'auth/network-request-failed': 'Firebase could not connect. Check your connection and try again.'
  })[error?.code] || 'Firebase could not complete that request. Try again.';
}
function accountDialog(mode = 'sign-in') {
  if (currentUser) {
    showDialog(`<div class="eyebrow"><span></span> DRIVER ACCOUNT</div><h2>Account</h2>
      <p class="account-email">${escapeHTML(currentUser.email || 'Signed in')}</p>
      <div class="account-sync"><span class="account-sync-dot ${cloudReady ? 'is-ready' : ''}"></span>
        <span>${cloudReady ? 'Cloud saves are connected.' : cloudSyncing ? 'Connecting to cloud saves…' : 'Local saves are active; cloud setup is not connected yet.'}</span></div>
      <p>${cloudReady ? 'Race alerts can notify you after a result is saved, even when the game is closed.' : 'Connect cloud saves before registering race alerts.'}</p>
      <p class="error" role="alert" data-account-feedback></p>
      <p class="setup-check" role="status" data-service-check></p>
      <div class="account-actions"><button class="primary" id="enable-race-alerts" ${cloudReady ? '' : 'disabled'}>Enable race alerts</button>
        <button class="secondary" id="disable-race-alerts" ${cloudReady ? '' : 'disabled'}>Turn off race alerts</button>
        <button class="secondary" id="check-firebase" ${cloudReady ? '' : 'disabled'}>Check Firebase services</button>
        <button class="secondary" id="account-sign-out">Sign out</button>
        <button class="danger" id="account-delete" ${cloudSyncing ? 'disabled' : ''}>Delete account and saves</button></div>
      <p class="account-privacy">Account and save details: <a href="${import.meta.env.BASE_URL}privacy.html">Privacy &amp; data</a></p>`);
    content.querySelector('#enable-race-alerts').onclick = async event => {
      const button = event.currentTarget; button.disabled = true;
      try {
        const { enableRaceAlerts } = await import('./push.js');
        await enableRaceAlerts(currentUser.uid);
        dialog.close(); toast('Race alerts enabled on this browser.');
      } catch (error) {
        content.querySelector('[data-account-feedback]').textContent = error.message || 'Could not enable race alerts.';
      } finally { if (button.isConnected) button.disabled = false; }
    };
    content.querySelector('#disable-race-alerts').onclick = async event => {
      const button = event.currentTarget; button.disabled = true;
      try {
        const { disableRaceAlerts } = await import('./push.js');
        await disableRaceAlerts(currentUser.uid);
        dialog.close(); toast('Race alerts turned off on this browser.');
      } catch (error) {
        content.querySelector('[data-account-feedback]').textContent = error.message || 'Could not turn off race alerts.';
      } finally { if (button.isConnected) button.disabled = false; }
    };
    content.querySelector('#check-firebase').onclick = async event => {
      const button = event.currentTarget;
      const result = content.querySelector('[data-service-check]');
      button.disabled = true; result.textContent = 'Checking account, cloud save and notification services…';
      try {
        const { checkFirebaseServices } = await import('./cloud-storage.js');
        const { isRaceAlertsSupported } = await import('./push.js');
        const server = await checkFirebaseServices();
        const browserSupportsPush = await isRaceAlertsSupported();
        result.textContent = browserSupportsPush
          ? `Firebase and the server are connected. Cloud profile ${server.cloudProfileExists ? 'found' : 'not found'}. This browser supports race alerts; enable them and complete a race to test delivery.`
          : 'Firebase and the server are connected, but this browser does not support web push.';
      } catch (error) {
        result.textContent = error?.code === 'functions/not-found'
          ? 'Cloud saves are connected, but the Firebase server check is not deployed yet.'
          : 'Could not reach the Firebase notification service. Check the Functions deployment and try again.';
      } finally { if (button.isConnected) button.disabled = false; }
    };
    content.querySelector('#account-sign-out').onclick = async () => {
      try { await signOut(firebaseAuth); dialog.close(); toast('Signed out. This device still keeps its local progress.'); }
      catch (error) { content.querySelector('[data-account-feedback]').textContent = authErrorMessage(error); }
    };
    content.querySelector('#account-delete').onclick = accountDeleteDialog;
    return;
  }

  const recovering = mode === 'reset';
  const creating = mode === 'create';
  const title = recovering ? 'Reset password' : creating ? 'Create your account' : 'Sign in';
  showDialog(`<div class="eyebrow"><span></span> DRIVER ACCOUNT</div><h2>${title}</h2>
    <p>${recovering ? 'We’ll send a password reset link to your email.' : 'Sign in to sync your career across devices. You can still race without an account.'}</p>
    <form id="account-form" class="account-form">
      <label>Email address<input type="email" name="email" required autocomplete="email" /></label>
      ${recovering ? '' : `<label>Password<input type="password" name="password" minlength="8" required autocomplete="${creating ? 'new-password' : 'current-password'}" /></label>`}
      ${creating ? '<label>Confirm password<input type="password" name="confirmPassword" minlength="8" required autocomplete="new-password" /></label>' : ''}
      <p class="error" role="alert" data-account-feedback></p>
      <button class="primary" type="submit">${recovering ? 'Send reset link' : creating ? 'Create account' : 'Sign in'} <b>→</b></button>
    </form>
    <div class="account-switch">${recovering
      ? '<button type="button" data-account-mode="sign-in">Back to sign in</button>'
      : `${creating ? 'Already have an account?' : 'New to Speedy Lantern?'} <button type="button" data-account-mode="${creating ? 'sign-in' : 'create'}">${creating ? 'Sign in' : 'Create an account'}</button>`}
      ${!creating && !recovering ? '<button type="button" data-account-mode="reset">Forgot password?</button>' : ''}</div>
    <p class="account-privacy">Account and save details: <a href="${import.meta.env.BASE_URL}privacy.html">Privacy &amp; data</a></p>`);
  content.querySelector('#account-form').onsubmit = async event => {
    event.preventDefault();
    const form = new FormData(event.currentTarget), email = String(form.get('email')).trim();
    const password = String(form.get('password') || '');
    const feedback = content.querySelector('[data-account-feedback]');
    const submit = event.currentTarget.querySelector('[type=submit]');
    submit.disabled = true; feedback.textContent = '';
    try {
      if (recovering) {
        await sendPasswordResetEmail(firebaseAuth, email);
        dialog.close(); toast('Password reset email sent.');
      } else if (creating) {
        if (password !== form.get('confirmPassword')) throw new Error('Passwords do not match.');
        await createUserWithEmailAndPassword(firebaseAuth, email, password);
        dialog.close(); toast('Account created. Syncing your career.');
      } else {
        await signInWithEmailAndPassword(firebaseAuth, email, password);
        dialog.close(); toast('Signed in. Loading your cloud save.');
      }
    } catch (error) { feedback.textContent = error.message === 'Passwords do not match.' ? error.message : authErrorMessage(error); }
    finally { if (submit.isConnected) submit.disabled = false; }
  };
  content.querySelectorAll('[data-account-mode]').forEach(button => {
    button.onclick = () => accountDialog(button.dataset.accountMode);
  });
}
function accountDeleteDialog() {
  if (!currentUser) return;
  const email = currentUser.email || '';
  showDialog(`<div class="eyebrow"><span></span> ACCOUNT REMOVAL</div><h2>Delete account?</h2>
    <p>This permanently deletes your Firebase account and cloud save. The save in this browser will also be removed. Local-only saves on other devices stay on those devices.</p>
    <form id="delete-account-form" class="account-form">
      <label>Password<input type="password" name="password" required autocomplete="current-password" /></label>
      <label>Type <strong>DELETE</strong> to confirm<input type="text" name="confirmation" required autocomplete="off" /></label>
      <p class="error" role="alert" data-account-feedback></p>
      <button class="danger" type="submit">Delete account permanently</button>
      <button class="secondary" type="button" id="cancel-account-delete">Keep my account</button>
    </form>`);
  content.querySelector('#cancel-account-delete').onclick = () => accountDialog();
  content.querySelector('#delete-account-form').onsubmit = async event => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const feedback = content.querySelector('[data-account-feedback]');
    const submit = event.currentTarget.querySelector('[type=submit]');
    if (form.get('confirmation') !== 'DELETE') {
      feedback.textContent = 'Type DELETE exactly to confirm.';
      return;
    }
    submit.disabled = true; feedback.textContent = '';
    try {
      const user = currentUser;
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(email, String(form.get('password'))));
      await user.getIdToken(true);
      try {
        const { disableRaceAlerts } = await import('./push.js');
        await disableRaceAlerts(user.uid);
      } catch (error) {
        console.warn('Browser notification registration cleanup will be completed by account deletion.', error);
      }
      const { deleteCloudAccount } = await import('./cloud-storage.js');
      await deleteCloudAccount();
      await signOut(firebaseAuth).catch(() => {});
      await saveQueue.catch(() => {});
      state = defaultState();
      cloudReady = false; cloudDirty = false; cloudSyncing = false;
      let localSaveRemoved = true;
      try { await clearProgress(); }
      catch (error) {
        localSaveRemoved = false;
        console.error('Cloud account was deleted, but the local save could not be removed.', error);
      }
      foregroundUnsubscribe?.(); foregroundUnsubscribe = null;
      dialog.close();
      renderPages();
      if (page !== 'home') navigate('home');
      toast(localSaveRemoved ? 'Account and saves deleted.' : 'Account deleted. Clear this site’s browser data to remove its local save.');
    } catch (error) {
      const code = error?.code || '';
      feedback.textContent = code === 'auth/invalid-credential' || code === 'auth/wrong-password'
        ? 'That password did not match.'
        : code === 'functions/failed-precondition'
          ? 'The security check expired. Sign in again and retry.'
          : code === 'functions/unauthenticated'
            ? 'Your sign-in expired. Sign in again and retry.'
            : error?.message || 'Could not delete the account. Try again.';
    } finally { if (submit.isConnected) submit.disabled = false; }
  };
}
function careerDialog() {
  if (blockWhileCloudSyncs()) return;
  showDialog(`<div class="eyebrow"><span></span> DRIVER PROFILE</div><h2>Create your career</h2>
    <p>Start in Bronze with $25,000. Your progress is saved on this device.</p>
    <form id="career-form"><label for="driver-name">Driver name</label><input id="driver-name" name="name" minlength="2" maxlength="24" required autocomplete="nickname" placeholder="Enter driver name" />
    <p class="error" role="alert"></p><button class="primary" type="submit">Create career <b>→</b></button></form>`);
  content.querySelector('form').onsubmit = async event => {
    event.preventDefault();
    if (blockWhileCloudSyncs()) return;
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
  const track = getTrack(state.selectedTrack);
  document.querySelector('#home-track-select').value = track.id;
  document.querySelector('#footer-track').textContent = track.name.toUpperCase();
  document.querySelector('.race-cta').innerHTML = `Drive ${escapeHTML(track.name)} <b>→</b>`;
  document.querySelector('#career').innerHTML = `<div class="eyebrow"><span></span> CAREER</div><h2>${c ? escapeHTML(c.driver.name) : 'Your racing career'}</h2>
    <p>${c ? 'Your driver profile is saved on this device.' : 'Create a driver profile to begin your journey through the tiers.'}</p>
    ${c ? `<div class="metrics"><div><small>RACING TIER</small><strong>${escapeHTML(c.tier)}</strong></div><div><small>BALANCE</small><strong>$${Number(c.money).toLocaleString('en-US')}</strong></div><div><small>RACE WINS</small><strong>${Number(c.wins)}</strong></div></div>` : '<button class="primary" id="create-profile">Create career →</button>'}
    ${c ? `<p class="note">${(c.raceHistory || []).length} races completed · Win races to advance through Bronze, Silver, Gold, Platinum and SSL.</p>
      <button class="primary" data-page="drive">Race at ${escapeHTML(track.name)} →</button>` : ''}`;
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
    if (blockWhileCloudSyncs()) return;
    try {
      const next = purchase(state.career, button.dataset.buyCar ? 'car' : 'house', button.dataset.buyCar || button.dataset.buyHouse);
      const previous = state.career; state.career = next;
      try { await persist(); } catch (error) { state.career = previous; throw error; }
      renderPages(); toast('Purchase saved.');
    } catch (error) { toast(error.message); }
  });
  garage.querySelectorAll('[data-preview], [data-equip]').forEach(button => button.onclick = async () => {
    if (blockWhileCloudSyncs()) return;
    const id = button.dataset.preview || button.dataset.equip;
    if (await selectShowroomCar?.(id, true)) {
      renderPages();
      if (button.dataset.preview) navigate('home');
      else toast('Car equipped.');
    }
  });
  garage.querySelectorAll('[data-paint]').forEach(input => input.onchange = async () => {
    if (blockWhileCloudSyncs()) {
      input.value = state.paints[input.dataset.paint] || CARS[input.dataset.paint].color;
      return;
    }
    state.paints[input.dataset.paint] = input.value;
    if (state.selectedCar === input.dataset.paint) await selectShowroomCar?.(state.selectedCar, false);
    try { await persist(); toast('Paint saved.'); } catch { toast('Could not save paint.'); }
  });
  const s = state.settings;
  document.querySelector('#settings').innerHTML = `<div class="eyebrow"><span></span> PREFERENCES</div><h2>Settings</h2>
    <form id="settings-form" class="settings-form">
      <label>Graphics quality<select name="quality">${['auto','low','high'].map(q => `<option value="${q}" ${s.quality === q ? 'selected' : ''}>${q[0].toUpperCase()+q.slice(1)}</option>`).join('')}</select></label>
      <label class="check"><input name="clarity" type="checkbox" ${s.clarity ? 'checked' : ''}/> Competitive clarity · keep track cues sharp</label>
      <label class="check"><input name="motion" type="checkbox" ${s.motion ? 'checked' : ''}/> Showroom camera motion</label>
      <label class="check"><input name="sound" type="checkbox" ${s.sound ? 'checked' : ''}/> Enable game audio when available</label>
      <button class="primary">Save settings →</button>
    </form>`;
  document.querySelector('#settings-form').onsubmit = async event => {
    event.preventDefault();
    if (blockWhileCloudSyncs()) return;
    const form = new FormData(event.currentTarget);
    state.settings = normalizeSettings({ quality: form.get('quality'), clarity: form.has('clarity'), motion: form.has('motion'), sound: form.has('sound') });
    showroom?.applySettings(state.settings);
    try { await persist(); toast('Settings saved.'); } catch { toast('Could not save settings on this device.'); }
  };
  document.querySelector('#start-career').innerHTML = c ? 'Continue career <b>→</b>' : 'Create career <b>→</b>';
}
async function syncCloudProgress(user, generation) {
  cloudSyncing = true;
  try {
    const { loadCloudProgress, saveCloudProgress } = await import('./cloud-storage.js');
    if (generation !== authGeneration || currentUser?.uid !== user.uid) return;
    const revisionAtStart = stateRevision;
    const cloudProgress = cloudDirty ? null : await loadCloudProgress(user.uid);
    if (generation !== authGeneration || currentUser?.uid !== user.uid) return;

    // A local edit during the read wins this handoff and is uploaded before sync is marked ready.
    if (cloudDirty || stateRevision !== revisionAtStart || !cloudProgress?.career) {
      let uploadedRevision;
      do {
        if (generation !== authGeneration || currentUser?.uid !== user.uid) return;
        uploadedRevision = stateRevision;
        await saveCloudProgress(user.uid, structuredClone(state));
      } while (stateRevision !== uploadedRevision);
    } else {
      restoreProgress(cloudProgress, true);
    }
    if (generation !== authGeneration || currentUser?.uid !== user.uid) return;
    cloudReady = true; cloudSyncing = false; cloudDirty = false; persist.cloudWarningShown = false;
    updateAccountConnectionStatus();
    await saveProgress(state);
    showroom?.setTrack(state.selectedTrack);
    if (selectShowroomCar) await selectShowroomCar(state.selectedCar, false);
    renderPages();
    if (globalThis.Notification?.permission === 'granted') {
      try {
        const { subscribeToRaceAlerts } = await import('./push.js');
        const unsubscribe = await subscribeToRaceAlerts(payload => {
          const title = payload.data?.title || payload.notification?.title || 'Speedy Lantern';
          const body = payload.data?.body || payload.notification?.body || '';
          toast(body ? `${title} · ${body}` : title);
        });
        if (generation !== authGeneration) unsubscribe();
        else foregroundUnsubscribe = unsubscribe;
      } catch (error) { console.warn('Foreground race alerts are unavailable.', error); }
    }
    toast('Cloud career loaded.');
  } catch (error) {
    if (generation !== authGeneration || currentUser?.uid !== user.uid) return;
    cloudReady = false; cloudSyncing = false;
    updateAccountConnectionStatus();
    console.warn('Cloud save is not ready; local progress remains available.', error);
    renderPages();
    toast('Signed in. Local saves are active; finish Firebase setup to enable cloud saves.');
  }
}
function navigate(next, rentalApproved = false) {
  if (blockWhileCloudSyncs()) return;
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
        car: state.selectedCar, paint: state.paints[state.selectedCar], preferences: state.driveSettings,
        trackId: state.selectedTrack,
        sound: state.settings.sound, quality: state.settings.quality, clarity: state.settings.clarity,
        tier: state.career?.tier || 'Bronze', seed: (state.career?.raceHistory?.length || 0)+1,
        exclude: state.career?.driver?.name || '',
        tutorialComplete: state.driveTutorialComplete,
        onFinish: result => {
          if (!state.career) return;
          state.career = applyRaceResult(state.career, result);
          persist().catch(() => toast('Could not save the race result.'));
          renderPages();
          return { tier: state.career.tier, seed: state.career.raceHistory.length+1, trackId: state.selectedTrack };
        },
        onTrackChange: track => {
          state.selectedTrack = track.id;
          showroom?.setTrack(track.id);
          renderPages();
          persist().catch(() => toast('Could not save the circuit selection.'));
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
document.querySelector('#account-button').onclick = () => accountDialog();
document.querySelector('#home-track-select').onchange = async event => {
  if (blockWhileCloudSyncs()) {
    event.currentTarget.value = state.selectedTrack;
    return;
  }
  const track = getTrack(event.currentTarget.value);
  state.selectedTrack = track.id;
  showroom?.setTrack(track.id);
  renderPages();
  try { await persist(); } catch { toast('Could not save the circuit selection.'); }
};
document.querySelector('#tutorial').onclick = () => showDialog(`<div class="eyebrow"><span></span> SHOWROOM GUIDE</div><h2>Explore the car</h2>
  <ol><li>Drag the showroom with your mouse or finger to rotate the camera.</li><li>Use the mouse wheel or pinch to zoom.</li><li>Open Settings to change graphics quality or pause the automatic camera movement.</li></ol>
  <button class="primary" id="guide-done">Got it →</button>`);
content.addEventListener('click', event => { if (event.target.closest('#guide-done')) dialog.close(); });

try {
  const saved = await loadProgress();
  restoreProgress(saved);
} catch { toast('Saved progress could not be loaded.'); }
renderPages(); navigate('home');
updateAccountButton();
onAuthStateChanged(firebaseAuth, user => {
  const previousUid = currentUser?.uid;
  authGeneration++;
  currentUser = user;
  cloudReady = false;
  cloudSyncing = !!user;
  updateAccountConnectionStatus();
  if (!user || previousUid !== user.uid) cloudDirty = false;
  foregroundUnsubscribe?.(); foregroundUnsubscribe = null;
  updateAccountButton();
  if (user) void syncCloudProgress(user, authGeneration);
});
window.addEventListener('online', () => {
  if (currentUser && (!cloudReady || cloudDirty)) void syncCloudProgress(currentUser, authGeneration);
});
try {
  const { createShowroom } = await import('./showroom.js');
  showroom = createShowroom(document.querySelector('#showroom'), state.settings, state.selectedTrack);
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
    if (save && blockWhileCloudSyncs()) return false;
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
