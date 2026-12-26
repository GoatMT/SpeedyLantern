import './style.css';
import { createCareer, DEFAULT_SETTINGS, normalizeSettings } from './career.js';
import { loadProgress, saveProgress } from './storage.js';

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
let state = { career: null, settings: { ...DEFAULT_SETTINGS } };
let showroom, page = 'home';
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
      <button data-page="home">Overview</button><button data-page="career">Career</button><button data-page="garage">Garage</button><button data-page="settings">Settings</button>
    </nav>
    <div class="status"><i></i><span>PRE-SEASON</span></div>
  </header>
  <main>
    <section id="home" class="page">
      <div class="hero">
        <div class="hero-art" aria-label="Interactive 3D Formula car showroom">
          <div class="art-halo"></div><div class="art-grid"></div>
          <canvas id="showroom" tabindex="0" aria-label="Drag to rotate the 3D car showroom"></canvas>
          <div id="scene-error" hidden>3D showroom is unavailable in this browser.</div>
          <div class="art-caption"><span class="caption-line"></span> SHOWROOM / SL–01</div>
        </div>
        <div class="hero-copy">
          <div class="eyebrow"><span></span> FORMULA MOTORSPORT</div>
          <h1>SPEEDY<br/><em>LANTERN</em></h1>
          <p>Build your career. Own the circuit.</p>
          <div class="hero-actions"><button class="primary" id="start-career">Create career <b>→</b></button><button class="secondary" data-page="career">Career details</button></div>
        </div>
      </div>
      <div class="section-heading"><div><div class="eyebrow"><span></span> THE EXPERIENCE</div><h2>Inside Speedy Lantern</h2></div><span class="edition">DEVELOPMENT BUILD / 01</span></div>
      <div class="feature-grid">
        <button class="feature" data-page="career"><span class="feature-icon">${icon('trophy')}</span><span class="feature-text"><strong>Racing career</strong><small>Driver profile and tier progression</small></span>${arrow}</button>
        <button class="feature" data-page="garage"><span class="feature-icon">${icon('car')}</span><span class="feature-text"><strong>Garage</strong><small>Vehicle collection and storage</small></span>${arrow}</button>
        <button class="feature" id="tutorial"><span class="feature-icon">${icon('book')}</span><span class="feature-text"><strong>Getting started</strong><small>Explore the showroom controls</small></span>${arrow}</button>
      </div>
    </section>
    <section id="career" class="page inner" hidden></section>
    <section id="garage" class="page inner" hidden></section>
    <section id="settings" class="page inner" hidden></section>
  </main>
  <footer><span>SPEEDY LANTERN <b> / </b> MOTORSPORT</span><span>BUILD 0.1 · PHASE 1</span></footer>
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
      dialog.close(); navigate('career'); toast('Career saved on this device.');
    } catch (error) { content.querySelector('.error').textContent = error.message || 'Unable to save career.'; }
  };
}
function renderPages() {
  const c = state.career;
  document.querySelector('#career').innerHTML = `<div class="eyebrow"><span></span> CAREER</div><h2>${c ? escapeHTML(c.driver.name) : 'Your racing career'}</h2>
    <p>${c ? 'Your driver profile is saved on this device.' : 'Create a driver profile to begin your journey through the tiers.'}</p>
    ${c ? `<div class="metrics"><div><small>RACING TIER</small><strong>${escapeHTML(c.tier)}</strong></div><div><small>BALANCE</small><strong>$${Number(c.money).toLocaleString('en-US')}</strong></div><div><small>RACE WINS</small><strong>${Number(c.wins)}</strong></div></div>` : '<button class="primary" id="create-profile">Create career →</button>'}
    <p class="note">Race events and promotions arrive in later phases.</p>`;
  document.querySelector('#create-profile')?.addEventListener('click', careerDialog);
  document.querySelector('#garage').innerHTML = `<div class="eyebrow"><span></span> GARAGE</div><h2>Vehicle collection</h2><p>Your garage currently holds ${c?.cars?.length || 0} vehicles.</p><div class="empty-state">${icon('car')}<strong>Garage development is planned</strong><p>Car purchases, houses and garage space will arrive with the vehicle and housing phases.</p></div><button class="secondary" data-page="home">Return to showroom</button>`;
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
function navigate(next) {
  if (!['home','career','garage','settings'].includes(next)) return;
  page = next;
  document.querySelectorAll('.page').forEach(el => { el.hidden = el.id !== next; });
  document.querySelectorAll('nav [data-page]').forEach(el => {
    if (el.dataset.page === next) el.setAttribute('aria-current', 'page'); else el.removeAttribute('aria-current');
  });
  if (next === 'home') window.dispatchEvent(new Event('resize'));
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
    if (saved.career?.version === 1 && saved.career.driver?.name) state.career = saved.career;
  }
} catch { toast('Saved progress could not be loaded.'); }
renderPages(); navigate('home');
try {
  const { createShowroom } = await import('./showroom.js');
  showroom = createShowroom(document.querySelector('#showroom'), state.settings);
} catch (error) {
  console.error('Showroom initialization failed', error);
  document.querySelector('#scene-error').hidden = false;
  document.querySelector('#showroom').hidden = true;
}
