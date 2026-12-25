# The pictures

The statues and the sky are the reader's own pictures. The originals, about 43 MB, stay in `images/` on their computer and are not in this repository. `node art/images.mjs` makes the small copies in `app/public/hall` and `app/public/sky`:

- **Statues** are cut out of their black background, gaps included. A second small picture says how the marble bulges, so that a lamp can be moved over it.
- **Planets, zodiac and Milky Way** are made smaller. The motion in them is drawn on the phone, in `app/src/scene/sky.ts`.

The number at the start of a file name is its field, so a new picture with the same number replaces the old one.

The bookcases of the tower on the home page are drawn: `node art/library.mjs` makes `books.webp`, four cases side by side, and `books-relief.webp`, which says how the spines bulge.

`images/maker.png` is the bust of the maker. It is cut out in the same way and becomes `app/public/hall/maker.webp`.
