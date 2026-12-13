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

export const WORDING_PRESETS: { id: string; name: string; wording: Wording }[] = [
  {
    id: 'listings',
    name: 'Listings (general)',
    wording: { itemSingular: 'listing', itemPlural: 'listings', availabilityLabels: { in_stock: 'Available', low_stock: 'Only a few left', out_of_stock: 'Unavailable', preorder: 'Available to order' } },
  },
  {
    id: 'products',
    name: 'Products',
    wording: { itemSingular: 'product', itemPlural: 'products', availabilityLabels: { in_stock: 'In stock', low_stock: 'Only a few left', out_of_stock: 'Out of stock', preorder: 'Available to order' } },
  },
  {
    id: 'cars',
    name: 'Cars',
    wording: { itemSingular: 'car', itemPlural: 'cars', availabilityLabels: { in_stock: 'Ready stock', low_stock: 'Few units left', out_of_stock: 'Sold', preorder: 'Open for booking' } },
  },
  {
    id: 'properties',
    name: 'Properties',
    wording: { itemSingular: 'property', itemPlural: 'properties', availabilityLabels: { in_stock: 'Available', low_stock: 'Few units left', out_of_stock: 'Sold or rented', preorder: 'Coming soon' } },
  },
  {
    id: 'services',
    name: 'Services',
    wording: { itemSingular: 'service', itemPlural: 'services', availabilityLabels: { in_stock: 'Available', low_stock: 'Limited slots', out_of_stock: 'Fully booked', preorder: 'Taking bookings' } },
  },
];

export const DEFAULT_WORDING: Wording = WORDING_PRESETS[0].wording;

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

export function words(s: Pick<Settings, 'itemSingular' | 'itemPlural'>): Words {
  const one = (s.itemSingular || DEFAULT_WORDING.itemSingular).trim().toLowerCase();
  const many = (s.itemPlural || DEFAULT_WORDING.itemPlural).trim().toLowerCase();
  return { one, many, One: cap(one), Many: cap(many), count: (n) => `${n} ${n === 1 ? one : many}` };
}

export function availabilityLabels(s: Pick<Settings, 'availabilityLabels'>): Record<Availability, string> {
  const out = { ...DEFAULT_WORDING.availabilityLabels };
  for (const k of AVAILABILITY_KEYS) {
    const v = s.availabilityLabels?.[k]?.trim();
    if (v) out[k] = v;
  }
  return out;
}

export function availabilityLabel(s: Pick<Settings, 'availabilityLabels'>, key: string): string {
  return (availabilityLabels(s) as Record<string, string>)[key] ?? '';
}

/** The preset whose words and labels match the settings, or 'custom'. */
export function matchingPreset(s: Pick<Settings, 'itemSingular' | 'itemPlural' | 'availabilityLabels'>): string {
  const w = words(s);
  const labels = availabilityLabels(s);
  const hit = WORDING_PRESETS.find(
    (p) => p.wording.itemSingular === w.one && p.wording.itemPlural === w.many && AVAILABILITY_KEYS.every((k) => p.wording.availabilityLabels[k] === labels[k]),
  );
  return hit ? hit.id : 'custom';
}
