// Soft cumulus clouds for the NIMBUS sky, drawn as SVG and handed to <img> as data URLs. The browser rasterises each
// image once, so moving clouds around costs no more than moving pictures.
//
// A cloud is a heap of puffs lit from above: big puffs along a flat base (rounder and taller in the middle), smaller
// ones bubbling up on their shoulders. Each puff is a shaded disc with a brighter disc shifted up and left, and puffs
// lower down are painted last, so they sit in front and draw the folds between puffs. Fractal noise then roughens
// every edge, a blurred white halo gives the wispy rim, and a lavender shadow sits underneath. The seed makes every
// cloud its own shape, and the same shape on every visit.

const W = 640
const H = 400

function random(seed) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

const mix = (from, to, amount) => {
  const a = from.match(/\w\w/g).map(hex => parseInt(hex, 16))
  const b = to.match(/\w\w/g).map(hex => parseInt(hex, 16))
  return `#${a.map((value, index) => Math.round(value + (b[index] - value) * amount).toString(16).padStart(2, '0')).join('')}`
}

// `full` clouds (the ones that carry words) are always wide, tall heaps, so there is body behind the text.
function puffList(seed, full) {
  const rand = random(seed * 9973 + 17)
  const widthFactor = full ? 0.9 + rand() * 0.1 : 0.7 + rand() * 0.3
  const heightFactor = full ? 1.15 + rand() * 0.15 : 0.85 + rand() * 0.45
  const half = W * 0.36 * widthFactor
  const base = H * 0.76
  const big = []
  const count = 5 + Math.floor(rand() * 3)
  for (let index = 0; index < count; index += 1) {
    const t = (index + 0.5) / count
    const bell = Math.sin(Math.PI * t) ** 0.8
    const r = (30 + 66 * bell * heightFactor) * (0.85 + rand() * 0.3)
    big.push({ x: W / 2 - half + t * half * 2 + (rand() - 0.5) * 24, y: base - r * 0.62 - bell * 28 * heightFactor * rand(), r })
  }
  const small = []
  const extra = 7 + Math.floor(rand() * 5)
  for (let index = 0; index < extra; index += 1) {
    const parent = big[1 + Math.floor(rand() * (big.length - 2))]
    const angle = (-155 + rand() * 130) * Math.PI / 180
    const r = parent.r * (0.34 + rand() * 0.24)
    small.push({ x: parent.x + Math.cos(angle) * parent.r * 0.72, y: Math.max(r + 16, parent.y + Math.sin(angle) * parent.r * 0.72), r })
  }
  // Higher puffs are further back, so paint from the top down.
  return { puffs: [...small, ...big].sort((left, right) => left.y - right.y), base, half }
}

/** One cloud as an SVG string. */
export function cloudSvg(seed, full = false) {
  const { puffs, base, half } = puffList(seed, full)
  const top = Math.min(...puffs.map(puff => puff.y - puff.r))
  const depth = puff => Math.min(1, Math.max(0, (puff.y - top) / (base - top)))
  // Three lights by height: puffs near the base sit in their own shade.
  const tiers = [0, 1, 2].map(tier => {
    const edge = mix('ddd7f5', 'b6ace2', tier / 2)
    const mid = mix('f7f5ff', 'e2ddf6', tier / 2)
    return `<radialGradient id="p${tier}" cx=".42" cy=".34" r=".7" fx=".36" fy=".26">`
      + `<stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="${mix('ffffff', 'f6f4ff', tier / 2)}"/>`
      + `<stop offset=".8" stop-color="${mid}"/><stop offset="1" stop-color="${edge}"/></radialGradient>`
  }).join('')
  const body = `<ellipse cx="${W / 2}" cy="${base - 6}" rx="${half * 0.98}" ry="30" fill="url(#p2)"/>`
    + puffs.map(puff => `<circle cx="${puff.x.toFixed(1)}" cy="${puff.y.toFixed(1)}" r="${puff.r.toFixed(1)}" fill="url(#p${Math.round(depth(puff) * 2)})"/>`).join('')
  const outline = puffs.map(puff => `<circle cx="${puff.x.toFixed(1)}" cy="${puff.y.toFixed(1)}" r="${puff.r.toFixed(1)}"/>`).join('')
    + `<ellipse cx="${W / 2}" cy="${base}" rx="${half}" ry="24"/>`
  const noise = (id, scale, blur, frequency, octaves = 4) => `<filter id="${id}" x="-30%" y="-40%" width="160%" height="180%">`
    + `<feTurbulence type="fractalNoise" baseFrequency="${frequency}" numOctaves="${octaves}" seed="${seed}" result="n"/>`
    + `<feDisplacementMap in="SourceGraphic" in2="n" scale="${scale}" xChannelSelector="R" yChannelSelector="G" result="d"/>`
    + `<feGaussianBlur in="d" stdDeviation="${blur}"/></filter>`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">`
    + '<defs>' + tiers + noise('s', 70, 20, 0.01, 3) + noise('r', 90, 10, 0.014) + noise('b', 46, 4.5, 0.022, 5) + '</defs>'
    + `<g filter="url(#s)" fill="#7d6fcb" opacity=".22" transform="translate(4 30)">${outline}</g>`
    + `<g filter="url(#r)" fill="#ffffff" opacity=".7">${outline}</g>`
    + `<g filter="url(#b)">${body}</g>`
    + '</svg>'
}

const cache = new Map()

/** A cloud as an image URL, made once per seed (and kind). */
export function cloudImage(seed, full = false) {
  const key = `${seed}${full ? 'f' : ''}`
  if (!cache.has(key)) cache.set(key, `data:image/svg+xml;charset=utf-8,${encodeURIComponent(cloudSvg(seed, full))}`)
  return cache.get(key)
}

/** Width : height of every cloud image. */
export const CLOUD_RATIO = W / H
