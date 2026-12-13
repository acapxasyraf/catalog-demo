import { DEFAULT_SETTINGS, type Settings } from './types';

export async function getSettings(db: D1Database): Promise<Settings> {
  const row = await db.prepare("SELECT value FROM settings WHERE key = 'store'").first<{ value: string }>();
  if (!row) return structuredClone(DEFAULT_SETTINGS);
  let stored: Partial<Settings> = {};
  try { stored = JSON.parse(row.value); } catch { /* fall back to defaults */ }
  return {
    ...DEFAULT_SETTINGS,
    ...stored,
    contactMethods: { ...DEFAULT_SETTINGS.contactMethods, ...(stored.contactMethods ?? {}) },
    socials: { ...DEFAULT_SETTINGS.socials, ...(stored.socials ?? {}) },
  };
}

export async function saveSettings(db: D1Database, s: Settings) {
  await db
    .prepare("INSERT INTO settings (key, value) VALUES ('store', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .bind(JSON.stringify(s))
    .run();
}
