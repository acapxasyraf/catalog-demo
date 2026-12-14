import { Hono } from 'hono';
import { reviewsOn } from '../lib/reviews';
import type { AppEnv } from '../lib/types';
import { ReviewsAdminPage } from '../views/admin/reviews';

/** The owner's Reviews page (template 1.9). Mounted at /admin/reviews, after the admin's sign-in and access checks. */
export const reviews = new Hono<AppEnv>();

reviews.use('*', async (c, next) => {
  if (!reviewsOn(c.env, c.get('settings'))) return c.redirect('/admin');
  await next();
});

reviews.get('/', (c) => c.html(<ReviewsAdminPage s={c.get('settings')} />));
