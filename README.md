# Вокладкі Bellit

Старонка, якая робіць вокладкі для YouTube: дадайце фота (перацягніце, устаўце праз Ctrl/Cmd + V або выберыце), упішыце назву, спампуйце адну з гатовых вокладак. Старонка сама паляпшае святло і баланс белага і кадруе фота па твары. Памер 3840 × 2160. Фота застаецца ў браўзэры і нікуды не адпраўляецца.

## Development

Plain HTML, CSS and JavaScript, no build step and no dependencies.

- `npm start` serves the page at http://localhost:8000; `npm test` runs the tests.
- `cover.js`: which covers to show, line breaks, letter size and positions. `light.js`: light and white balance on raw pixels. `focus.js`: finds the main thing in a photo without a face. None of them touches the page.
- `photo.js`: opens a file, finds the face (`face.js`) or the main thing, makes the better-lit copy. `draw.js`: draws a cover on a canvas. `app.js`: the page.

## Licence

MIT, see `LICENSE`. Parts by others keep their own licences.

Face detection: [pico](https://github.com/nenadmarkus/picojs) by Nenad Markuš, MIT, see `pico/LICENSE`.

Font: [Sofia Sans Extra Condensed](https://github.com/lettersoup/Sofia-Sans), SIL Open Font License, see `fonts/OFL.txt`. The two icons are from Google's [Material Symbols](https://github.com/google/material-design-icons), Apache License 2.0.
