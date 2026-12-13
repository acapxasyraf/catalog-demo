import { raw } from 'hono/html';
import type { Child } from 'hono/jsx';
import type { Settings } from '../../lib/types';
import { IconBox, IconExternal, IconGrid, IconLogout, IconSettings, IconTag, IconUser } from '../icons';
import { ASSET_VERSION, Monogram, themeStyle } from '../site/layout';
import { words } from '../../lib/wording';

type Section = 'dashboard' | 'products' | 'categories' | 'settings' | 'account';

export function AdminShell({ s, title, children }: { s: Settings; title: string; children: Child }) {
  return (
    <>
      {raw('<!DOCTYPE html>')}
      <html lang="en">
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
          <meta name="robots" content="noindex" />
          <meta name="theme-color" content={s.themeColor} />
          <title>{title} | {s.storeName} admin</title>
          <link rel="icon" href={s.icon192Key ? `/media/${s.icon192Key}` : '/icons/icon-192.png'} />
          <link rel="stylesheet" href={`/styles.css?v=${ASSET_VERSION}`} />
          <link rel="stylesheet" href={`/admin.css?v=${ASSET_VERSION}`} />
          {themeStyle(s)}
          <script src={`/admin.js?v=${ASSET_VERSION}`} defer></script>
        </head>
        {children}
      </html>
    </>
  );
}

export function AdminLayout({ s, title, section, notice, error, children, actions }: { s: Settings; title: string; section: Section; notice?: string; error?: string; children: Child; actions?: Child }) {
  const items: [Section, string, string, any][] = [
    ['dashboard', 'Overview', '/admin', <IconGrid />],
    ['products', words(s).Many, '/admin/products', <IconBox />],
    ['categories', 'Categories', '/admin/categories', <IconTag />],
    ['settings', 'Store settings', '/admin/settings', <IconSettings />],
    ['account', 'Account', '/admin/account', <IconUser />],
  ];
  return (
    <AdminShell s={s} title={title}>
      <body class="admin">
        <aside class="side">
          <a class="brand side-brand" href="/admin">
            <Monogram s={s} size={34} />
            <span class="brand-name">{s.storeName}</span>
          </a>
          <nav class="side-nav" aria-label="Admin">
            {items.map(([key, label, href, icon]) => (
              <a href={href} aria-current={section === key ? 'page' : undefined}>
                {icon}
                <span>{label}</span>
              </a>
            ))}
          </nav>
          <div class="side-foot">
            <a href="/" target="_blank" rel="noopener"><IconExternal /> <span>View store</span></a>
            <form method="post" action="/admin/logout">
              <button type="submit"><IconLogout /> <span>Log out</span></button>
            </form>
          </div>
        </aside>
        <main class="admin-main" id="main">
          <header class="admin-head">
            <h1>{title}</h1>
            {actions && <div class="admin-actions">{actions}</div>}
          </header>
          {notice && <div class="alert alert-ok" role="status" data-autohide>{notice}</div>}
          {error && <div class="alert alert-err" role="alert">{error}</div>}
          {children}
        </main>
      </body>
    </AdminShell>
  );
}

export function AuthPage({ s, mode, error, next, setup: setupMode }: { s: Settings; mode: 'login' | 'setup'; error?: string; next?: string; setup?: 'token' | 'open' | 'blocked' }) {
  const setup = mode === 'setup';
  const blocked = setup && setupMode === 'blocked';
  return (
    <AdminShell s={s} title={setup ? 'Create admin account' : 'Log in'}>
      <body class="auth">
        <main class="auth-card">
          <a class="brand" href="/">
            <Monogram s={s} size={44} />
            <span class="brand-name">{s.storeName}</span>
          </a>
          <h1>{setup ? 'Create your admin account' : 'Seller login'}</h1>
          <p class="muted">
            {setup
              ? `This is the first visit to the admin area. The account you create here manages ${words(s).many} and store settings.`
              : `Log in to manage ${words(s).many}, branding and contact details.`}
          </p>
          {error && <div class="alert alert-err" role="alert">{error}</div>}
          {blocked ? (
            <div class="alert alert-err" role="alert">
              <p>Setup is locked until a setup token is saved, so nobody else can claim this store before you do.</p>
              <p>In your project folder, run <code>npx wrangler secret put SETUP_TOKEN</code>, enter any long random value, then reload this page.</p>
            </div>
          ) : (
          <form method="post" class="form">
            {next && <input type="hidden" name="next" value={next} />}
            {setup && setupMode === 'token' && (
              <label class="field">
                <span>Setup token</span>
                <input type="password" name="token" required autocomplete="off" autofocus />
                <small class="muted">The value you saved with <code>wrangler secret put SETUP_TOKEN</code>.</small>
              </label>
            )}
            <label class="field">
              <span>Email</span>
              <input type="email" name="email" required autocomplete="username" autofocus={!(setup && setupMode === 'token')} />
            </label>
            <label class="field">
              <span>Password</span>
              <input type="password" name="password" required minlength={setup ? 8 : undefined} autocomplete={setup ? 'new-password' : 'current-password'} />
              {setup && <small class="muted">At least 8 characters.</small>}
            </label>
            <button class="btn btn-brand btn-lg btn-block" type="submit">{setup ? 'Create account' : 'Log in'}</button>
          </form>
          )}
          <a class="link small" href="/">Back to the store</a>
        </main>
      </body>
    </AdminShell>
  );
}
