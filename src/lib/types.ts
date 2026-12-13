import { DEFAULT_WORDING, type Availability } from './wording';

export type Env = {
  DB: D1Database;
  MEDIA: R2Bucket;
  ASSETS: Fetcher;
  PAGE_SIZE: string;
  /** One-time secret required to create the first admin account on a deployed site. */
  SETUP_TOKEN?: string;
  /** The store's own domain (set by scripts/deploy.mjs from CUSTOM_DOMAIN). workers.dev requests redirect here. */
  PUBLIC_HOST?: string;
};

export type ContactMethod = 'whatsapp' | 'call' | 'sms' | 'email';

export type Settings = {
  storeName: string;
  tagline: string;
  heroTitle: string;
  heroText: string;
  about: string;
  ownerName: string;
  ownerRole: string;
  since: string;
  address: string;
  hours: string;
  mapUrl: string;
  phone: string;
  whatsapp: string;
  email: string;
  contactMethods: Record<ContactMethod, boolean>;
  messageTemplate: string;
  socials: { instagram: string; facebook: string; tiktok: string; website: string };
  themeColor: string;
  currency: string;
  locale: string;
  /** Calling code added to local numbers that start with 0, e.g. 60 for Malaysia. */
  countryCode: string;
  logoKey: string;
  icon192Key: string;
  icon512Key: string;
  /** What the store calls one item and several ("car" / "cars"). */
  itemSingular: string;
  itemPlural: string;
  /** Labels for each availability state ("Ready stock", "Sold"…). */
  availabilityLabels: Record<Availability, string>;
};

export const DEFAULT_SETTINGS: Settings = {
  storeName: 'Your Store',
  tagline: 'Products you can ask us about directly',
  heroTitle: '',
  heroText: '',
  about: '',
  ownerName: '',
  ownerRole: '',
  since: '',
  address: '',
  hours: '',
  mapUrl: '',
  phone: '',
  whatsapp: '',
  email: '',
  contactMethods: { whatsapp: true, call: true, sms: false, email: true },
  messageTemplate: "Hi {store}, I'm interested in {product} ({price}). {link}",
  socials: { instagram: '', facebook: '', tiktok: '', website: '' },
  themeColor: '#2E6A57',
  currency: 'MYR',
  locale: 'en-MY',
  countryCode: '60',
  logoKey: '',
  icon192Key: '',
  icon512Key: '',
  itemSingular: DEFAULT_WORDING.itemSingular,
  itemPlural: DEFAULT_WORDING.itemPlural,
  availabilityLabels: { ...DEFAULT_WORDING.availabilityLabels },
};

export type Category = { id: number; name: string; slug: string; sort: number; count?: number };

export type ProductRow = {
  id: number;
  slug: string;
  title: string;
  summary: string;
  description: string;
  price_cents: number | null;
  compare_cents: number | null;
  price_min_cents: number | null;
  price_max_cents: number | null;
  option1_name: string;
  option2_name: string;
  category_id: number | null;
  category_name?: string | null;
  category_slug?: string | null;
  sku: string;
  availability: string;
  featured: number;
  published: number;
  specs: string;
  created_at: string;
  updated_at: string;
  image_key?: string | null;
  enquiry_count?: number;
};

export type ProductImage = { id: number; product_id: number; key: string; alt: string; sort: number; source_url?: string };

export type Variant = {
  id: number;
  product_id: number;
  option1: string;
  option2: string;
  price_cents: number | null;
  compare_cents: number | null;
  sku: string;
  availability: string;
  image_id: number | null;
  sort: number;
};

export const CONTACT_METHODS = ['whatsapp', 'call', 'sms', 'email'] as const;

export type AdminUser = { id: number; email: string };
export type AppEnv = { Bindings: Env; Variables: { settings: Settings; user: AdminUser } };
