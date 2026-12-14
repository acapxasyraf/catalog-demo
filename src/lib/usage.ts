import type { Env } from './types';

/**
 * Keeps an eye on Cloudflare's free allowance so the seller is warned before anything is billed.
 *
 * Two sources:
 * - This store, always: the size of its R2 bucket (listed once a day) and of its D1 database.
 * - The whole Cloudflare account, when CF_ACCOUNT_ID and CF_ANALYTICS_TOKEN are set: R2 storage
 *   and operations, D1 storage and reads, Worker requests. The free allowance is per account, so
 *   this is the number that decides billing when several stores share one account.
 *
 * Limits as published by Cloudflare (December 2026). R2 is billed past its allowance; D1 and
 * Workers on the Free plan stop serving instead of billing, which is just as worth warning about.
 */

export const FREE = {
  r2Bytes: 10 * 1e9, // 10 GB-month; decimal GB so the warning comes slightly early
  r2ClassA: 1_000_000, // uploads, lists: per month
  r2ClassB: 10_000_000, // reads: per month
  d1Bytes: 5 * 1e9, // per account
  d1DbBytes: 500 * 1e6, // per database on the Free plan
  d1RowsRead: 5_000_000, // per day
  d1RowsWritten: 100_000, // per day
  workerRequests: 100_000, // per day
} as const;

export type Meter = {
  id: keyof typeof FREE;
  used: number;
  limit: number;
  /** 'storage', 'month' or 'day': what the allowance is measured over. */
  per: 'storage' | 'month' | 'day';
  /** True when going over is billed (R2), false when the service stops instead (D1, Workers Free). */
  billed: boolean;
};

export type UsageSnapshot = {
  checkedAt: string;
  store: { r2Bytes: number; r2Objects: number; d1Bytes: number };
  /** Account-wide numbers; null when no analytics token is set or the query failed. */
  account: null | {
    r2Bytes: number;
    r2Objects: number;
    r2ClassA: number;
    r2ClassB: number;
    d1Bytes: number;
    d1RowsRead: number;
    d1RowsWritten: number;
    workerRequests: number;
    buckets: { name: string; bytes: number }[];
  };
  /** Why account numbers are missing, when a token is set but the query failed. */
  accountError?: string;
};

export const WARN_AT = 0.8;
export const BLOCK_AT = 0.95;

/** The meters worth showing, account-wide where available. */
export function meters(u: UsageSnapshot): Meter[] {
  const a = u.account;
  const out: Meter[] = [
    { id: 'r2Bytes', used: a ? a.r2Bytes : u.store.r2Bytes, limit: FREE.r2Bytes, per: 'storage', billed: true },
  ];
  if (a) {
    out.push(
      { id: 'r2ClassA', used: a.r2ClassA, limit: FREE.r2ClassA, per: 'month', billed: true },
      { id: 'r2ClassB', used: a.r2ClassB, limit: FREE.r2ClassB, per: 'month', billed: true },
      { id: 'd1Bytes', used: a.d1Bytes, limit: FREE.d1Bytes, per: 'storage', billed: false },
      { id: 'd1RowsRead', used: a.d1RowsRead, limit: FREE.d1RowsRead, per: 'day', billed: false },
      { id: 'd1RowsWritten', used: a.d1RowsWritten, limit: FREE.d1RowsWritten, per: 'day', billed: false },
      { id: 'workerRequests', used: a.workerRequests, limit: FREE.workerRequests, per: 'day', billed: false },
    );
  }
  out.push({ id: 'd1DbBytes', used: u.store.d1Bytes, limit: FREE.d1DbBytes, per: 'storage', billed: false });
  return out;
}

export type UsageLevel = 'ok' | 'warn' | 'block';

export function level(m: Pick<Meter, 'used' | 'limit'>): UsageLevel {
  const r = m.used / m.limit;
  return r >= BLOCK_AT ? 'block' : r >= WARN_AT ? 'warn' : 'ok';
}

