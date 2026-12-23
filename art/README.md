# How the pictures were made

Nothing here runs on the phone. These scripts made the files in `app/public/figures` and `app/public/sky`, and can make them again.

```
python art/carve.py apollo 0.0085 raw/apollo.raw   # one figure, needs numpy and scipy
node art/pack.mjs raw                              # all raw figures, made small for the app
node art/sky.mjs folder-with-the-star-data         # stars, constellations and coastlines
node art/planets.mjs                               # the planets and the Milky Way
```

`shapes.py` holds the tools: shapes described by distance, smooth joins and cuts, curls, feathers and folds of cloth. `head.py` is one classical head and what can be changed about it. `figures.py` puts them together.
