# GPX route maps

The `gpx` shortcode embeds a GPX track as an interactive map with an elevation profile and a download button.

## Usage

Use a page bundle (`content/post/<slug>/index.md`) and put the `.gpx` file next to it:

```
{{< gpx src="route.gpx" title="Optional caption" duration="about 35 min" >}}
```

- A page can contain several shortcodes; the assets are loaded once.
- Summary line (ski-oriented): "Avg Elevation" is dropped and **Vertical drop** and **Ascent** are added, computed from the
  GPX with a 5 m hysteresis so GPS altitude noise does not inflate them.
- Optional `duration="about 35 min"`: shown as "Est. time" in place of the exact recorded "Total Time".
- Optional `photos="photos.json"`: photos shown as camera markers on the map (see [Photos on the map](#photos-on-the-map)).
- The hover position on the elevation profile is mirrored on the map.
- Default view: OpenTopoMap with the OpenSnowMap pistes overlay; OpenStreetMap is available in the layer switcher.
  (OpenSnowMap's own base map refuses third-party embedding, so only its pistes overlay is used.)
- A missing `src` or file fails the build with the page and line of the shortcode.
- Optional i18n key `gpx_download` overrides the button label (default "Download GPX").
- Nothing is loaded on pages that do not use the shortcode: the shortcode itself injects the assets
  (`layouts/partials/gpx-assets.html`), so no existing theme file is modified.

Files: `layouts/shortcodes/gpx.html`, `layouts/partials/gpx-assets.html`, `assets/js/gpx-map.js`,
`assets/css/gpx-map.css`, vendored libraries in `static/leaflet/` and `static/leaflet-elevation/`.

## Photos on the map

```
{{< gpx src="route.gpx" photos="photos.json" >}}
```

`photos.json` sits in the page bundle next to the `.gpx` and is a list of objects:

```json
[
  {
    "lat": 36.6519,
    "lon": 137.7982,
    "src": "/images/summit.jpg",
    "thumb": "/images/summit-thumb.jpg",
    "caption": "Summit ridge, 2,010 m.",
    "alt": "Sunlit ridge under a deep blue sky",
    "time": "about 11:50"
  }
]
```

| Key | Required | Meaning |
|---|---|---|
| `lat`, `lon` | yes | Decimal degrees. Use the position on the track rather than a raw EXIF fix, which can be off by tens of metres. |
| `src` | yes | Full image, a site path (`/images/x.jpg`, from `static/`). The popup thumbnail links to it (new tab, `rel=noopener`). |
| `thumb` | no | Smaller image for the popup (about 480 px wide is plenty). Defaults to `src`. |
| `caption`, `alt` | no | Text under the image / alternative text (falls back to the caption). Both are also what is shown if the image fails to load. |
| `time` | no | Display text only (for example `"11:50"`), shown under the caption. It is not parsed or checked against the track. |

Behaviour:

- Each photo is a camera marker (inline SVG, no image assets; focusable, with an accessible name; Enter opens it).
  Clicking opens a popup with the lazy-loaded thumbnail, caption and time.
- Photos within about 40 m of each other (greedy grouping, in file order) share **one** marker at their centre, with a count
  badge. Its popup is a gallery with previous/next buttons and a count ("1/4"); the left/right arrow keys also work and
  Esc closes it. The photos keep the order of the file, so list them chronologically.
- The layer control gets a "Photos" entry, on by default.
- The initial view fits the track; photos inside the track bounds extended by 10 % are included, farther ones are not (their
  marker is still there, just outside the initial view).
- Without `photos` the map is unchanged. A missing file, invalid JSON, a document that is not a list or an entry without
  `lat`, `lon` and `src` fails the build with the page and line of the shortcode. A photo that fails to load shows its
  alt text in the popup instead.

Caveats:

- `src` and `thumb` are passed through `relURL` and handed to the script as JSON in a `data-photos` attribute, so they are
  root-relative (`/images/...`, or under the `baseURL` path); Hugo's `relativeURLs` rewriting does not apply to data attributes.
  This is the same as `data-gpx`.
- Keep thumbnails small; the files are fetched only when a popup opens (`loading="lazy"`).
- The popup is a Leaflet popup inside the map, so it is clipped by the map box: on screens up to 600 px wide, maps with
  photos are taller (440 px) to leave room for it.
- Strip EXIF (and GPS data) from the published images.

## Vendored map libraries

Self-hosted copies, no CDN.

| Path | Package | Version | License |
|---|---|---|---|
| `static/leaflet/` | [leaflet](https://github.com/Leaflet/Leaflet) (`dist/leaflet.js`, `leaflet.css`, `images/`) | 1.9.4 | BSD-2-Clause |
| `static/leaflet-elevation/` | [@raruto/leaflet-elevation](https://github.com/Raruto/leaflet-elevation) | 3.0.2 | **GPL-3.0** |
| `static/leaflet-elevation/dist/togeojson.umd.js` | [@tmcw/togeojson](https://github.com/placemark/togeojson) | 7.1.3 | BSD-2-Clause |

## Notes

- **Licensing.** leaflet-elevation is GPL-3.0 whereas the theme is MIT. It is shipped unmodified as separate files
  (licence text in `static/leaflet-elevation/LICENSE`), so this fork is fine, but do not propose this branch upstream as is.
- **Layout.** leaflet-elevation lazy-loads helper files by path relative to its script
  (`../libs/*`, `../src/handlers/*`, `../images/*`), so the upstream directory layout is kept. Only the files it
  actually needs are vendored: the default handlers (distance, time, altitude, slope, speed, acceleration),
  hotline, distance-marker and edgescale. Add others from the npm tarball if you enable more `handlers`.
- **No CDN.** By default the plugin fetches togeojson from unpkg; the init script overrides `__TOGEOJSON`
  to the local copy. `leaflet-i18n` (optional peer dependency) is not vendored; the plugin falls back to plain English.
- **Only edit made to upstream files:** the trailing `//# sourceMappingURL=` comment was removed from
  `leaflet.js` and `togeojson.umd.js` (the `.map` files are not vendored).

## Upgrading

```sh
npm pack leaflet@<v> @raruto/leaflet-elevation@<v> @tmcw/togeojson@<v>   # versions must satisfy the plugin's peerDependencies
```

Copy the same files as listed above, update the table, then re-test a page with a `gpx` shortcode.
