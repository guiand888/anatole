+++
author = "Hugo Authors"
title = "GPX Route Maps"
date = "2026-01-01"
description = "Embed a GPX track as an interactive map with an elevation profile and a download button."
tags = ["gpx", "maps"]
+++

The `gpx` shortcode renders an interactive [Leaflet](https://leafletjs.com) map with the track, an elevation profile
([leaflet-elevation](https://github.com/Raruto/leaflet-elevation)) whose hover position is mirrored on the map, and a
download link for the original file. Leaflet and its plugin are only loaded on pages that use the shortcode.

Put the `.gpx` file next to `index.md` (a page bundle) and reference it by file name:

```
{{</* gpx src="sample-descent.gpx" title="Sample descent" */>}}
```

{{< gpx src="sample-descent.gpx" title="Sample descent (synthetic track)" >}}

See `docs/gpx-map.md` in the theme for the vendored libraries and tile providers.
