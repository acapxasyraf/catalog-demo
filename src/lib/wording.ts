import { ui } from './i18n';
import type { Settings } from './types';

/**
 * What the store calls the things it lists ("car" / "cars", "property" / "properties"…) and how it
 * labels their availability. Every customer-facing and admin text that names an item goes through
 * here, so one template serves a homeware shop, a car dealer or a property agent.
 */

export type Availability = 'in_stock' | 'low_stock' | 'out_of_stock' | 'preorder';
export const AVAILABILITY_KEYS: Availability[] = ['in_stock', 'low_stock', 'out_of_stock', 'preorder'];

export type Wording = {
  itemSingular: string;
  itemPlural: string;
  availabilityLabels: Record<Availability, string>;
};

export const WORDING_PRESETS: { id: string; name: string; nameMs: string; wording: Wording; ms: Wording }[] = [
  {
    id: 'listings',
    name: 'Listings (general)',
    nameMs: 'Senarai (umum)',
    wording: { itemSingular: 'listing', itemPlural: 'listings', availabilityLabels: { in_stock: 'Available', low_stock: 'Only a few left', out_of_stock: 'Unavailable', preorder: 'Available to order' } },
    ms: { itemSingular: 'item', itemPlural: 'item', availabilityLabels: { in_stock: 'Tersedia', low_stock: 'Tinggal sedikit', out_of_stock: 'Tidak tersedia', preorder: 'Boleh ditempah' } },
  },
  {
    id: 'products',
    name: 'Products',
    nameMs: 'Produk',
    wording: { itemSingular: 'product', itemPlural: 'products', availabilityLabels: { in_stock: 'In stock', low_stock: 'Only a few left', out_of_stock: 'Out of stock', preorder: 'Available to order' } },
    ms: { itemSingular: 'produk', itemPlural: 'produk', availabilityLabels: { in_stock: 'Ada stok', low_stock: 'Tinggal sedikit', out_of_stock: 'Habis stok', preorder: 'Boleh ditempah' } },
  },
  {
    id: 'cars',
    name: 'Cars',
    nameMs: 'Kereta',
    wording: { itemSingular: 'car', itemPlural: 'cars', availabilityLabels: { in_stock: 'Ready stock', low_stock: 'Few units left', out_of_stock: 'Sold', preorder: 'Open for booking' } },
    ms: { itemSingular: 'kereta', itemPlural: 'kereta', availabilityLabels: { in_stock: 'Stok sedia ada', low_stock: 'Tinggal beberapa unit', out_of_stock: 'Telah dijual', preorder: 'Dibuka untuk tempahan' } },
  },
  {
    id: 'properties',
    name: 'Properties',
    nameMs: 'Hartanah',
    wording: { itemSingular: 'property', itemPlural: 'properties', availabilityLabels: { in_stock: 'Available', low_stock: 'Few units left', out_of_stock: 'Sold or rented', preorder: 'Coming soon' } },
    ms: { itemSingular: 'hartanah', itemPlural: 'hartanah', availabilityLabels: { in_stock: 'Tersedia', low_stock: 'Tinggal beberapa unit', out_of_stock: 'Telah dijual atau disewa', preorder: 'Akan datang' } },
  },
  {
    id: 'services',
    name: 'Services',
    nameMs: 'Perkhidmatan',
    wording: { itemSingular: 'service', itemPlural: 'services', availabilityLabels: { in_stock: 'Available', low_stock: 'Limited slots', out_of_stock: 'Fully booked', preorder: 'Taking bookings' } },
    ms: { itemSingular: 'perkhidmatan', itemPlural: 'perkhidmatan', availabilityLabels: { in_stock: 'Tersedia', low_stock: 'Slot terhad', out_of_stock: 'Penuh ditempah', preorder: 'Menerima tempahan' } },
  },
];

export const DEFAULT_WORDING: Wording = WORDING_PRESETS[0].wording;
export const DEFAULT_WORDING_MS: Wording = WORDING_PRESETS[0].ms;

const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);

export type Words = {
  /** "car" */
  one: string;
  /** "cars" */
  many: string;
  /** "Car" */
  One: string;
  /** "Cars" */
  Many: string;
  /** "1 car", "24 cars" */
  count: (n: number) => string;
};

type WordingFields = Pick<Settings, 'itemSingular' | 'itemPlural' | 'availabilityLabels' | 'itemSingularMs' | 'itemPluralMs' | 'availabilityLabelsMs' | 'ui' | 'language'>;

const isMs = (s: Partial<WordingFields>) => ui(s as WordingFields).lang === 'ms';

/** Item words in the page's language. */
export function words(s: Partial<WordingFields>): Words {
  const ms = isMs(s);
  const one = ((ms ? s.itemSingularMs || DEFAULT_WORDING_MS.itemSingular : s.itemSingular || DEFAULT_WORDING.itemSingular) as string).trim().toLowerCase();
  const many = ((ms ? s.itemPluralMs || s.itemSingularMs || DEFAULT_WORDING_MS.itemPlural : s.itemPlural || DEFAULT_WORDING.itemPlural) as string).trim().toLowerCase();
  return { one, many, One: cap(one), Many: cap(many), count: (n) => `${n} ${n === 1 ? one : many}` };
}

/** Availability labels in the page's language. */
export function availabilityLabels(s: Partial<WordingFields>): Record<Availability, string> {
  const ms = isMs(s);
  const out = { ...(ms ? DEFAULT_WORDING_MS : DEFAULT_WORDING).availabilityLabels };
  const own = ms ? s.availabilityLabelsMs : s.availabilityLabels;
  for (const k of AVAILABILITY_KEYS) {
    const v = own?.[k]?.trim();
    if (v) out[k] = v;
  }
  return out;
}

export function availabilityLabel(s: Partial<WordingFields>, key: string): string {
  return (availabilityLabels(s) as Record<string, string>)[key] ?? '';
}

/** The preset whose words and labels match the settings, or 'custom'. */
export function matchingPreset(s: Partial<WordingFields>): string {
  const same = (a: Wording, one: string, many: string, labels: Record<Availability, string>) =>
    a.itemSingular === one && a.itemPlural === many && AVAILABILITY_KEYS.every((k) => a.availabilityLabels[k] === labels[k]);
  const en = { ...s, ui: { ...ui(s as WordingFields), lang: 'en' as const } };
  const ms = { ...s, ui: { ...ui(s as WordingFields), lang: 'ms' as const } };
  const we = words(en), wm = words(ms);
  const hit = WORDING_PRESETS.find((p) => same(p.wording, we.one, we.many, availabilityLabels(en)) && same(p.ms, wm.one, wm.many, availabilityLabels(ms)));
  return hit ? hit.id : 'custom';
}

/** The preset whose English words match, used to fill in Malay words for stores saved before Malay existed. */
export function presetForEnglish(one: string | undefined): (typeof WORDING_PRESETS)[number] | undefined {
  return WORDING_PRESETS.find((p) => p.wording.itemSingular === (one ?? '').trim().toLowerCase());
}
