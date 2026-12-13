import { raw } from 'hono/html';
import type { Child } from 'hono/jsx';
import type { Settings } from '../../lib/types';
import { contactLinks, mediaUrl, onColor, shareImage } from '../../lib/util';
import { words } from '../../lib/wording';
import { IconDownload, IconGrid, IconHome, IconSearch, IconStore, contactIcon } from '../icons';

export const ASSET_VERSION = '10';

export function Monogram({ s, size = 40 }: { s: Settings; size?: number }) {
  if (s.logoKey) return <img class="brand-logo" src={mediaUrl(s.logoKey)} alt="" width={size} height={size} />;
  const letter = (s.storeName.trim()[0] || 'S').toUpperCase();
  return (
    <span class="brand-mono" style={`width:${size}px;height:${size}px`} aria-hidden="true">
      {letter}
    </span>
  );
}

export function themeStyle(s: Settings) {
  return raw(`<style>:root{--brand:${s.themeColor};--on-brand:${onColor(s.themeColor)}}</style>`);
}

type LayoutProps = {
  s: Settings;
  title?: string;
  description?: string;
  image?: string;
  nav?: 'home' | 'products' | 'search' | 'about' | 'product' | '';
  children: Child;
  q?: string;
  canonical?: string;
  /** Keep search-result pages out of search engines. */
  noindex?: boolean;
  ogType?: 'website' | 'product';
  /** Extra tags for <head>, e.g. product price metadata. */
  head?: Child;
};

export function Layout({ s, title, description, image, nav = '', children, q = '', canonical, noindex, ogType = 'website', head }: LayoutProps) {
  const fullTitle = title ? `${title} | ${s.storeName}` : `${s.storeName}: ${s.tagline}`;
  const w = words(s);
  const desc = description || s.tagline;
  const links = contactLinks(s);
  // Pages without their own picture share the store icon (WhatsApp and Facebook need a raster image).
  if (!image && canonical) image = shareImage(new URL(canonical).origin, s);
  return (
    <>
      {raw('<!DOCTYPE html>')}
      <html lang="en">
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
          <title>{fullTitle}</title>
          <meta name="description" content={desc} />
          <meta name="theme-color" content={s.themeColor} />
          <link rel="manifest" href="/manifest.webmanifest" />
          <link rel="icon" href={s.icon192Key ? mediaUrl(s.icon192Key) : '/icons/icon-192.png'} />
          <link rel="apple-touch-icon" href={s.icon192Key ? mediaUrl(s.icon192Key) : '/icons/apple-touch-icon.png'} />
          <meta name="apple-mobile-web-app-capable" content="yes" />
          <meta name="mobile-web-app-capable" content="yes" />
          <meta name="apple-mobile-web-app-title" content={s.storeName} />
          {noindex && <meta name="robots" content="noindex, follow" />}
          <meta property="og:site_name" content={s.storeName} />
          <meta property="og:title" content={title ?? s.storeName} />
          <meta property="og:description" content={desc} />
          <meta property="og:type" content={ogType} />
          {canonical && <meta property="og:url" content={canonical} />}
          {image && <meta property="og:image" content={image} />}
          {image && <meta property="og:image:alt" content={title ?? s.storeName} />}
          <meta name="twitter:card" content={image && !image.endsWith('/icon-512.png') ? 'summary_large_image' : 'summary'} />
          {canonical && <link rel="canonical" href={canonical} />}
          {head}
          <link rel="preload" href="/fonts/bricolage.woff2" as="font" type="font/woff2" crossorigin="" />
          <link rel="preload" href="/fonts/albert-400.woff2" as="font" type="font/woff2" crossorigin="" />
          <link rel="stylesheet" href={`/styles.css?v=${ASSET_VERSION}`} />
          {themeStyle(s)}
          <script src={`/app.js?v=${ASSET_VERSION}`} defer></script>
        </head>
        <body class={`page-${nav || 'other'}`}>
          <a class="skip" href="#main">Skip to content</a>
          <header class="topbar">
            <div class="topbar-in">
              <a class="brand" href="/" aria-label={`${s.storeName} home`}>
                <Monogram s={s} size={36} />
                <span class="brand-name">{s.storeName}</span>
              </a>
              <form class="topsearch" action="/products" role="search">
                <IconSearch size={18} />
                <input type="search" name="q" value={q} placeholder={`Search ${w.many}`} aria-label={`Search ${w.many}`} autocomplete="off" />
              </form>
              <nav class="topnav" aria-label="Main">
                <a href="/products" aria-current={nav === 'products' ? 'page' : undefined}>All {w.many}</a>
                <a href="/about" aria-current={nav === 'about' ? 'page' : undefined}>About the seller</a>
              </nav>
              <button type="button" class="btn btn-ghost install-btn" data-install hidden>
                <IconDownload size={18} /> <span>Install app</span>
              </button>
            </div>
          </header>

          <main id="main">{children}</main>

          <footer class="footer">
            <div class="footer-in">
              <div class="footer-brand">
                <a class="brand" href="/">
                  <Monogram s={s} size={32} />
                  <span class="brand-name">{s.storeName}</span>
                </a>
                <p>{s.tagline}</p>
                {s.address && <p class="muted">{s.address}</p>}
              </div>
              {links.length > 0 && (
                <div class="footer-contact">
                  <h2>Get in touch</h2>
                  <ul>
                    {links.map((l) => (
                      <li>
                        <a href={l.href} target={l.method === 'whatsapp' ? '_blank' : undefined} rel="noopener" data-track={l.method}>
                          {contactIcon(l.method, 18)} {l.method === 'call' ? s.phone : l.method === 'email' ? s.email : l.label}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <div class="footer-app">
                <h2>Use it like an app</h2>
                <p class="muted">Add this catalog to your home screen for quick access, even with a weak connection.</p>
                <button type="button" class="btn btn-outline" data-install hidden>
                  <IconDownload size={18} /> Install app
                </button>
                <p class="ios-hint muted" hidden>On iPhone: tap Share, then “Add to Home Screen”.</p>
              </div>
            </div>
            <div class="footer-base">
              <span>© {new Date().getFullYear()} {s.storeName}</span>
              <a href="/admin">Seller login</a>
            </div>
          </footer>

          <nav class="tabbar" aria-label="Quick navigation">
            <a href="/" aria-current={nav === 'home' ? 'page' : undefined}><IconHome size={22} /><span>Home</span></a>
            <a href="/products" aria-current={nav === 'products' ? 'page' : undefined}><IconGrid size={22} /><span>Browse</span></a>
            <a href="/products?focus=search" aria-current={nav === 'search' ? 'page' : undefined} data-search-tab><IconSearch size={22} /><span>Search</span></a>
            <a href="/about" aria-current={nav === 'about' ? 'page' : undefined}><IconStore size={22} /><span>Seller</span></a>
          </nav>
          <div class="toast" role="status" aria-live="polite" hidden></div>
        </body>
      </html>
    </>
  );
}