/** The meter closest to its limit. */
export function worst(u: UsageSnapshot | null | undefined): Meter | null {
  if (!u) return null;
  return meters(u).reduce<Meter | null>((w, m) => (!w || m.used / m.limit > w.used / w.limit ? m : w), null);
}

/** True when new uploads should be refused: storage or upload operations at 95 % or more. */
export function uploadsBlocked(u: UsageSnapshot | null | undefined, guard: boolean): Meter | null {
  if (!guard || !u) return null;
  return meters(u).find((m) => (m.id === 'r2Bytes' || m.id === 'r2ClassA') && level(m) === 'block') ?? null;
}

/* ------------------------------------------------------------------ */
/* Measuring                                                           */
/* ------------------------------------------------------------------ */

async function storeUsage(env: Env): Promise<UsageSnapshot['store']> {
  let r2Bytes = 0;
  let r2Objects = 0;
  let cursor: string | undefined;
  // One list call per 1,000 photos: a few Class A operations a day.
  for (let i = 0; i < 50; i++) {
    const page = await env.MEDIA.list({ cursor, limit: 1000 });
    for (const o of page.objects) {
      r2Bytes += o.size;
      r2Objects++;
    }
    if (!page.truncated) break;
    cursor = page.cursor;
  }
  const meta = (await env.DB.prepare('SELECT 1').run()).meta as { size_after?: number };
  return { r2Bytes, r2Objects, d1Bytes: meta.size_after ?? 0 };
}

const CLASS_B = /^(Head|Get)|^UsageSummary$/;
const FREE_OPS = /^(Delete|Abort)/;

const QUERY = `query($a:String!,$month:Date!,$today:Date!,$dayStart:Time!,$recent:Time!){viewer{accounts(filter:{accountTag:$a}){
 r2s:r2StorageAdaptiveGroups(limit:2000,filter:{datetime_geq:$recent},orderBy:[datetime_DESC]){max{objectCount payloadSize metadataSize} dimensions{bucketName}}
 r2o:r2OperationsAdaptiveGroups(limit:200,filter:{date_geq:$month}){sum{requests} dimensions{actionType}}
 d1s:d1StorageAdaptiveGroups(limit:1000,filter:{date_geq:$today},orderBy:[date_DESC]){max{databaseSizeBytes} dimensions{databaseId}}
 d1a:d1AnalyticsAdaptiveGroups(limit:10,filter:{date_geq:$today}){sum{rowsRead rowsWritten}}
 w:workersInvocationsAdaptive(limit:100,filter:{datetime_geq:$dayStart}){sum{requests}}
}}}`;

type GqlResult = {
  data?: { viewer: { accounts: {
    r2s: { max: { objectCount: number; payloadSize: number; metadataSize: number }; dimensions: { bucketName: string } }[];
    r2o: { sum: { requests: number }; dimensions: { actionType: string } }[];
    d1s: { max: { databaseSizeBytes: number }; dimensions: { databaseId: string } }[];
    d1a: { sum: { rowsRead: number; rowsWritten: number } }[];
    w: { sum: { requests: number } }[];
  }[] } };
  errors?: { message: string }[];
};

