import MS from './i18n-ms.json';
import type { Settings } from './types';

/**
 * Interface languages. Texts are written in English in the code and wrapped in t('…'); the Malay
 * dictionary (i18n-ms.json) maps each English text to its Malay version. A text missing from a
 * dictionary shows in English, and `npm run i18n:check` lists any that are missing.
 *
 * The store's own content (listing titles, descriptions) is written once by the seller. The four
 * store texts (tagline, headline, intro, about) can also be given in the second language.
 */

export type Lang = 'en' | 'ms';
export const LANG_CODES: Lang[] = ['en', 'ms'];
export const LANGS: Record<Lang, { name: string; short: string }> = {
  en: { name: 'English', short: 'EN' },
  ms: { name: 'Bahasa Melayu', short: 'BM' },
};
const DICTS: Record<Lang, Record<string, string>> = { en: {}, ms: MS };

export const isLang = (v: unknown): v is Lang => v === 'en' || v === 'ms';

/** Per-request language context, attached to the settings object (never saved). */
export type Ui = {
  /** Language of this page. */
  lang: Lang;
  /** The store's main language: its pages have no prefix. */
  main: Lang;
  /** "" for the main language, "/ms" or "/en" for the other one. */
  base: string;
  /** This page's path and query without the language prefix, e.g. "/products?q=vase". */
  path: string;
  /** The other language when the store offers the switch, else null. */
  other: Lang | null;
};

/** Anything that carries the page language: the settings object, usually. */
export type LangSource = { ui?: Ui; language?: Lang };

export function ui(s: LangSource): Ui {
  return s.ui ?? { lang: s.language ?? 'en', main: s.language ?? 'en', base: '', path: '/', other: null };
}

/** Marks a text for translation where it is defined (it is translated later with t(text)). */
export const msg = (text: string) => text;

/** vars may be a whole object such as words(s); only its string and number fields fill {placeholders}. */
export type T = ((text: string, vars?: object) => string) & {
  /** Like t(), but placeholders may be page elements: t.rich('{n} new', { n: <strong>4</strong> }) gives a list of parts. */
  rich: (text: string, vars: Record<string, unknown>) => unknown[];
};

const cache = new Map<Lang, T>();

export function translator(lang: Lang): T {
  const hit = cache.get(lang);
  if (hit) return hit;
  const dict = DICTS[lang];
  const t = ((text: string, vars?: object) => {
    const out = dict[text] ?? text;
    if (!vars) return out;
    const v = vars as Record<string, unknown>;
    return out.replace(/\{(\w+)\}/g, (m, k) => (typeof v[k] === 'string' || typeof v[k] === 'number' ? String(v[k]) : m));
  }) as T;
  t.rich = (text, vars) =>
    (dict[text] ?? text).split(/(\{\w+\})/).filter(Boolean).map((part) => {
      const k = /^\{(\w+)\}$/.exec(part)?.[1];
      return k && k in vars ? vars[k] : part;
    });
  cache.set(lang, t);
  return t;
}

/** Translator for the page being rendered. */
export function tr(s: LangSource): T {
  return translator(ui(s).lang);
}

/** A site path in the page's language: href(s, '/products') is "/ms/products" on a Malay page. */
export function href(s: LangSource, path: string): string {
  const base = ui(s).base;
  if (!base) return path;
  return path === '/' ? base : base + path;
}

/** The same page in another language. */
export function hrefIn(s: LangSource, lang: Lang): string {
  const u = ui(s);
  if (lang === u.main) return u.path;
  return u.path === '/' ? `/${lang}` : `/${lang}${u.path}`;
}

/** Store texts that can have a second-language version. */
export type StoreTextKey = 'tagline' | 'heroTitle' | 'heroText' | 'about' | 'messageTemplate';

export function storeText(s: Settings, key: StoreTextKey): string {
  const u = ui(s);
  if (u.lang !== u.main) {
    const alt = s.secondary?.[key]?.trim();
    if (alt) return alt;
  }
  // The template's own default texts (the starting tagline) are in the dictionary; the seller's are not.
  return translator(u.lang)(s[key]);
}

/** Splits "/ms/products" into ["ms", "/products"]; returns null when there is no language prefix. */
export function splitLangPrefix(path: string): [Lang, string] | null {
  const m = /^\/(en|ms)(\/.*)?$/.exec(path);
  return m ? [m[1] as Lang, m[2] || '/'] : null;
}

/** Texts used by public/app.js and public/admin.js; pages embed their translations. */
export const CLIENT_TEXTS = [
  msg('Installed. You can open it from your home screen.'), msg('Link copied'), msg('Copy this link'),
  msg('Preparing photos…'), msg('New, {kb} KB'), msg('New logo'), msg('Option 1'), msg('Option 2'), msg('{name} values'), msg('First option'), msg('Second option'), msg('Colour'),
  msg('The import stopped.'), msg('Lost the connection. Rows saved so far are kept; upload the file again to finish.'), msg('Saved {done} of {total} rows'), msg('{n} selected'),
];

/** The page's translations of CLIENT_TEXTS, as an inline JSON script for app.js and admin.js; null in English. */
export function clientTextsJson(lang: Lang): string | null {
  if (lang === 'en') return null;
  const t = translator(lang);
  const json = JSON.stringify(Object.fromEntries(CLIENT_TEXTS.map((k) => [k, t(k)])));
  return `<script type="application/json" id="i18n">${json.replace(/</g, '\\u003c')}</script>`;
}

export const dateLocale = (lang: Lang) => (lang === 'ms' ? 'ms-MY' : 'en-MY');
