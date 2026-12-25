# The pictures

The statues and the sky are the reader's own pictures. The originals, about 43 MB, stay in `images/` on their computer and are not in this repository. `node art/images.mjs` makes the small copies in `app/public/hall` and `app/public/sky`:

- **Statues** are cut out of their black background, gaps included. A second small picture says how the marble bulges, so that a lamp can be moved over it.
- **Planets, zodiac and Milky Way** are made smaller. The motion in them is drawn on the phone, in `app/src/scene/sky.ts`.

The number at the start of a file name is its field, so a new picture with the same number replaces the old one.

The bookcases of the tower on the home page are drawn: `node art/library.mjs` makes `books.webp`, four cases side by side, and `books-relief.webp`, which says how the spines bulge.

`images/maker.png` is the bust of the maker. It is cut out in the same way and becomes `app/public/hall/maker.webp`.

`node art/stones.mjs` makes the marbles of the hall and the tower in `app/public/hall/stone`, five tiles that repeat without a seam. They used to be computed on the phone at every start.

`node art/worlds.mjs` takes the still pictures of the home page, `home-tower.webp` and `home-sky.webp`, from the built app. Run it after a change to the first moment of the tower or the sky, then build again.

`node art/icon.mjs` draws the icon, "The Lamp in the Mind", from the statue of the first field: in two layers for the home screen, as a woodcut for phones that show icons in one colour, as a coin with a golden edge for the opening, and for the web page.
