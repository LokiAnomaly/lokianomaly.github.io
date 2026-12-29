/* Extra ORP settings. main.js applies the env_* and ui_reduced_motion values. */
(() => {
  const root = document.getElementById('extra-settings');
  if (!root || typeof ORP_SYNC === 'undefined') return;
  const get = key => ORP_SYNC.load(key, ORP_SYNC.default(key));
  const inspector = document.getElementById('state-inspector');

  const apply = () => {
    document.documentElement.classList.toggle('orp-potato-mode', !!get('env_potato_mode'));
    const hud = document.getElementById('cc-overlay');
    if (hud) hud.dataset.side = get('ui_overlay_side');
  };
  const sync = () => {
    root.querySelectorAll('[data-key]').forEach(el => {
      const value = get(el.dataset.key);
      if (el.type === 'checkbox') el.checked = !!value; else el.value = value;
      const out = el.parentNode.querySelector('output');
      if (out) out.textContent = el.value;
    });
    inspector.textContent = Object.entries(ORP_SYNC.snapshot())
      .map(([k, v]) => `orp_${k} = ${JSON.stringify(v)}`).join('\n');
    apply();
  };
  root.addEventListener('input', event => {
    const el = event.target, key = el.dataset.key;
    if (!key) return;
    ORP_SYNC.save(key, el.type === 'checkbox' ? el.checked : el.tagName === 'SELECT' ? el.value : Number(el.value));
    sync();
  });
  window.addEventListener('orp-settings-update', sync);
  /* The existing reset buttons do not announce every key, so re-read after them. */
  ['cfg-reset-all-btn', 'cfg-clear-storage-btn'].forEach(id =>
    document.getElementById(id)?.addEventListener('click', () => setTimeout(sync, 0)));
  sync();
  window.addEventListener('load', apply);
})();
