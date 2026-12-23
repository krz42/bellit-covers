// node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { variants, chunks, fit, layout, fileName } from './cover.js';
import { analyse, improve } from './light.js';
import { findFocus } from './focus.js';

const measure = (s) => ({ w: s.length * 0.4, a: /[ЎЁЙ]/i.test(s) ? 0.84 : 0.7, d: /[,;]/.test(s) ? 0.16 : 0 }); // a font where every letter is equally wide
const PHOTO = { width: 1920, height: 1080 };
const FACES = [null, { x: 0.42, y: 0.34, size: 0.38 }, { x: 0.71, y: 0.34, size: 0.17 }, { x: 0.05, y: 0.1, size: 0.2 }, { x: 0.5, y: 0.5, size: 0.9 }];
const LONG ='Як я цэлы тыдзень чытала толькі беларускую класіку і ледзь не звар’яцела';

test('a short word stays with the next one, a dash with the previous one', () => {
  assert.deepEqual(chunks('Чытаю і ем'), ['Чытаю', 'і ем']);
  assert.deepEqual(chunks('«Каласы пад сярпом тваім» — нарэшце!'), ['«Каласы', 'пад сярпом', 'тваім» —', 'нарэшце!']);
  assert.deepEqual(chunks('Кава і'), ['Кава', 'і']);
  assert.deepEqual(chunks('   '), []);
});

test('no title loses a word, and only a long one takes more than three lines', () => {
  for (const title of ['Ем', 'Чытаю і ем', 'Здароўе, Гары Потэр і падкаст', LONG]) {
    const { lines } = fit(title, 580, 500, measure);
    assert.equal(lines.join(' '), title);
    assert.ok(lines.length <= (title === LONG ? 5 : 3), title);
  }
});

test('lines of a title never touch, and stay tight where nothing sticks out', () => {
  const line = (title) => { // in capital heights, for a title that breaks into two lines
    const { lines, line } = fit(title, 400, 500, measure);
    assert.equal(lines.length, 2, title);
    return line;
  };
  assert.equal(line('Кнігі сабака'), 1.22);
  assert.ok(line('Кнігі, сабака') * 0.7 > 0.7 + 0.16 + 0.05); // a comma above a letter
  assert.ok(line('Кнігі ўтульна') * 0.7 > 0.84 + 0.05); // «Ў» under a letter
  assert.ok(line('Кнігі, ранкаўсё') * 0.7 > 0.84 + 0.16 + 0.05); // a comma right above «Ў»
  assert.ok(line('Кнігі, ўтульна') < line('Кнігі, ранкаўсё')); // the same two apart need less
});

test('text stays inside the cover and, on the right, above the time badge', () => {
  for (const v of variants(PHOTO, null)) for (const title of ['', 'Ўлогмас', 'Чытаю і ем', LONG, 'Літаратуразнаўстваведаннеабавязкова'])
    for (const tag of ['', 'Тыдзень чытання', 'Вельмі доўгі дадатковы тэкст пра ўсё']) {
      const L = layout(v, tag, title, PHOTO, null, measure), where = JSON.stringify([v, title, tag]);
      assert.ok(L.x >= 47.9 && L.x + L.width <= 1232.1, where);
      assert.ok(L.top >= 47.9 && L.bottom <= (v.right ? 550 : 672), where);
      assert.ok(L.width <= 640.1, where);
    }
});

test('a photo of any shape covers the whole frame without being stretched', () => {
  for (const face of FACES) for (const photo of [PHOTO, { width: 1080, height: 1920 }, { width: 4000, height: 900 }, { width: 50, height: 50 }]) for (const v of variants(photo, face)) {
    const { x, y, w, h } = layout(v, 'а', 'б', photo, face, measure).photo;
    assert.ok(x <= 0.01 && y <= 0.01 && x + w >= 1279.99 && y + h >= 719.99);
    assert.ok(Math.abs(w / h - photo.width / photo.height) < 1e-6);
  }
});

test('the crop keeps the face clear of the text, and the likeliest cover comes first', () => {
  assert.equal(variants(PHOTO, null).length, 4);
  for (const face of FACES.slice(1, 3)) { // faces as on real stills
    const all = variants(PHOTO, face), crops = all.filter((v) => v.crop);
    assert.deepEqual(all[0], { right: face.x < 0.5, crop: true });
    assert.ok(all.some((v) => !v.crop));
    for (const v of crops) {
      const L = layout(v, 'Тыдзень чытання', 'Здароўе, Гары Потэр і падкаст', PHOTO, face, measure), centre = L.photo.x + face.x * L.photo.w;
      const half = face.size * L.photo.h * 0.4; // the box found is wider than the face itself
      assert.ok(v.right ? centre + half <= L.x : centre - half >= L.x + L.width, JSON.stringify([face, v]));
    }
  }
});

