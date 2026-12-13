import type { Env } from './types';

export const MAX_UPLOAD = 10 * 1024 * 1024;
// SVG is excluded: an uploaded SVG could run script on the store's own domain.
const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif' };

export class UserError extends Error {}

/** Checks the first bytes so a renamed file can't pass as an image. */
function sniff(buf: ArrayBuffer): string | null {
  const b = new Uint8Array(buf.slice(0, 16));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return 'image/gif';
  if (String.fromCharCode(...b.slice(0, 4)) === 'RIFF' && String.fromCharCode(...b.slice(8, 12)) === 'WEBP') return 'image/webp';
  if (String.fromCharCode(...b.slice(4, 12)).startsWith('ftypavi')) return 'image/avif';
  return null;
}

async function store(env: Env, buf: ArrayBuffer, prefix: string, label: string) {
  if (buf.byteLength > MAX_UPLOAD) throw new UserError(`“${label}” is larger than 10 MB.`);
  const type = sniff(buf);
  if (!type) throw new UserError(`“${label}” is not a JPG, PNG, WebP, GIF or AVIF image.`);
  const key = `${prefix}/${crypto.randomUUID()}.${EXT[type]}`;
  await env.MEDIA.put(key, buf, { httpMetadata: { contentType: type } });
  return key;
}

/** Stores an uploaded file in R2. Returns null for an empty file input. */
export async function putImage(env: Env, file: unknown, prefix: string): Promise<string | null> {
  if (!(file instanceof File) || file.size === 0) return null;
  return store(env, await file.arrayBuffer(), prefix, file.name);
}

/** Downloads an image from a web address into R2 (used by CSV import). */
export async function fetchImage(env: Env, url: string, prefix: string): Promise<string> {
  let res: Response;
  try {
    res = await fetch(url, { headers: { Accept: 'image/*' }, signal: AbortSignal.timeout(10_000) });
  } catch {
    throw new UserError(`Could not download ${url}.`);
  }
  if (!res.ok) throw new UserError(`Could not download ${url} (error ${res.status}).`);
  return store(env, await res.arrayBuffer(), prefix, url);
}

export async function deleteImage(env: Env, key: string | null | undefined) {
  if (key && !key.startsWith('ph:')) await env.MEDIA.delete(key);
}
