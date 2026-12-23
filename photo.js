// From a picture file to what the covers are drawn from: the photo, the same in better light, and the place of the
// face or, without one, of the main thing.
import { analyse, improve } from './light.js';
import { findFocus } from './focus.js';
import { findFace } from './face.js';

const WIDEST = 3840, MOST = 11e6; // pixels: enough for a cover, and within what a phone's browser can hold

function copy(image, scale, read) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale)); canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const c = canvas.getContext('2d', { willReadFrequently: read });
  c.fillStyle = '#17130c'; c.fillRect(0, 0, canvas.width, canvas.height); // under a transparent picture
  c.imageSmoothingQuality = 'high';
  c.drawImage(image, 0, 0, canvas.width, canvas.height);
  return { canvas, c, pixels: () => c.getImageData(0, 0, canvas.width, canvas.height) };
}

export async function readPhoto(file) {
  const image = new Image(), url = URL.createObjectURL(file);
  image.src = url;
  try { await image.decode(); } finally { URL.revokeObjectURL(url); }
  const { naturalWidth: w, naturalHeight: h } = image;
  const scale = Math.min(1, WIDEST / w, Math.sqrt(MOST / (w * h)));

  const small = copy(image, Math.min(1, 480 / Math.max(w, h)), true).pixels(), lit = new ImageData(small.data.slice(), small.width, small.height);
  improve(lit, small, analyse(small)); // a face in the dark is found better in light
  const face = await findFace(lit).catch((error) => { console.error(error); return null; });

  const subject = face ?? findFocus(small);

  const plain = copy(image, scale).canvas, how = analyse(small, face);
  if (!how.needed) return { subject, plain, better: null };
  const work = copy(image, scale, true), pixels = work.pixels();
  improve(pixels, small, how);
  const better = document.createElement('canvas'); // a fresh one: the browser keeps it ready for drawing, not for reading
  better.width = plain.width; better.height = plain.height;
  better.getContext('2d').putImageData(pixels, 0, 0);
  return { subject, plain, better };
}
