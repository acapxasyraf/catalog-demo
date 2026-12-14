// Public site behaviour: PWA install, service worker, gallery, share, small UX helpers.
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  // Translations for this page's language (an empty object for English pages).
  const I18N = (() => { try { return JSON.parse(document.getElementById('i18n')?.textContent || '{}'); } catch { return {}; } })();
  const t = (s, v) => (I18N[s] ?? s).replace(/\{(\w+)\}/g, (m, k) => (v && k in v ? v[k] : m));

  // ----- Service worker -----
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
  }

  // ----- Toast -----
  let toastTimer;
  function toast(msg) {
    const el = $('.toast');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (el.hidden = true), 2600);
  }

  // ----- Install prompt -----
  let deferred = null;
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e;
    $$('[data-install]').forEach((b) => (b.hidden = false));
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    $$('[data-install]').forEach((b) => (b.hidden = true));
    toast(t('Installed. You can open it from your home screen.'));
  });
  document.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-install]');
    if (!btn || !deferred) return;
    deferred.prompt();
    await deferred.userChoice.catch(() => {});
    deferred = null;
    $$('[data-install]').forEach((b) => (b.hidden = true));
  });
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  if (isIOS && !standalone) $$('.ios-hint').forEach((el) => (el.hidden = false));

  document.addEventListener('DOMContentLoaded', () => {
    // ----- Gentle image fade-in for images that are still loading -----
    $$('.card-img img, .gallery-slide img').forEach((img) => {
      if (img.complete) return;
      img.classList.add('fade');
      const done = () => img.classList.add('is-in');
      img.addEventListener('load', done, { once: true });
      img.addEventListener('error', done, { once: true });
    });

    // ----- Product gallery -----
    const gallery = $('[data-gallery]');
    let showPhoto = () => {};
    if (gallery) {
      const track = $('.gallery-track', gallery);
      const thumbs = $$('.gallery-thumbs button', gallery);
      const mark = (i) => thumbs.forEach((t, j) => (i === j ? t.setAttribute('aria-current', 'true') : t.removeAttribute('aria-current')));
      showPhoto = (i, smooth = true) => {
        track.scrollTo({ left: track.clientWidth * i, behavior: smooth ? 'smooth' : 'instant' });
        mark(i);
      };
      thumbs.forEach((t) => t.addEventListener('click', () => showPhoto(Number(t.dataset.index))));
      const start = Number(gallery.dataset.start) || 0;
      if (start > 0) requestAnimationFrame(() => showPhoto(start, false));
      let raf;
      track.addEventListener('scroll', () => {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => mark(Math.round(track.scrollLeft / track.clientWidth)));
      });
      track.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight') track.scrollBy({ left: track.clientWidth });
        if (e.key === 'ArrowLeft') track.scrollBy({ left: -track.clientWidth });
      });
    }

    // ----- Product options: switch without a page load -----
    const data = $('#variant-data');
    const article = $('article[data-product-id]');
    if (data && article) {
      const { variants } = JSON.parse(data.textContent);
      let current = variants.find((v) => String(v.id) === article.dataset.variantId) || variants[0];
      const target = (which, value) =>
        which === 1
          ? variants.find((v) => v.o1 === value && v.o2 === current.o2) || variants.find((v) => v.o1 === value)
          : variants.find((v) => v.o2 === value && v.o1 === current.o1) || variants.find((v) => v.o2 === value);
      const set = (key, fn) => $$(`[data-v="${key}"]`).forEach(fn);
      const apply = (v, fromHistory) => {
        current = v;
        article.dataset.variantId = v.id;
        set('price', (el) => { el.textContent = v.price; el.classList.toggle('price-ask', v.ask); });
        set('compare', (el) => { el.textContent = v.compare; el.hidden = !v.compare; });
        set('stock', (el) => { el.textContent = v.availLabel; el.className = `stock stock-${v.avail}`; });
        set('sku', (el) => (el.textContent = v.sku || ''));
        set('sku-line', (el) => (el.hidden = !v.sku));
        $$('[data-opt-current="1"]').forEach((el) => (el.textContent = v.o1));
        $$('[data-opt-current="2"]').forEach((el) => (el.textContent = v.o2));
        $$('a[data-track]').forEach((a) => { if (v.links[a.dataset.track]) a.href = v.links[a.dataset.track]; });
        $$('[data-share]').forEach((b) => (b.dataset.url = v.url));
        $$('.opt-btn').forEach((b) => {
          const which = Number(b.dataset.opt);
          const t = target(which, b.dataset.value);
          const mine = which === 1 ? v.o1 : v.o2;
          if (b.dataset.value === mine) b.setAttribute('aria-current', 'true');
          else b.removeAttribute('aria-current');
          if (!t) return;
          b.href = `?v=${t.id}`;
          b.classList.toggle('is-out', t.avail === 'out_of_stock');
          b.classList.toggle('is-other', which === 1 ? t.o2 !== v.o2 : t.o1 !== v.o1);
        });
        if (v.image >= 0) showPhoto(v.image);
        if (!fromHistory) history.replaceState(null, '', `?v=${v.id}`);
      };
      document.addEventListener('click', (e) => {
        const b = e.target.closest('.opt-btn');
        if (!b || e.metaKey || e.ctrlKey || e.shiftKey) return;
        const t = target(Number(b.dataset.opt), b.dataset.value);
        if (!t) return;
        e.preventDefault();
        apply(t);
      });
    }

    // ----- Count contact-button taps (no cookies; the server keeps a daily hashed visitor id) -----
    document.addEventListener('click', (e) => {
      const a = e.target.closest('a[data-track]');
      if (!a) return;
      const payload = JSON.stringify({
        product_id: article ? Number(article.dataset.productId) : null,
        variant_id: article && article.dataset.variantId ? Number(article.dataset.variantId) : null,
        method: a.dataset.track,
        lang: document.documentElement.lang,
      });
      try {
        if (!navigator.sendBeacon || !navigator.sendBeacon('/api/enquiry', new Blob([payload], { type: 'text/plain' }))) {
          fetch('/api/enquiry', { method: 'POST', body: payload, keepalive: true }).catch(() => {});
        }
      } catch {}
    });

    // ----- Share -----
    $$('[data-share]').forEach((btn) =>
      btn.addEventListener('click', async () => {
        const data = { title: btn.dataset.title, url: btn.dataset.url };
        if (navigator.share) {
          try { await navigator.share(data); } catch {}
        } else {
          try {
            await navigator.clipboard.writeText(data.url);
            toast(t('Link copied'));
          } catch {
            prompt(t('Copy this link'), data.url);
          }
        }
      }),
    );

    // ----- Filters submit on change -----
    $$('form[data-autosubmit] .field-sort select, form.admin-filter select').forEach((sel) => sel.addEventListener('change', () => sel.form.requestSubmit()));

    // ----- Search tab focuses the field when already on the listing -----
    const tab = $('[data-search-tab]');
    const field = $('.filterbar input[name=q]');
    if (tab && field) {
      tab.addEventListener('click', (e) => {
        e.preventDefault();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        field.focus();
      });
    }
  });
})();
