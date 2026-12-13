/**
 * Generates deterministic homeware illustrations for demo products, so the
 * catalog looks real before any photos are uploaded. Seed format: "<kind>-<n>".
 */
const PALETTES: [string, string][] = [
  ['#E4EBE8', '#4F7A6D'],
  ['#EFE5DA', '#B06C43'],
  ['#E3E6EE', '#4B5C8C'],
  ['#EDE6DE', '#6F513D'],
  ['#E5EDE3', '#71905C'],
  ['#EFE3E2', '#A0504F'],
  ['#E8E4EE', '#67548A'],
  ['#ECEADF', '#8A7F45'],
  ['#E0EBEE', '#357486'],
  ['#EAE7E2', '#3C3A36'],
];

function rng(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

const F = 640; // floor line
const r1 = (n: number) => Math.round(n * 10) / 10;

function vase(R: () => number) {
  const h = 300 + R() * 160, top = F - h;
  const nw = 30 + R() * 40, lw = nw + 10 + R() * 22, bw = 100 + R() * 90, base = 55 + R() * 40;
  const belly = top + h * (0.45 + R() * 0.25);
  const L = (x: number) => r1(400 - x), Rr = (x: number) => r1(400 + x);
  return `<path d="M${L(lw)} ${top} L${Rr(lw)} ${top} C${Rr(nw)} ${top + 30} ${Rr(nw)} ${top + 50} ${Rr(nw)} ${r1(top + 70)}
    C${Rr(nw)} ${r1(belly - 90)} ${Rr(bw)} ${r1(belly - 70)} ${Rr(bw)} ${r1(belly)}
    C${Rr(bw)} ${r1(belly + 90)} ${Rr(base + 20)} ${F - 20} ${Rr(base)} ${F} L${L(base)} ${F}
    C${L(base + 20)} ${F - 20} ${L(bw)} ${r1(belly + 90)} ${L(bw)} ${r1(belly)}
    C${L(bw)} ${r1(belly - 70)} ${L(nw)} ${r1(belly - 90)} ${L(nw)} ${r1(top + 70)}
    C${L(nw)} ${top + 50} ${L(nw)} ${top + 30} ${L(lw)} ${top} Z" fill="url(#g)"/>
    <ellipse cx="400" cy="${r1(top)}" rx="${r1(lw)}" ry="9" fill="#000" opacity=".25"/>`;
}

function bowl(R: () => number) {
  const w = 170 + R() * 80, h = 110 + R() * 70, rim = F - h, foot = w * (0.32 + R() * 0.1);
  return `<path d="M${r1(400 - w)} ${r1(rim)} C${r1(400 - w)} ${r1(rim + h * 0.9)} ${r1(400 - foot - 30)} ${F} ${r1(400 - foot)} ${F}
    L${r1(400 + foot)} ${F} C${r1(400 + foot + 30)} ${F} ${r1(400 + w)} ${r1(rim + h * 0.9)} ${r1(400 + w)} ${r1(rim)} Z" fill="url(#g)"/>
    <ellipse cx="400" cy="${r1(rim)}" rx="${r1(w)}" ry="${r1(w * 0.16)}" fill="#fff" opacity=".28"/>
    <ellipse cx="400" cy="${r1(rim + 4)}" rx="${r1(w - 16)}" ry="${r1(w * 0.12)}" fill="#000" opacity=".18"/>`;
}

function mug(R: () => number) {
  const w = 150 + R() * 50, h = 190 + R() * 70, x = 380 - w / 2, top = F - h;
  return `<path d="M${r1(x + w - 6)} ${r1(top + h * 0.25)} c90 -6 96 ${r1(h * 0.55)} 0 ${r1(h * 0.55)}" fill="none" stroke="url(#g)" stroke-width="26" stroke-linecap="round"/>
    <rect x="${r1(x)}" y="${r1(top)}" width="${r1(w)}" height="${r1(h)}" rx="22" fill="url(#g)"/>
    <ellipse cx="${r1(x + w / 2)}" cy="${r1(top + 4)}" rx="${r1(w / 2 - 4)}" ry="14" fill="#000" opacity=".2"/>
    <rect x="${r1(x)}" y="${r1(top + h * (0.35 + R() * 0.3))}" width="${r1(w)}" height="10" fill="#fff" opacity=".22"/>`;
}

function plate(R: () => number) {
  const r = 230 + R() * 50;
  return `<circle cx="400" cy="390" r="${r1(r)}" fill="url(#g)"/>
    <circle cx="400" cy="390" r="${r1(r * 0.66)}" fill="#000" opacity=".14"/>
    <circle cx="400" cy="390" r="${r1(r * 0.62)}" fill="#fff" opacity=".12"/>
    <circle cx="400" cy="390" r="${r1(r * 0.9)}" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="3" stroke-dasharray="${r1(4 + R() * 14)} 10"/>`;
}

function lamp(R: () => number) {
  const sh = 150 + R() * 60, stw = 230 + R() * 90, sbw = 110 + R() * 40;
  const stemTop = 300 - R() * 60;
  const shadeTop = stemTop - sh + 40;
  return `<rect x="392" y="${r1(stemTop)}" width="16" height="${r1(F - stemTop)}" fill="#2a2a2a" opacity=".7"/>
    <ellipse cx="400" cy="${F - 8}" rx="${r1(80 + R() * 30)}" ry="16" fill="url(#g)"/>
    <path d="M${r1(400 - sbw / 2)} ${r1(shadeTop)} L${r1(400 + sbw / 2)} ${r1(shadeTop)} L${r1(400 + stw / 2)} ${r1(shadeTop + sh)} L${r1(400 - stw / 2)} ${r1(shadeTop + sh)} Z" fill="url(#g)"/>
    <ellipse cx="400" cy="${r1(shadeTop + sh)}" rx="${r1(stw / 2)}" ry="16" fill="#fff6d8" opacity=".85"/>`;
}

function candle(R: () => number) {
  const w = 120 + R() * 80, h = 160 + R() * 180, top = F - h;
  return `<rect x="${r1(400 - w / 2)}" y="${r1(top)}" width="${r1(w)}" height="${r1(h)}" rx="12" fill="url(#g)"/>
    <ellipse cx="400" cy="${r1(top + 6)}" rx="${r1(w / 2 - 6)}" ry="14" fill="#fff" opacity=".3"/>
    <rect x="397" y="${r1(top - 26)}" width="6" height="30" fill="#2b2b2b"/>
    <path d="M400 ${r1(top - 92)} C418 ${r1(top - 60)} 416 ${r1(top - 30)} 400 ${r1(top - 26)} C384 ${r1(top - 30)} 382 ${r1(top - 60)} 400 ${r1(top - 92)} Z" fill="#f4b740"/>`;
}

function basket(R: () => number) {
  const tw = 220 + R() * 70, bw = tw * (0.7 + R() * 0.15), h = 200 + R() * 120, top = F - h;
  const rows = 5 + Math.floor(R() * 4);
  let weave = '';
  for (let i = 1; i < rows; i++) {
    const y = top + (h * i) / rows;
    const half = tw / 2 - ((tw - bw) / 2) * (i / rows);
    weave += `<path d="M${r1(400 - half)} ${r1(y)} Q400 ${r1(y + 14)} ${r1(400 + half)} ${r1(y)}" stroke="#000" stroke-opacity=".18" stroke-width="5" fill="none"/>`;
  }
  return `<path d="M${r1(400 - tw / 2)} ${r1(top)} L${r1(400 + tw / 2)} ${r1(top)} L${r1(400 + bw / 2)} ${F} L${r1(400 - bw / 2)} ${F} Z" fill="url(#g)"/>
    ${weave}
    <path d="M${r1(400 - tw / 2 + 30)} ${r1(top)} Q400 ${r1(top - 120 - R() * 50)} ${r1(400 + tw / 2 - 30)} ${r1(top)}" fill="none" stroke="url(#g)" stroke-width="14"/>
    <ellipse cx="400" cy="${r1(top)}" rx="${r1(tw / 2)}" ry="16" fill="#000" opacity=".22"/>`;
}

function cushion(R: () => number) {
  const s = 300 + R() * 60, rot = -6 + R() * 12, cy = F - s / 2 - 10;
  const stripes = Math.floor(R() * 3);
  let pat = '';
  if (stripes === 0) for (let i = 1; i < 6; i++) pat += `<rect x="${r1(400 - s / 2)}" y="${r1(cy - s / 2 + (s * i) / 6)}" width="${r1(s)}" height="10" fill="#fff" opacity=".25"/>`;
  if (stripes === 1) for (let i = 1; i < 5; i++) for (let j = 1; j < 5; j++) pat += `<circle cx="${r1(400 - s / 2 + (s * i) / 5)}" cy="${r1(cy - s / 2 + (s * j) / 5)}" r="9" fill="#fff" opacity=".3"/>`;
  if (stripes === 2) pat = `<path d="M${r1(400 - s / 2)} ${r1(cy)} L400 ${r1(cy - s / 2)} L${r1(400 + s / 2)} ${r1(cy)} L400 ${r1(cy + s / 2)} Z" fill="#fff" opacity=".2"/>`;
  return `<g transform="rotate(${r1(rot)} 400 ${r1(cy)})"><rect x="${r1(400 - s / 2)}" y="${r1(cy - s / 2)}" width="${r1(s)}" height="${r1(s)}" rx="60" fill="url(#g)"/>${pat}</g>`;
}

const KINDS: Record<string, (R: () => number) => string> = { vase, bowl, mug, plate, lamp, candle, basket, cushion };

export function placeholderSvg(seed: string): string {
  const R = rng(seed);
  const kind = seed.split('-')[0];
  const draw = KINDS[kind];
  const [bg, fg] = PALETTES[Math.floor(R() * PALETTES.length)];
  if (!draw) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800"><rect width="800" height="800" fill="#E6EAE8"/><path d="M330 430l50-60 40 45 30-30 50 45z" fill="#9aa8a3"/><circle cx="460" cy="340" r="20" fill="#9aa8a3"/></svg>`;
  }
  const shadow = kind === 'plate' ? '' : `<ellipse cx="400" cy="${F + 6}" rx="230" ry="22" fill="#000" opacity=".08"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800">
<defs><linearGradient id="g" x1="0" x2="1"><stop offset="0" stop-color="${fg}"/><stop offset=".45" stop-color="${fg}" stop-opacity=".82"/><stop offset="1" stop-color="${fg}"/></linearGradient>
<linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${bg}"/><stop offset="1" stop-color="${bg}" stop-opacity=".7"/></linearGradient></defs>
<rect width="800" height="800" fill="${bg}"/><rect y="${F}" width="800" height="${800 - F}" fill="#000" opacity=".035"/>
${shadow}${draw(R)}</svg>`;
}
