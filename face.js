// Finds the main face in a small picture ({ data, width, height }, RGBA). Everything runs here, nothing is sent anywhere.
// Finds people looking roughly at the camera, not dogs: null then, and the page does without a face.
import pico from './pico/pico.js';

const SURE = 10; // summed score: in trials a real face got 15 to 640, anything else at most 2

let finder;
export async function findFace({ data, width, height }) {
  finder ??= fetch('pico/facefinder').then((r) => { if (!r.ok) throw Error('no facefinder'); return r.arrayBuffer(); })
    .then((b) => pico.unpack_cascade(new Int8Array(b)));
  const classify = await finder, pixels = new Uint8Array(width * height);
  for (let i = 0; i < pixels.length; i++) pixels[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
  const side = Math.min(width, height);
  const seen = pico.run_cascade({ pixels, nrows: height, ncols: width, ldim: width }, classify,
    { shiftfactor: 0.05, scalefactor: 1.1, minsize: side * 0.1, maxsize: side });
  const [best] = pico.cluster_detections(seen, 0.2).filter((f) => f[3] > SURE).sort((a, b) => b[3] * b[2] - a[3] * a[2]);
  return best ? { x: best[1] / width, y: best[0] / height, size: best[2] / height, score: best[3] } : null; // size: of the face, as a share of the height
}
