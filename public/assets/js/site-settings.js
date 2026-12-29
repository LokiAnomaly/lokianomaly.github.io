/* Extra ORP settings. main.js applies the env_* and ui_reduced_motion values. */
(() => {
  const root = document.getElementById('settings');
  if (!root || typeof ORP_SYNC === 'undefined') return;
  const get = key => ORP_SYNC.load(key, ORP_SYNC.default(key));
  const inspector = document.getElementById('state-inspector');

  const paint = () => root.querySelectorAll('.cfg-range').forEach(el =>
    el.style.setProperty('--p', (el.value - el.min) / (el.max - el.min)));
  root.addEventListener('input', paint);
  /* Other scripts move the drift slider, so repaint after they have run. */
  window.addEventListener('orp-settings-update', () => requestAnimationFrame(paint));
  window.addEventListener('load', paint);

  const apply = () => {
    document.documentElement.classList.toggle('orp-potato-mode', !!get('env_potato_mode'));
    const hud = document.getElementById('cc-overlay');
    if (hud) hud.dataset.side = get('ui_overlay_side');
  };
  const sync = () => {
    root.querySelectorAll('[data-key]').forEach(el => {
      const key = el.dataset.key, value = get(key);
      if (el.type === 'checkbox') { el.checked = !!value; return; }
      el.value = value;
      root.querySelector(`[data-out="${key}"]`).textContent = value;
    });
    root.querySelectorAll('[data-side]').forEach(btn => {
      const active = btn.dataset.side === get('ui_overlay_side');
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    inspector.textContent = Object.entries(ORP_SYNC.snapshot())
      .map(([k, v]) => `orp_${k} = ${JSON.stringify(v)}`).join('\n');
    paint();
    apply();
  };
  root.addEventListener('input', event => {
    const el = event.target, key = el.dataset.key;
    if (!key) return;
    ORP_SYNC.save(key, el.type === 'checkbox' ? el.checked : Number(el.value));
    sync();
  });
  root.addEventListener('click', event => {
    const btn = event.target.closest('[data-side]');
    if (!btn) return;
    ORP_SYNC.save('ui_overlay_side', btn.dataset.side);
    sync();
  });
  window.addEventListener('orp-settings-update', sync);
  /* The existing reset buttons do not announce every key, so re-read after them. */
  ['cfg-reset-all-btn', 'cfg-clear-storage-btn'].forEach(id =>
    document.getElementById(id)?.addEventListener('click', () => setTimeout(sync, 0)));
  sync();
  window.addEventListener('load', apply);
})();
