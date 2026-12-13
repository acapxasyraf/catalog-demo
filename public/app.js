// Public site behaviour: PWA install, service worker, gallery, share, small UX helpers.
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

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
    toast('Installed. You can open it from your home screen.');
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
    if (gallery) {
      const track = $('.gallery-track', gallery);
      const thumbs = $$('.gallery-thumbs button', gallery);
      const select = (i) => thumbs.forEach((t, j) => t.setAttribute('aria-selected', String(i === j)));
      thumbs.forEach((t) =>
        t.addEventListener('click', () => {
          const i = Number(t.dataset.index);
          track.scrollTo({ left: track.clientWidth * i });
          select(i);
        }),
      );
      let raf;
      track.addEventListener('scroll', () => {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => select(Math.round(track.scrollLeft / track.clientWidth)));
      });
      track.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight') track.scrollBy({ left: track.clientWidth });
        if (e.key === 'ArrowLeft') track.scrollBy({ left: -track.clientWidth });
      });
    }

    // ----- Share -----
    $$('[data-share]').forEach((btn) =>
      btn.addEventListener('click', async () => {
        const data = { title: btn.dataset.title, url: btn.dataset.url };
        if (navigator.share) {
          try { await navigator.share(data); } catch {}
        } else {
          try {
            await navigator.clipboard.writeText(data.url);
            toast('Link copied');
          } catch {
            prompt('Copy this link', data.url);
          }
        }
      }),
    );

    // ----- Filters submit on change -----
    $$('form[data-autosubmit] select').forEach((sel) => sel.addEventListener('change', () => sel.form.requestSubmit()));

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
