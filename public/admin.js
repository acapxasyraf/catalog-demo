// Admin behaviour: resize photos before upload, app icons from the logo, live theme preview.
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  function loadImage(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => resolve({ img, url });
      img.onerror = reject;
      img.src = url;
    });
  }
  const toBlob = (canvas, type, q) => new Promise((r) => canvas.toBlob(r, type, q));

  async function compress(file, max) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
    const { img, url } = await loadImage(file);
    URL.revokeObjectURL(url);
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    if (scale === 1 && file.size < 900_000) return file;
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * scale);
    c.height = Math.round(img.naturalHeight * scale);
    const ctx = c.getContext('2d');
    // JPEG, not WebP: WhatsApp and some mail apps skip WebP link previews. White behind transparent PNGs.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const blob = await toBlob(c, 'image/jpeg', 0.86);
    if (!blob || (scale === 1 && blob.size >= file.size)) return file;
    return new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
  }

  function setFiles(input, files) {
    const dt = new DataTransfer();
    files.forEach((f) => dt.items.add(f));
    input.files = dt.files;
  }

  // ----- Product photos -----
  $$('input[data-compress]').forEach((input) => {
    const max = Number(input.dataset.compress) || 1600;
    const preview = $('[data-preview]');
    const submit = input.form && $('button[type=submit]', input.form);
    const zone = input.closest('.dropzone');
    if (zone) {
      ['dragenter', 'dragover'].forEach((ev) => zone.addEventListener(ev, () => zone.classList.add('is-over')));
      ['dragleave', 'drop'].forEach((ev) => zone.addEventListener(ev, () => zone.classList.remove('is-over')));
    }
    input.addEventListener('change', async () => {
      const files = [...input.files];
      if (!files.length) return;
      if (submit) { submit.disabled = true; submit.dataset.label = submit.textContent; submit.textContent = 'Preparing photos…'; }
      const out = [];
      for (const f of files) {
        try { out.push(await compress(f, max)); } catch { out.push(f); }
      }
      setFiles(input, out);
      if (preview) {
        preview.innerHTML = '';
        out.forEach((f) => {
          const li = document.createElement('li');
          const img = document.createElement('img');
          img.src = URL.createObjectURL(f);
          img.alt = '';
          const tag = document.createElement('span');
          tag.textContent = `New, ${Math.round(f.size / 1024)} KB`;
          li.append(img, tag);
          preview.append(li);
        });
      }
      if (submit) { submit.disabled = false; submit.textContent = submit.dataset.label; }
    });
  });

  // ----- Logo: preview and generate square app icons -----
  const logoInput = $('[data-logo-input]');
  if (logoInput) {
    logoInput.addEventListener('change', async () => {
      const file = logoInput.files[0];
      if (!file) return;
      const { img, url } = await loadImage(file);
      const box = $('[data-logo-preview]');
      box.innerHTML = '';
      const pv = document.createElement('img');
      pv.src = url;
      pv.alt = 'New logo';
      box.append(pv);
      for (const size of [192, 512]) {
        const c = document.createElement('canvas');
        c.width = c.height = size;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, size, size);
        const pad = size * 0.14; // keeps the logo inside the maskable safe zone
        const avail = size - pad * 2;
        const r = Math.min(avail / img.naturalWidth, avail / img.naturalHeight);
        const w = img.naturalWidth * r, h = img.naturalHeight * r;
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
        const blob = await toBlob(c, 'image/png');
        setFiles($(`[data-icon="${size}"]`), [new File([blob], `icon-${size}.png`, { type: 'image/png' })]);
      }
    });
  }

  // ----- Theme colour: presets + live preview -----
  const themeInput = $('[data-theme-input]');
  if (themeInput) {
    const out = $('[data-theme-value]');
    const onColor = (hex) => {
      const n = parseInt(hex.slice(1), 16);
      const lin = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
      const L = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
      return 1.05 / (L + 0.05) >= (L + 0.05) / 0.05 ? '#ffffff' : '#14201c';
    };
    const apply = (hex) => {
      document.documentElement.style.setProperty('--brand', hex);
      document.documentElement.style.setProperty('--on-brand', onColor(hex));
      out.textContent = hex.toUpperCase();
      $$('[data-swatch]').forEach((s) => s.setAttribute('aria-pressed', String(s.dataset.swatch.toLowerCase() === hex.toLowerCase())));
    };
    themeInput.addEventListener('input', () => apply(themeInput.value));
    $$('[data-swatch]').forEach((s) =>
      s.addEventListener('click', () => {
        themeInput.value = s.dataset.swatch;
        apply(s.dataset.swatch);
      }),
    );
  }

  // ----- What you sell: presets fill the word and label fields -----
  const presetSelect = $('[data-wording-preset]');
  if (presetSelect) {
    const presets = JSON.parse(presetSelect.dataset.presets);
    const fields = $$('[data-wording]');
    const read = (w, path) => path.split('.').reduce((o, k) => o?.[k], w);
    presetSelect.addEventListener('change', () => {
      const w = presets[presetSelect.value];
      if (w) fields.forEach((f) => { f.value = read(w, f.dataset.wording); });
    });
    fields.forEach((f) => f.addEventListener('input', () => {
      const w = presets[presetSelect.value];
      if (w && read(w, f.dataset.wording) !== f.value) presetSelect.value = 'custom';
    }));
  }

  // ----- Confirmations -----
  $$('form[data-confirm]').forEach((f) => f.addEventListener('submit', (e) => { if (!confirm(f.dataset.confirm)) e.preventDefault(); }));
  $$('[data-confirm-click]').forEach((b) => b.addEventListener('click', (e) => { if (!confirm(b.dataset.confirmClick)) e.preventDefault(); }));

  // ----- Product options (variants) editor -----
  const vbox = $('[data-variants]');
  if (vbox) {
    const toggle = $('[data-variants-toggle]', vbox);
    const on = $('[data-variants-on]', vbox);
    const off = $('[data-variants-off]', vbox);
    const body = $('[data-variant-body]', vbox);
    const tpl = $('[data-variant-template]', vbox);
    const n1 = $('[data-opt1-name]', vbox);
    const n2 = $('[data-opt2-name]', vbox);
    const baseStock = $('[data-base-stock]');
    const optStock = $('[data-options-stock]');
    const addRow = (o1 = '', o2 = '') => {
      const row = tpl.content.firstElementChild.cloneNode(true);
      $('[name=v_opt1]', row).value = o1;
      $('[name=v_opt2]', row).value = o2;
      body.append(row);
      return row;
    };
    const sync = () => {
      const enabled = toggle.checked;
      on.hidden = !enabled;
      off.hidden = enabled;
      if (baseStock) baseStock.hidden = enabled;
      if (optStock) optStock.hidden = !enabled;
      // Turning options off clears the name, which tells the server to drop the options on save.
      n1.required = enabled;
      if (!enabled) { n1.dataset.saved = n1.value; n1.value = ''; }
      else if (!n1.value && n1.dataset.saved) n1.value = n1.dataset.saved;
      const has2 = !!n2.value.trim();
      $$('[data-opt2-col]', vbox).forEach((el) => (el.hidden = !has2));
      $('[data-opt1-head]', vbox).textContent = n1.value.trim() || 'Option 1';
      $('[data-opt2-head]', vbox).textContent = n2.value.trim() || 'Option 2';
      $('[data-gen1-label]', vbox).textContent = `${n1.value.trim() || 'First option'} values`;
      $('[data-gen2-label]', vbox).textContent = `${n2.value.trim() || 'Second option'} values`;
      if (enabled && !body.children.length) addRow();
    };
    toggle.addEventListener('change', () => { sync(); if (toggle.checked) n1.focus(); });
    [n1, n2].forEach((i) => i.addEventListener('input', sync));
    $('[data-variant-add]', vbox).addEventListener('click', () => $('[name=v_opt1]', addRow()).focus());
    vbox.addEventListener('click', (e) => {
      const b = e.target.closest('[data-variant-remove]');
      if (b) b.closest('tr').remove();
    });
    $('[data-generate]', vbox).addEventListener('click', () => {
      const split = (v) => v.split(',').map((x) => x.trim()).filter(Boolean);
      const a = split($('[data-gen1]', vbox).value);
      const b = split($('[data-gen2]', vbox).value);
      if (!a.length) { $('[data-gen1]', vbox).focus(); return; }
      if (b.length && !n2.value.trim()) n2.value = 'Colour';
      const have = new Set($$('tr', body).map((r) => `${$('[name=v_opt1]', r).value}|${$('[name=v_opt2]', r).value}`));
      // Drop the single empty starter row before adding real ones.
      $$('tr', body).forEach((r) => { if (!$('[name=v_opt1]', r).value && !$('[name=v_opt2]', r).value && !$('[name=v_id]', r).value) r.remove(); });
      for (const x of a) for (const y of b.length ? b : ['']) if (!have.has(`${x}|${y}`)) addRow(x, y);
      $('details.generate', vbox).open = false;
      sync();
    });
    sync();
  }

  // ----- Bulk edits on the product list -----
  const bulk = $('form[data-bulk]');
  if (bulk) {
    const items = () => $$('[data-bulk-item]');
    const all = $('[data-bulk-all]', bulk);
    const count = $('[data-bulk-count]', bulk);
    const actions = $('[data-bulk-actions]', bulk);
    const scope = $('[data-bulk-scope]', bulk);
    const action = $('[data-bulk-action]', bulk);
    const totalText = count.textContent;
    const update = () => {
      const n = items().filter((i) => i.checked).length;
      const every = n > 0 && n === items().length;
      all.checked = every;
      all.indeterminate = n > 0 && !every;
      const whole = scope && every && $('input', scope).checked;
      count.textContent = n ? `${whole ? totalText.replace(/\D.*/, '') : n} selected` : totalText;
      actions.classList.toggle('is-active', n > 0);
      if (scope) { scope.hidden = !every; if (!every) $('input', scope).checked = false; }
    };
    all.addEventListener('change', () => { items().forEach((i) => (i.checked = all.checked)); update(); });
    document.addEventListener('change', (e) => { if (e.target.matches('[data-bulk-item]') || (scope && scope.contains(e.target))) update(); });
    action.addEventListener('change', () => $$('[data-bulk-for]', bulk).forEach((el) => (el.hidden = el.dataset.bulkFor !== action.value)));
    bulk.addEventListener('submit', (e) => {
      const n = items().filter((i) => i.checked).length;
      if (!n || !action.value) { e.preventDefault(); (n ? action : all).focus(); return; }
      if (action.value === 'delete' && !confirm(bulk.dataset.confirmDelete)) e.preventDefault();
    });
    update();
  }

  // ----- CSV import: save in small steps so each request stays inside Cloudflare's limits -----
  const imp = $('[data-import]');
  if (imp) {
    const start = $('[data-import-start]', imp);
    const prog = $('[data-import-progress]', imp);
    const bar = $('[data-import-bar]', imp);
    const status = $('[data-import-status]', imp);
    const result = $('[data-import-result]', imp);
    const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    start && start.addEventListener('click', async () => {
      start.disabled = true;
      start.hidden = true;
      prog.hidden = false;
      const sum = { created: 0, updated: 0, failed: 0, errors: [], warnings: [] };
      let offset = 0;
      let fatal = '';
      while (offset !== null) {
        let res;
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            const r = await fetch('/admin/import/apply', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: imp.dataset.import, offset }) });
            res = await r.json();
            if (!r.ok) { fatal = res.error || 'The import stopped.'; }
            break;
          } catch { await new Promise((ok) => setTimeout(ok, 800 * (attempt + 1))); }
        }
        if (!res) fatal = 'Lost the connection. Products saved so far are kept; upload the file again to finish.';
        if (fatal) break;
        ['created', 'updated', 'failed'].forEach((k) => (sum[k] += res[k]));
        sum.errors.push(...res.errors);
        sum.warnings.push(...res.warnings);
        offset = res.next;
        const pct = Math.round((res.done / res.total) * 100);
        bar.style.width = pct + '%';
        status.textContent = `Saved ${res.done} of ${res.total} rows`;
      }
      prog.hidden = true;
      result.hidden = false;
      result.innerHTML =
        (fatal ? `<p class="alert alert-err">${esc(fatal)}</p>` : '') +
        `<p class="import-done"><strong>${sum.created}</strong> added, <strong>${sum.updated}</strong> updated${sum.failed ? `, <strong>${sum.failed}</strong> skipped` : ''}.</p>` +
        (sum.errors.length ? `<ul class="import-errs">${sum.errors.map((e) => `<li>Row ${e.line}: ${esc(e.message)}</li>`).join('')}</ul>` : '') +
        (sum.warnings.length ? `<ul class="import-warns">${sum.warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>` : '') +
        `<a class="btn btn-brand" href="/admin/products?sort=updated">See products</a>`;
    });
  }

  // ----- Filters submit on change -----
  $$('form[data-autosubmit] select').forEach((sel) => sel.addEventListener('change', () => sel.form.requestSubmit()));

  // ----- Success messages fade after a while -----
  $$('[data-autohide]').forEach((el) => setTimeout(() => { el.style.transition = 'opacity .4s'; el.style.opacity = '0'; setTimeout(() => el.remove(), 450); }, 5000));

  // Remove ?n= from the address bar so a refresh doesn't repeat the message.
  if (location.search.includes('n=')) {
    const u = new URL(location.href);
    u.searchParams.delete('n');
    history.replaceState(null, '', u.pathname + u.search + u.hash);
  }
})();
