import type { Category, Settings } from '../../lib/types';
import { contactLinks } from '../../lib/util';
import { words } from '../../lib/wording';
import { IconClock, IconGlobe, IconPin, IconUser, contactIcon } from '../icons';
import { Paragraphs } from './components';
import { Layout, Monogram } from './layout';

export function AboutPage({ s, categories, total, canonical }: { s: Settings; categories: Category[]; total: number; canonical: string }) {
  const links = contactLinks(s);
  const socials = Object.entries(s.socials).filter(([, v]) => v);
  const socialLabel: Record<string, string> = { instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', website: 'Website' };
  return (
    <Layout s={s} nav="about" title="About the seller" description={s.about.slice(0, 160)} canonical={canonical}>
      <div class="about">
        <header class="about-head">
          <Monogram s={s} size={112} />
          <div>
            <h1>{s.storeName}</h1>
            <p class="about-tagline">{s.tagline}</p>
            {s.since && <p class="muted">Selling since {s.since}</p>}
          </div>
        </header>

        <div class="about-body">
          <section class="about-story">
            <h2>Our story</h2>
            {s.about ? <Paragraphs text={s.about} /> : <p class="muted">The seller has not written a description yet.</p>}
            <a class="btn btn-brand btn-lg" href="/products">Browse {words(s).count(total)}</a>
          </section>

          <aside class="about-side">
            <section class="panel">
              <h2>Contact</h2>
              {links.length ? (
                <div class="ask-buttons">
                  {links.map((l) => (
                    <a class={`btn btn-contact c-${l.method}`} href={l.href} target={l.method === 'whatsapp' ? '_blank' : undefined} rel="noopener" data-track={l.method}>
                      {contactIcon(l.method)} <span>{l.method === 'call' ? `Call ${s.phone}` : l.method === 'email' ? s.email : l.label}</span>
                    </a>
                  ))}
                </div>
              ) : (
                <p class="muted">No contact details yet.</p>
              )}
            </section>
            <section class="panel">
              <h2>Details</h2>
              <ul class="facts">
                {s.ownerName && <li><IconUser size={18} /><span>{s.ownerName}{s.ownerRole ? `, ${s.ownerRole}` : ''}</span></li>}
                {s.address && (
                  <li>
                    <IconPin size={18} />
                    <span>
                      {s.address}
                      {s.mapUrl && <><br /><a class="link" href={s.mapUrl} target="_blank" rel="noopener">Open in maps</a></>}
                    </span>
                  </li>
                )}
                {s.hours && <li><IconClock size={18} /><span class="pre">{s.hours}</span></li>}
                {socials.map(([k, v]) => (
                  <li><IconGlobe size={18} /><a class="link" href={v} target="_blank" rel="noopener">{socialLabel[k] ?? k}</a></li>
                ))}
              </ul>
            </section>
            {categories.length > 0 && (
              <section class="panel">
                <h2>What we sell</h2>
                <ul class="chips">
                  {categories.filter((c) => (c.count ?? 0) > 0).map((c) => (
                    <li><a class="chip" href={`/products?category=${c.slug}`}>{c.name} <span class="chip-n">{c.count}</span></a></li>
                  ))}
                </ul>
              </section>
            )}
          </aside>
        </div>
      </div>
    </Layout>
  );
}

export function MessagePage({ s, title, text, code }: { s: Settings; title: string; text: string; code?: number }) {
  return (
    <Layout s={s} title={title}>
      <div class="empty empty-page">
        {code && <p class="empty-code">{code}</p>}
        <h1>{title}</h1>
        <p>{text}</p>
        <a class="btn btn-brand" href="/products">Browse {words(s).many}</a>
      </div>
    </Layout>
  );
}
