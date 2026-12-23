// Draws one cover on a canvas.
import { WIDTH, HEIGHT, TAG_HEIGHT, layout } from './cover.js';

const YELLOW = '#ffd21f', INK = '#17130c', SHADE = '11,8,6';
const font = (size) => `900 ${size}px "Sofia Sans Extra Condensed", sans-serif`;

const ruler = document.createElement('canvas').getContext('2d');
function measure(text) {
  ruler.font = font(200);
  const m = ruler.measureText(text.toUpperCase());
  return { w: m.width / 200, a: m.actualBoundingBoxAscent / 200, d: m.actualBoundingBoxDescent / 200 };
}

// Smootherstep: flat at both ends, so the eye finds no edge where the shade begins or stops.
const ease = (t) => t * t * t * (t * (6 * t - 15) + 10);
function fade(gradient, alpha, hold) {
  for (let i = 0; i <= 20; i++) gradient.addColorStop(hold + (1 - hold) * i / 20, `rgba(${SHADE},${(alpha * (1 - ease(i / 20))).toFixed(3)})`);
  return gradient;
}
function oval(c, x, y, rx, ry, alpha, hold) {
  c.save(); c.translate(x, y); c.scale(rx, ry);
  c.fillStyle = fade(c.createRadialGradient(0, 0, 0, 0, 0, 1), alpha, hold);
  c.fillRect(-1, -1, 2, 2); c.restore();
}

function shade(c, L) {
  if (L.text?.lines.length > 1) { // the whole side, top to bottom
    const end = L.edge + 320, g = L.right ? c.createLinearGradient(WIDTH, 0, WIDTH - end, 0) : c.createLinearGradient(0, 0, end, 0);
    c.fillStyle = fade(g, 0.88, L.edge * 0.55 / end); c.fillRect(0, 0, WIDTH, HEIGHT);
  } else if (L.width) { // one line sits low, so only the corner and the place behind the letters
    oval(c, L.right ? WIDTH : 0, HEIGHT, L.edge + 330, HEIGHT - L.top + 330, 0.85, 0.4);
    oval(c, L.x + L.width / 2, (L.top + L.bottom) / 2, L.width * 0.75 + 90, (L.bottom - L.top) * 0.75 + 90, 0.55, 0.3);
  }
}

// `photo` is a canvas, `subject` what the text keeps clear of (see cover.js).
export function drawCover(canvas, photo, subject,variant, tag, title, scale = 1) {
  canvas.width = WIDTH * scale; canvas.height = HEIGHT * scale;
  const c = canvas.getContext('2d');
  c.scale(scale, scale); c.imageSmoothingQuality = 'high';
  const L = layout(variant, tag, title, photo, subject, measure);
  c.fillStyle = INK; c.fillRect(0, 0, WIDTH, HEIGHT); // under a transparent picture
  c.drawImage(photo, L.photo.x, L.photo.y, L.photo.w, L.photo.h);
  shade(c, L);
  if (L.tag) {
    c.fillStyle = YELLOW; c.fillRect(L.x, L.top, L.tag.width, TAG_HEIGHT);
    c.fillStyle = INK; c.font = font(L.tag.size);
    c.fillText(L.tag.text.toUpperCase(), L.x + L.tag.pad, L.top + TAG_HEIGHT / 2 + measure('Н').a * L.tag.size / 2);
  }
  if (L.text) {
    const { lines, line: distance, size, capital } = L.text;
    c.fillStyle = '#fff'; c.font = font(size);
    lines.forEach((line, i) => c.fillText(line.toUpperCase(), L.x, L.bottom - (lines.length - 1 - i) * size * capital * distance));
  }
}