test('text keeps clear of a thing that is not a face', () => {
  for (const box of [{ x0: 0.31, y0: 0.36, x1: 0.72, y1: 0.96 }, { x0: 0.39, y0: 0.09, x1: 0.78, y1: 0.92 }, { x0: 0.6, y0: 0.2, x1: 0.95, y1: 0.9 }, { x0: 0, y0: 0, x1: 1, y1: 1 }]) {
    const all = variants(PHOTO, box), wide = box.x1 - box.x0;
    assert.ok(all.length >= 2);
    for (const v of all) {
      const L = layout(v, 'Тыдзень чытання', 'Ем і чытаю', PHOTO, box, measure), { x, y, w, h } = L.photo;
      assert.ok(x <= 0.01 && y <= 0.01 && x + w >= 1279.99 && y + h >= 719.99);
      if (wide < 0.5) assert.ok(v.right ? L.x >= x + (box.x1 - 0.1 * wide) * w : L.x + L.width <= x + (box.x0 + 0.1 * wide) * w, JSON.stringify([box, v]));
    }
  }
});

test('the main thing is found by colour and sharpness, and nothing is found on an empty photo', () => {
  const width = 320, height = 180, data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const inside = x >= 120 && x < 200 && y >= 60 && y < 150, stripe = (x + y) % 6 < 3 ? 40 : 0;
    data.set(inside ? [150 + stripe, 80 + stripe, 50, 255] : [200, 205, 200, 255], (y * width + x) * 4);
  }
  const { x0, x1, y0, y1 } = findFocus({ data, width, height });
  assert.ok(Math.abs(x0 - 0.375) < 0.06 && Math.abs(x1 - 0.625) < 0.06 && Math.abs(y0 - 0.33) < 0.09 && Math.abs(y1 - 0.83) < 0.09, JSON.stringify({ x0, x1, y0, y1 }));
  assert.equal(findFocus(flat(120, 120, 120)), null);
});

const flat = (r, g, b) => { // 64 x 36 pixels of one colour
  const data = new Uint8ClampedArray(64 * 36 * 4);
  for (let i = 0; i < data.length; i += 4) data.set([r, g, b, 255], i);
  return { data, width: 64, height: 36 };
};

test('a dark photo gets lighter, a good one is left alone', () => {
  const dark = flat(40, 40, 40), how = analyse(dark), out = flat(40, 40, 40);
  assert.ok(how.needed);
  improve(out, dark, how);
  assert.ok(out.data[0] > 80 && out.data[0] < 130, String(out.data[0]));
  assert.equal(analyse(flat(125, 125, 125)).needed, false);
});

test('white walls stay white beside orange wood', () => {
  const photo = flat(200, 203, 198);
  for (let i = 0; i < photo.data.length / 3; i += 4) photo.data.set([170, 85, 30], i);
  assert.ok(analyse(photo).balance.every((k) => Math.abs(k - 1) < 0.03), String(analyse(photo).balance));
});

test('a colour cast shrinks but does not turn into the opposite one', () => {
  const warm = flat(150, 120, 90), out = flat(150, 120, 90);
  improve(out, warm, analyse(warm));
  const [r, , b] = out.data;
  assert.ok(r - b < 40 && r - b >= 0, `${r} ${b}`);
});

test('a dark face counts even when the rest of the photo is bright', () => {
  const photo = flat(200, 200, 200);
  for (let y = 8; y < 20; y++) for (let x = 40; x < 52; x++) photo.data.set([50, 50, 50], (y * 64 + x) * 4);
  assert.equal(analyse(photo).gamma, 1);
  assert.ok(analyse(photo, { x: 46 / 64, y: 14 / 36, size: 12 / 36 }).gamma < 0.7);
});

test('file name', () => {
  assert.equal(fileName('Што чытаць? / Частка 2', 'x'), 'Што чытаць Частка 2.jpg');
  assert.equal(fileName('', 'Тыдзень чытання'), 'Тыдзень чытання.jpg');
  assert.equal(fileName('?', ''), 'вокладка.jpg');
});
