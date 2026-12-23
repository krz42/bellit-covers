import { variants, fileName } from './cover.js';
import { drawCover } from './draw.js';
import { readPhoto } from './photo.js';

const $ = (id) => document.getElementById(id);
const tag = $('tag'), title = $('title');
let covers = []; // { canvas, photo, subject, variant }
let latest = 0;

function card(into, photo, subject, variant) {
  const part = $('card').content.cloneNode(true), button = part.querySelector('button');
  const cover = { canvas: part.querySelector('canvas'), photo, subject, variant };
  button.onclick = () => save(cover, button.querySelector('.word'));
  into.append(part);
  return cover;
}

const paint = (cover, canvas, scale) => drawCover(canvas, cover.photo, cover.subject, cover.variant, tag.value, title.value, scale);
const draw = () => covers.forEach((cover) => paint(cover, cover.canvas, 1));

function show(work) { $('work').hidden = !work; $('start').hidden = work; }

async function open(file) {
  if (!file) return;
  const mine = ++latest;
  $('error').textContent = '';
  document.body.classList.add('busy');
  let found;
  try { found = await readPhoto(file); } catch (error) { console.error(error); }
  if (mine !== latest) return; // another photo came meanwhile
  document.body.classList.remove('busy');
  if (!found) {
    $('error').textContent = 'Гэты файл не адкрыўся. Паспрабуйце JPG або PNG.';
    show(false);
    return;
  }
  const { subject, plain, better } = found, fill = (into, photo) => {
    into.replaceChildren();
    return photo ? variants(photo, subject).map((v) => card(into, photo, subject, v)) : [];
  };
  covers = [...fill($('better'), better), ...fill($('plain'), plain)];
  $('better').hidden = $('as-is').hidden = !better;
  show(true); scrollTo(0, 0); draw();
  if (matchMedia('(pointer: fine)').matches) title.focus(); // on a phone the keyboard would hide the covers
}

async function save(cover, label) {
  let result = 'Гатова';
  try {
    const canvas = document.createElement('canvas');
    paint(cover, canvas, 3); // 3840 x 2160, what YouTube recommends
    const blob = await new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.92));
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = fileName(title.value, tag.value);
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  } catch (error) { console.error(error); result = 'Не спампавалася'; }
  label.textContent = result;
  setTimeout(() => { label.textContent = 'Спампаваць'; }, 2500);
}

$('file').onchange = (e) => { open(e.target.files[0]); e.target.value = ''; };
$('again').onclick = () => $('file').click();
tag.oninput = title.oninput = draw;

const over = (on) => document.body.classList.toggle('over', on);
addEventListener('dragover', (e) => { e.preventDefault(); over(true); });
addEventListener('dragleave', (e) => { if (!e.relatedTarget) over(false); });
addEventListener('drop', (e) => { e.preventDefault(); over(false); open(e.dataTransfer.files[0]); });
addEventListener('paste', (e) => { // a pasted picture works everywhere; pasted text goes into the field as usual
  const file = [...e.clipboardData.files].find((f) => f.type.startsWith('image/'));
  if (file) { e.preventDefault(); open(file); }
});

document.fonts.load('900 20px "Sofia Sans Extra Condensed"', 'ЖўіA1').then(draw);