async function accountUsage(env: Env, now: Date): Promise<UsageSnapshot['account']> {
  const day = now.toISOString().slice(0, 10);
  const res = await fetch('https://api.cloudflare.com/client/v4/graphql', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.CF_ANALYTICS_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query: QUERY,
      variables: {
        a: env.CF_ACCOUNT_ID,
        month: `${day.slice(0, 7)}-01`,
        today: day,
        dayStart: `${day}T00:00:00Z`,
        recent: new Date(now.getTime() - 3 * 3600_000).toISOString().slice(0, 19) + 'Z',
      },
    }),
    signal: AbortSignal.timeout(10_000),
  });
  const json = (await res.json().catch(() => ({}))) as GqlResult;
  const acc = json.data?.viewer.accounts[0];
  if (!res.ok || !acc) throw new Error(json.errors?.[0]?.message || `Cloudflare answered ${res.status}`);
  // Storage rows come newest first, several per bucket: keep the newest of each.
  const buckets = new Map<string, { bytes: number; objects: number }>();
  for (const r of acc.r2s) {
    if (!buckets.has(r.dimensions.bucketName)) buckets.set(r.dimensions.bucketName, { bytes: r.max.payloadSize + r.max.metadataSize, objects: r.max.objectCount });
  }
  const dbs = new Map<string, number>();
  for (const r of acc.d1s) if (!dbs.has(r.dimensions.databaseId)) dbs.set(r.dimensions.databaseId, r.max.databaseSizeBytes);
  let classA = 0, classB = 0;
  for (const r of acc.r2o) {
    const op = r.dimensions.actionType;
    if (FREE_OPS.test(op)) continue;
    if (CLASS_B.test(op)) classB += r.sum.requests;
    else classA += r.sum.requests;
  }
  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
  return {
    r2Bytes: sum([...buckets.values()].map((b) => b.bytes)),
    r2Objects: sum([...buckets.values()].map((b) => b.objects)),
    r2ClassA: classA,
    r2ClassB: classB,
    d1Bytes: sum([...dbs.values()]),
    d1RowsRead: sum(acc.d1a.map((r) => r.sum.rowsRead)),
    d1RowsWritten: sum(acc.d1a.map((r) => r.sum.rowsWritten)),
    workerRequests: sum(acc.w.map((r) => r.sum.requests)),
    buckets: [...buckets.entries()].map(([name, b]) => ({ name, bytes: b.bytes })).sort((x, y) => y.bytes - x.bytes),
  };
}

export async function measureUsage(env: Env): Promise<UsageSnapshot> {
  const now = new Date();
  const snap: UsageSnapshot = { checkedAt: now.toISOString(), store: await storeUsage(env), account: null };
  if (env.CF_ANALYTICS_TOKEN && env.CF_ACCOUNT_ID) {
    try {
      snap.account = await accountUsage(env, now);
    } catch (e) {
      snap.accountError = e instanceof Error ? e.message.slice(0, 200) : 'The query failed.';
    }
  }
  return snap;
}

/* ------------------------------------------------------------------ */
/* Stored snapshot                                                     */
/* ------------------------------------------------------------------ */

export async function readUsage(db: D1Database): Promise<UsageSnapshot | null> {
  const row = await db.prepare("SELECT value FROM settings WHERE key = 'usage'").first<{ value: string }>();
  if (!row) return null;
  try {
    return JSON.parse(row.value) as UsageSnapshot;
  } catch {
    return null;
  }
}

export async function refreshUsage(env: Env): Promise<UsageSnapshot> {
  const snap = await measureUsage(env);
  await env.DB
    .prepare("INSERT INTO settings (key, value) VALUES ('usage', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .bind(JSON.stringify(snap))
    .run();
  return snap;
}

/** Adds a just-uploaded file to the stored numbers, so the guard reacts before the next daily check. */
export async function addUpload(db: D1Database, bytes: number) {
  await db
    .prepare(
      `UPDATE settings SET value = json_set(value,
         '$.store.r2Bytes', json_extract(value, '$.store.r2Bytes') + ?1,
         '$.store.r2Objects', json_extract(value, '$.store.r2Objects') + 1,
         '$.account.r2Bytes', CASE WHEN json_type(value, '$.account') = 'object' THEN json_extract(value, '$.account.r2Bytes') + ?1 END,
         '$.account.r2ClassA', CASE WHEN json_type(value, '$.account') = 'object' THEN json_extract(value, '$.account.r2ClassA') + 1 END)
       WHERE key = 'usage'`,
    )
    .bind(bytes)
    .run();
}

export const STALE_MS = 24 * 3600_000;
export const isStale = (u: UsageSnapshot | null) => !u || Date.now() - Date.parse(u.checkedAt) > STALE_MS;
