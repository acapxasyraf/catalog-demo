import type { ContactMethod, ProductRow, Settings } from './types';

export function slugify(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'item';
}

export function formatPrice(cents: number | null | undefined, s: Pick<Settings, 'currency' | 'locale'>): string {
  if (cents === null || cents === undefined) return 'Price on request';
  try {
    return new Intl.NumberFormat(s.locale || 'en-US', { style: 'currency', currency: s.currency || 'USD' }).format(cents / 100);
  } catch {
    return `${s.currency} ${(cents / 100).toFixed(2)}`;
  }
}

/** URL for a stored image key. "ph:" keys are generated placeholder artwork. */
export function mediaUrl(key: string | null | undefined): string {
  if (!key) return '/ph/none.svg';
  if (key.startsWith('ph:')) return `/ph/${encodeURIComponent(key.slice(3))}.svg`;
  return `/media/${key}`;
}

export function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function isHexColor(hex: string) {
  return hexToRgb(hex) !== null;
}

/** Pick black or white text for a background colour (WCAG relative luminance). */
export function onColor(hex: string): string {
  const rgb = hexToRgb(hex);
  if (!rgb) return '#ffffff';
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const contrastWhite = 1.05 / (L + 0.05);
  const contrastBlack = (L + 0.05) / 0.05;
  return contrastWhite >= contrastBlack ? '#ffffff' : '#14201c';
}

export const AVAILABILITY: Record<string, string> = {
  in_stock: 'In stock',
  low_stock: 'Only a few left',
  out_of_stock: 'Out of stock',
  preorder: 'Available to order',
};

export type ContactLink = { method: ContactMethod; label: string; href: string; hint: string };

export function fillTemplate(tpl: string, vars: Record<string, string>) {
  return tpl.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
}

const digits = (s: string) => s.replace(/[^\d+]/g, '');

/**
 * Builds the contact links for a product (or for the store when no product is given).
 * WhatsApp, SMS and email messages carry the product link.
 */
export function contactLinks(s: Settings, product?: { title: string; price: string; url: string }): ContactLink[] {
  const message = product
    ? fillTemplate(s.messageTemplate || "I'm interested in {product}. {link}", {
        store: s.storeName,
        product: product.title,
        price: product.price,
        link: product.url,
      })
    : `Hi ${s.storeName}, I have a question.`;
  const out: ContactLink[] = [];
  const m = s.contactMethods;
  if (m.whatsapp && s.whatsapp) {
    out.push({
      method: 'whatsapp',
      label: 'WhatsApp',
      hint: 'Opens a chat with the product link',
      href: `https://wa.me/${digits(s.whatsapp).replace(/^\+/, '')}?text=${encodeURIComponent(message)}`,
    });
  }
  if (m.call && s.phone) {
    out.push({ method: 'call', label: 'Call', hint: s.phone, href: `tel:${digits(s.phone)}` });
  }
  if (m.sms && s.phone) {
    out.push({ method: 'sms', label: 'SMS', hint: 'Text message with the product link', href: `sms:${digits(s.phone)}?&body=${encodeURIComponent(message)}` });
  }
  if (m.email && s.email) {
    const subject = product ? `Enquiry: ${product.title}` : `Enquiry for ${s.storeName}`;
    const body = product ? `${message}\n\n` : `${message}\n\n`;
    out.push({
      method: 'email',
      label: 'Email',
      hint: 'Email with the product link',
      href: `mailto:${s.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`,
    });
  }
  return out;
}

export function parseSpecs(json: string): [string, string][] {
  try {
    const v = JSON.parse(json);
    return Array.isArray(v) ? v.filter((r) => Array.isArray(r) && r.length === 2).map((r) => [String(r[0]), String(r[1])]) : [];
  } catch {
    return [];
  }
}

export function productUrl(origin: string, p: Pick<ProductRow, 'slug'>) {
  return `${origin}/p/${p.slug}`;
}

export function clampInt(v: string | undefined | null, min: number, max: number, dflt: number) {
  const n = parseInt(v ?? '', 10);
  if (!Number.isFinite(n)) return dflt;
  return Math.min(max, Math.max(min, n));
}

/** Parses "12.50" style input into integer cents. Empty = null. */
export function parseMoney(v: unknown): number | null {
  const s = String(v ?? '').replace(/[^\d.]/g, '');
  if (!s) return null;
  const n = Math.round(parseFloat(s) * 100);
  return Number.isFinite(n) ? n : null;
}

/** A raster image for link previews. WhatsApp, Facebook and X don't show SVG, so placeholders fall back to the app icon. */
export function shareImage(origin: string, s: Pick<Settings, 'icon512Key'>, key?: string | null): string {
  if (key && !key.startsWith('ph:') && !/\.svg$/i.test(key)) return origin + mediaUrl(key);
  return origin + (s.icon512Key ? mediaUrl(s.icon512Key) : '/icons/icon-512.png');
}

/** "$45.00", or "From $45.00" when options have different prices. */
export function formatPriceRange(p: { price_min_cents: number | null; price_max_cents: number | null; price_cents: number | null }, s: Pick<Settings, 'currency' | 'locale'>) {
  const min = p.price_min_cents ?? p.price_cents;
  const max = p.price_max_cents ?? min;
  if (min !== null && max !== null && max > min) return `From ${formatPrice(min, s)}`;
  return formatPrice(min, s);
}
