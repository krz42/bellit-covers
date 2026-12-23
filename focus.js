// Finds what a photo is about when there is no face to go by: a book held up, a dog. No page access here.
// The main thing differs in colour from the photo's borders, is sharper than the rest and is not far from the middle.
// Takes a small picture ({ data, width, height }, RGBA), gives a box { x0, y0, x1, y1 } in shares of it, or null.

const GRID = 64, LEAST = 6; // cells along the longer side; the smallest box, in cells

export function findFocus(picture) {
  const { width, height } = picture, longer = Math.max(width, height);
  const w = Math.max(LEAST, Math.round(GRID * width / longer)), h = Math.max(LEAST, Math.round(GRID * height / longer));
  const { colours, detail } = cells(picture, w, h);
  const odd = scaled(mean(unlikeBorder(colours, w, h), w, h, 1)), sharp = scaled(mean(detail, w, h, 2));
  if (!odd || !sharp) return null; // one flat colour
  const worth = scaled(odd.map((v, i) => {
    const dx = ((i % w) / w - 0.5) / 0.3, dy = (Math.floor(i / w) / h - 0.55) / 0.45;
    return (v + sharp[i]) * Math.exp(-(dx * dx + dy * dy));
  }));
  if (!worth) return null;
  const average = worth.reduce((a, b) => a + b) / worth.length;
  const spread = Math.sqrt(worth.reduce((a, b) => a + (b - average) ** 2, 0) / worth.length);
  return bestBox(worth.map((v) => v - average - 0.35 * spread), w, h);
}

function lab(r, g, b) {
  const [R, G, B] = [r, g, b].map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  const f = (t) => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  const x = f((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.9505), y = f(0.2126 * R + 0.7152 * G + 0.0722 * B), z = f((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.089);
  return [2.55 * (116 * y - 16), 750 * (x - y), 300 * (y - z)]; // colour counts one and a half times
}

function cells({ data, width, height }, w, h) {
  const sums = Array.from({ length: w * h }, () => [0, 0, 0, 0, 0]), grey = new Float32Array(width * height);
  for (let i = 0; i < grey.length; i++) grey[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
  const soft = mean(grey, width, height, 1);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = y * width + x, s = sums[Math.floor(y * h / height) * w + Math.floor(x * w / width)];
    s[0] += data[i * 4]; s[1] += data[i * 4 + 1]; s[2] += data[i * 4 + 2]; s[3] += Math.abs(grey[i] - soft[i]); s[4]++;
  }
  const detail = sums.map((s) => s[3] / Math.max(1, s[4])), most = [...detail].sort((a, b) => a - b)[Math.floor(detail.length * 0.95)];
  return { colours: sums.map((s) => { const n = Math.max(1, s[4]); return lab(s[0] / n, s[1] / n, s[2] / n); }), detail: detail.map((d) => Math.min(d, most)) };
}

// How far each cell's colour is from the most similar ones along the left, right and upper border (people stand on the lower one).
function unlikeBorder(colours, w, h) {
  const border = colours.filter((_, i) => i % w < 3 || i % w >= w - 3 || i < 3 * w);
  return colours.map((c) => {
    const far = Float32Array.from(border, (b) => Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2])).sort();
    return far.subarray(0, 25).reduce((a, b) => a + b) / Math.min(25, far.length);
  });
}

function mean(values, w, h, r) { // over a square window
  const out = new Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let sum = 0, n = 0;
    for (let v = Math.max(0, y - r); v <= Math.min(h - 1, y + r); v++) for (let u = Math.max(0, x - r); u <= Math.min(w - 1, x + r); u++) { sum += values[v * w + u]; n++; }
    out[y * w + x] = sum / n;
  }
  return out;
}

function scaled(values) { // to 0..1; null when they are all alike
  let lo = Infinity, hi = -Infinity;
  for (const v of values) { if (v < lo) lo = v; if (v > hi) hi = v; }
  return hi - lo < 1e-3 ? null : values.map((v) => (v - lo) / (hi - lo));
}

function bestBox(gain, w, h) { // the box with the largest sum
  const total = new Float64Array((w + 1) * (h + 1)), at = (x, y) => total[y * (w + 1) + x];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) total[(y + 1) * (w + 1) + x + 1] = gain[y * w + x] + at(x, y + 1) + at(x + 1, y) - at(x, y);
  let best = 0, box = null;
  for (let y0 = 0; y0 <= h - LEAST; y0++) for (let y1 = y0 + LEAST; y1 <= h; y1++)
    for (let x0 = 0; x0 <= w - LEAST; x0++) for (let x1 = x0 + LEAST; x1 <= w; x1++) {
      const sum = at(x1, y1) - at(x0, y1) - at(x1, y0) + at(x0, y0);
      if (sum > best) { best = sum; box = { x0: x0 / w, y0: y0 / h, x1: x1 / w, y1: y1 / h }; }
    }
  return box;
}
