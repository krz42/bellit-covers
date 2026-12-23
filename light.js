// Better light and white balance for a photo, on raw pixels ({ data, width, height }, RGBA). No page access here.
// Only brightness and colour change; nothing is moved or redrawn.

const TARGET = 0.46;      // how bright the face, or the middle of the picture, should be, 0..1
const MIN_GAMMA = 0.5;    // the strongest lift
const MAX_GAIN = 2.6;     // no more than this for any pixel, or black turns into noise
const BALANCE = 0.6;      // how much of the colour cast goes: all of it would kill a sunset
const CAST = [0.84, 1.2]; // limits for one channel

const luma = (r, g, b) => (0.299 * r + 0.587 * g + 0.114 * b) / 255;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

// What to do with a photo, decided on a small copy of it. `needed` is false when the photo is fine as it is.
// `face` ({ x, y, size }, shares of the picture, size of its height) says where to look; without one, the middle.
export function analyse({ data, width, height }, face) {
  const at = face ? { x: face.x, y: face.y, w: face.size * height / width * 0.35, h: face.size * 0.35 } : { x: 0.5, y: 0.45, w: 0.28, h: 0.35 };
  const sum = [0, 0, 0], lights = [];
  let total = 0, count = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = (y * width + x) * 4, r = data[i], g = data[i + 1], b = data[i + 2], l = luma(r, g, b);
    const top = Math.max(r, g, b), vivid = top ? (top - Math.min(r, g, b)) / top : 0;
    if (top < 250 && l > 0.04) { // burnt out or black says nothing about colour; pale and light things (walls, paper) say the most
      const say = l * l * Math.exp(-((vivid / 0.15) ** 2)) + 1e-6;
      sum[0] += r * say; sum[1] += g * say; sum[2] += b * say; count++;
    }
    const dx = (x / width - at.x) / at.w, dy = (y / height - at.y) / at.h, weight = Math.exp(-(dx * dx + dy * dy));
    lights.push([l, weight]); total += weight;
  }
  lights.sort((a, b) => a[0] - b[0]);
  let half = total / 2, middle = 0.5;
  for (const [l, weight] of lights) { half -= weight; if (half <= 0) { middle = clamp(l, 0.02, 0.98); break; } }
  const gamma = clamp(Math.log(TARGET) / Math.log(middle), MIN_GAMMA, 1);

  const grey = (sum[0] + sum[1] + sum[2]) / 3;
  let balance = count ? sum.map((s) => clamp((grey / Math.max(s, grey / 9)) ** BALANCE, ...CAST)) : [1, 1, 1];
  const level = luma(...balance.map((k) => k * 255));
  balance = balance.map((k) => k / level); // colour only, the brightness is the curve's job
  return { gamma, balance, needed: gamma < 0.92 || balance.some((k) => Math.abs(k - 1) > 0.05) };
}

function blur(src, w, h, r) { // mean over a square window, in two passes
  const pass = (from, n, lines, step, jump) => {
    const to = new Float32Array(from.length);
    for (let line = 0; line < lines; line++) {
      let sum = 0, count = 0;
      const at = (i) => from[line * jump + i * step];
      for (let i = 0; i < Math.min(r, n); i++) { sum += at(i); count++; }
      for (let i = 0; i < n; i++) {
        if (i + r < n) { sum += at(i + r); count++; }
        if (i - r - 1 >= 0) { sum -= at(i - r - 1); count--; }
        to[line * jump + i * step] = sum / count;
      }
    }
    return to;
  };
  return pass(pass(src, w, h, 1, w), h, w, w, 1);
}

// The large areas of light and shade without the detail in them, but with sharp borders (a guided filter), so that a dark
// face against a bright sky is lifted without a halo. Returned as two small maps: base = a * light + b.
function areas({ data, width: w, height: h }) {
  const n = w * h, l = new Float32Array(n), ll = new Float32Array(n), r = Math.max(2, Math.round(Math.max(w, h) / 24));
  for (let i = 0; i < n; i++) { l[i] = luma(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]); ll[i] = l[i] * l[i]; }
  const mean = blur(l, w, h, r), mean2 = blur(ll, w, h, r), a = new Float32Array(n), b = new Float32Array(n);
  for (let i = 0; i < n; i++) { const v = Math.max(0, mean2[i] - mean[i] * mean[i]); a[i] = v / (v + 0.01); b[i] = mean[i] * (1 - a[i]); }
  return { a: blur(a, w, h, r), b: blur(b, w, h, r), w, h };
}

// Changes `photo` in place. `small` is the same picture, a few hundred pixels wide.
export function improve(photo, small, { gamma, balance }) {
  const { data, width, height } = photo, { a, b, w, h } = areas(small), [kr, kg, kb] = balance;
  const gains = new Float32Array(1025); // by the brightness of the area
  for (let i = 0; i <= 1024; i++) { const l = Math.max(i / 1024, 0.004); gains[i] = Math.min(MAX_GAIN, l ** gamma / l); }
  for (let y = 0; y < height; y++) {
    const v = clamp((y + 0.5) * h / height - 0.5, 0, h - 1), y0 = v | 0, y1 = Math.min(h - 1, y0 + 1), fy = v - y0;
    for (let x = 0; x < width; x++) {
      const u = clamp((x + 0.5) * w / width - 0.5, 0, w - 1), x0 = u | 0, x1 = Math.min(w - 1, x0 + 1), fx = u - x0;
      const p = y0 * w + x0, q = y0 * w + x1, s = y1 * w + x0, t = y1 * w + x1;
      const wp = (1 - fx) * (1 - fy), wq = fx * (1 - fy), ws = (1 - fx) * fy, wt = fx * fy;
      const i = (y * width + x) * 4, R = data[i], G = data[i + 1], B = data[i + 2];
      const base = (a[p] * wp + a[q] * wq + a[s] * ws + a[t] * wt) * luma(R, G, B) + b[p] * wp + b[q] * wq + b[s] * ws + b[t] * wt;
      let gain = gains[clamp(base * 1024, 0, 1024) | 0];
      const top = Math.max(R * kr, G * kg, B * kb);
      if (gain * top > 255) gain = Math.max(1, 255 / top); // no new burnt-out spots
      data[i] = R * kr * gain; data[i + 1] = G * kg * gain; data[i + 2] = B * kb * gain; // the array rounds and clamps
    }
  }
}
