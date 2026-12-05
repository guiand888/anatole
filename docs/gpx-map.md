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
- The hover position on the elevation profile is mirrored on the map.
- Default view: OpenTopoMap with the OpenSnowMap pistes overlay; OpenStreetMap is available in the layer switcher.
  (OpenSnowMap's own base map refuses third-party embedding, so only its pistes overlay is used.)
- A missing `src` or file fails the build with the page and line of the shortcode.
- Optional i18n key `gpx_download` overrides the button label (default "Download GPX").
- Nothing is loaded on pages that do not use the shortcode: the shortcode itself injects the assets
  (`layouts/partials/gpx-assets.html`), so no existing theme file is modified.

Files: `layouts/shortcodes/gpx.html`, `layouts/partials/gpx-assets.html`, `assets/js/gpx-map.js`,
`assets/css/gpx-map.css`, vendored libraries in `static/leaflet/` and `static/leaflet-elevation/`.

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
