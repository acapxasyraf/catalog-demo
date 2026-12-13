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
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const blob = (await toBlob(c, 'image/webp', 0.86)) || (await toBlob(c, 'image/jpeg', 0.86));
    if (!blob || blob.size >= file.size) return file;
    const ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
    return new File([blob], file.name.replace(/\.\w+$/, '') + '.' + ext, { type: blob.type });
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

  // ----- Confirmations -----
  $$('form[data-confirm]').forEach((f) => f.addEventListener('submit', (e) => { if (!confirm(f.dataset.confirm)) e.preventDefault(); }));
  $$('[data-confirm-click]').forEach((b) => b.addEventListener('click', (e) => { if (!confirm(b.dataset.confirmClick)) e.preventDefault(); }));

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
