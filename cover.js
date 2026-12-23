// Where everything stands on a 1280 x 720 cover. No page access here: `measure(text)` comes from the caller and returns
// the width `w`, the height above the baseline `a` and the depth below it `d` of the text at letter size 1, already in capitals.

export const WIDTH = 1280, HEIGHT = 720, TAG_HEIGHT = 70, TIGHT = 1.22; // TIGHT: the least distance between lines, in capital heights
const CLEAR = 0.1; // the least space between a letter and what hangs above it, in capital heights
const MARGIN = 48, GAP = 22, TAG_PAD = 18, TAG_SIZE = 46;
const MAX_CAPITAL = 190;
const MIN_CAPITAL = 70; // smaller capitals are hard to read in the video list, so a long title may take more lines
const ABOVE_TIME = 550; // YouTube puts the video's length into the lower right corner

// One template, four ways to place it, the likeliest first: cropped towards the subject, then the whole photo, each with
// the text on either side. `subject` is in shares of the photo: a face { x, y, size }, a box { x0, y0, x1, y1 } around
// something else, or null: then the crop is a plain enlargement.
// A cover whose text would lie on the subject is left out; the first of each kind always stays.
export function variants(photo, subject) {
  const middle = !subject ? 1 : isFace(subject) ? subject.x : (subject.x0 + subject.x1) / 2, right = middle < 0.5;
  return [true, false].flatMap((crop) => {
    const other = { right: !right, crop };
    return [{ right, crop }, ...(subject && covered(other, photo, subject) ? [] : [other])];
  });
}

const isFace = (subject) => !!subject && 'size' in subject;
const widest = (crop) => crop ? 640 : 580; // the text is never wider than this
const NARROWEST = 300; // nor is it squeezed into less

function covered(variant, photo, subject) {
  const at = place(variant, photo, subject);
  if (!isFace(subject)) return beside(variant, at, subject) < NARROWEST;
  const centre = at.x + subject.x * at.w, half = subject.size * at.h * 0.4; // the square found is wider than the face
  const over = variant.right ? centre + half - (WIDTH - MARGIN - widest(variant.crop)) : MARGIN + widest(variant.crop) - (centre - half);
  return over > half * 0.3;
}

// The width left for the text beside a box; it may lean a little on the box, whose rim is mostly background.
function beside({ right }, at, box) {
  const free = right ? WIDTH - (at.x + box.x1 * at.w) : at.x + box.x0 * at.w;
  return free - MARGIN - 30 + 0.08 * (box.x1 - box.x0) * at.w;
}

const ENLARGE = 1.3;
const FACE = { height: 290, x: 330, y: 300, least: 1.15, most: 2 }; // size and place of the face in a crop, x from its own side
const BOX = { room: 560, least: 1.1, most: 1.6, cut: 0.1 }; // room for the text; how much of the box may leave the frame

// Where the photo stands. It always covers the whole frame.
function place({ right, crop }, photo, subject) {
  const scale = Math.max(WIDTH / photo.width, HEIGHT / photo.height), W = photo.width * scale, H = photo.height * scale;
  if (!crop) return { x: (WIDTH - W) / 2, y: (HEIGHT - H) * 0.35, w: W, h: H }; // a tall photo shows its upper part
  if (!subject) return { x: right ? WIDTH - W * ENLARGE : 0, y: (HEIGHT - H * ENLARGE) * 0.35, w: W * ENLARGE, h: H * ENLARGE }; // away from the text
  if (!isFace(subject)) return placeBox(right, W, H, subject);
  const face = subject, want = right ? FACE.x : WIDTH - FACE.x;
  let zoom = Math.min(FACE.most, Math.max(FACE.least, FACE.height / (face.size * H)));
  for (; ; zoom += 0.02) { // more, while the photo's edge does not let the face get away from the text
    const w = W * zoom, h = H * zoom, x = Math.min(0, Math.max(WIDTH - w, want - face.x * w)), at = x + face.x * w;
    if (zoom >= FACE.most || (right ? at <= want + 1 : at >= want - 1)) return { x, y: Math.min(0, Math.max(HEIGHT - h, FACE.y - face.y * h)), w, h };
  }
}

// The smallest enlargement that leaves enough room for the text, with the box pushed to the other side.
function placeBox(right, W, H, box) {
  const wide = box.x1 - box.x0, near = right ? 1 - box.x1 : box.x0, far = near + wide * (1 - BOX.cut); // from the text's side
  let best = null;
  for (let zoom = BOX.least; zoom <= BOX.most + 1e-9; zoom += 0.02) {
    const w = W * zoom, h = H * zoom, shift = Math.min(0, Math.max(WIDTH - w, WIDTH - far * w));
    const at = { x: right ? WIDTH - w - shift : shift, y: Math.min(0, Math.max(HEIGHT - h, HEIGHT / 2 - (box.y0 + box.y1) / 2 * h)), w, h };
    const room = shift + near * w;
    if (!best || room > best.room + 1) best = { room, at };
    if (room - MARGIN - 30 >= BOX.room) break;
  }
  return best.at;
}

