import { Hono } from 'hono';
import { getSettings } from './lib/settings';
import type { AppEnv } from './lib/types';
import { admin } from './routes/admin';
import { api } from './routes/api';
import { site } from './routes/site';
import { MessagePage } from './views/site/about';

const app = new Hono<AppEnv>();

// With a custom domain, send workers.dev visitors there so links and search results use one address.
app.use('*', async (c, next) => {
  const host = new URL(c.req.url).hostname;
  if (c.env.PUBLIC_HOST && host !== c.env.PUBLIC_HOST && host.endsWith('.workers.dev') && (c.req.method === 'GET' || c.req.method === 'HEAD')) {
    const to = new URL(c.req.url);
    to.hostname = c.env.PUBLIC_HOST;
    return c.redirect(to.toString(), 301);
  }
  await next();
});

// Load store settings for pages. Image routes don't need them, so they skip the database read.
app.use('*', async (c, next) => {
  if (!c.req.path.startsWith('/media/') && !c.req.path.startsWith('/ph/')) c.set('settings', await getSettings(c.env.DB));
  await next();
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
});

app.route('/api', api);
app.route('/admin', admin);
app.route('/', site);

app.notFound(async (c) =>
  c.html(
    <MessagePage s={c.get('settings') ?? (await getSettings(c.env.DB))} code={404} title="Page not found" text="The link may be broken or the page may have moved." />,
    404,
  ),
);
app.onError((err, c) => {
  console.error(err);
  return c.text('Something went wrong on our side. Please try again in a moment.', 500);
});

export default app;