const SHORT = /^(і|й|а|у|ў|з|са|на|да|па|за|ад|аб|не|ні|я|як|для|без|над|пад|пра|праз|пры|або|што)$/i;

// Pieces that are never broken: a short word stays with the next one, a dash with the previous one.
export function chunks(title) {
  const out = [];
  let held = '';
  for (const word of title.trim().split(/\s+/).filter(Boolean)) {
    if (/^[—–-]$/.test(word) && out.length && !held) { out[out.length - 1] += ' ' + word; continue; }
    held += (held ? ' ' : '') + word;
    if (!SHORT.test(word)) { out.push(held); held = ''; }
  }
  if (held) out.push(held);
  return out;
}

function splits(parts, rows) {
  const all = [];
  (function go(from, lines) {
    if (from === parts.length) { all.push(lines); return; }
    if (lines.length === rows) return;
    for (let to = from + 1; to <= parts.length; to++) go(to, [...lines, parts.slice(from, to).join(' ')]);
  })(0, []);
  return all;
}

// The distance two lines need, in capital heights: letters that stand one above the other never touch («,» above, «Ў» below).
function distance(upper, lower, size, capital) {
  const enough = (depth, height) => (depth + height) / capital + CLEAR;
  if (enough(size(upper).d, size(lower).a) <= TIGHT) return TIGHT;
  const letters = (s) => { let x = 0; return [...s].map((letter) => { const at = { ...size(letter), x }; x += at.w; return at; }); };
  const below = letters(lower), side = CLEAR * capital;
  return Math.max(TIGHT, ...letters(upper).flatMap((u) => below.filter((b) => u.x < b.x + b.w + side && b.x < u.x + u.w + side).map((b) => enough(u.d, b.a))));
}

// The largest letters win; among nearly equal ones, the evenest lines.
export function fit(title, width, height, measure, rows = 3) {
  const known = new Map();
  const size = (s) => known.get(s) ?? known.set(s, measure(s)).get(s);
  const capital = size('Н').a, apart = new Map(); // the same two lines come up in many splits
  const between = (upper, lower) => {
    const key = upper + '\n' + lower;
    return apart.get(key) ?? apart.set(key, distance(upper, lower, size, capital)).get(key);
  };
  const options = splits(chunks(title), rows).map((lines) => {
    const widths = lines.map((s) => size(s).w), widest = Math.max(...widths);
    const accent = Math.max(0, size(lines[0]).a - capital); // «Ў» on the first line needs room above
    const line = Math.max(TIGHT, ...lines.slice(1).map((s, i) => between(lines[i], s))); // one for the whole title
    const tall = capital + accent + (lines.length - 1) * capital * line;
    return { lines, line, capital, accent, width: widest, size: Math.min(MAX_CAPITAL / capital, width / widest, height / tall), rag: 1 - Math.min(...widths) / widest };
  });
  const best = Math.max(...options.map((o) => o.size));
  if (best * capital < MIN_CAPITAL && rows === 3) return fit(title, width, height, measure, 5);
  return options.filter((o) => o.size >= best * 0.93).sort((a, b) => a.rag - b.rag)[0];
}

export function layout(variant, tag, title, photo, subject, measure) {
  const { right, crop } = variant, at = place(variant, photo, subject);
  const most = !subject || isFace(subject) ? widest(crop) : Math.min(widest(crop), Math.max(NARROWEST, beside(variant, at, subject)));
  const bottom = right ? ABOVE_TIME : HEIGHT - MARGIN;

  const text = title.trim() ? fit(title, most, bottom - MARGIN - TAG_HEIGHT - GAP, measure) : null;
  const textHeight = text ? text.size * (text.capital + text.accent + (text.lines.length - 1) * text.capital * text.line) + GAP : 0;
  const tagText = tag.trim(), tagWidth1 = tagText ? measure(tagText).w : 0;
  const tagSize = tagText ? Math.min(TAG_SIZE, (most - 2 * TAG_PAD) / tagWidth1) : 0;
  const tagWidth = tagText ? tagWidth1 * tagSize + 2 * TAG_PAD : 0;
  const width = Math.max(text ? text.width * text.size : 0, tagWidth);
  return {
    right, width, bottom, text,
    photo: at,
    x: right ? WIDTH - MARGIN - width : MARGIN,
    edge: width + MARGIN, // how far the text reaches from its side of the cover
    tag: tagText ? { text: tagText, size: tagSize, width: tagWidth, pad: TAG_PAD } : null,
    top: bottom - textHeight - (tagText ? TAG_HEIGHT : 0),
  };
}

export const fileName = (title, tag) =>
  ((title.trim() || tag.trim()).replace(/[\\/:*?"<>|\s]+/g, ' ').trim() || 'вокладка') + '.jpg';
