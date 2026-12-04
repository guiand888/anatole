// Initialises every `.gpx-map__canvas` created by the `gpx` shortcode.
// Loaded deferred, after leaflet.js and leaflet-elevation.min.js.
(() => {
  'use strict';

  // Absolute URL of leaflet-elevation/dist/, passed by layouts/partials/gpx-assets.html.
  const base = new URL(document.currentScript.dataset.elevationBase, document.baseURI).href;

  // The plugin lazy-loads togeojson from unpkg by default: point it at the vendored copy.
  // (Helper modules resolve relative to `srcFolder`, set below, so they stay self-hosted too.)
  L.Control.Elevation.prototype.__TOGEOJSON = new URL('togeojson.umd.js', base).href;

  const osm = '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

  // Layers cannot be shared between maps, so build a fresh set per map.
  const baseLayers = () => ({
    OpenTopoMap: L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
      maxZoom: 17,
      subdomains: 'abc',
      attribution:
        osm +
        ', <a href="https://viewfinderpanoramas.org">SRTM</a> | © <a href="https://opentopomap.org">OpenTopoMap</a> (<a href="https://creativecommons.org/licenses/by-sa/3.0/">CC-BY-SA</a>)',
    }),
    OpenStreetMap: L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: osm,
    }),
  });
  const pistes = () =>
    L.tileLayer('https://tiles.opensnowmap.org/pistes/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: 'Pistes © <a href="https://www.opensnowmap.org">OpenSnowMap.org</a> (CC-BY-SA)',
    });

  document.querySelectorAll('.gpx-map__canvas').forEach((canvas) => {
    const bases = baseLayers();
    const pistesLayer = pistes();
    const map = L.map(canvas, {
      center: [0, 0], // placeholder view: no tile layer is added until the track has loaded
      zoom: 2,
      preferCanvas: true, // tracks and distance markers are drawn on a canvas
      scrollWheelZoom: false, // enabled on click, so the page can still scroll past the map
    });
    L.control.scale({ imperial: false }).addTo(map);

    map.on('click', () => map.scrollWheelZoom.enable());
    canvas.addEventListener('mouseleave', () => map.scrollWheelZoom.disable());

    const elevation = L.control
      .elevation({
        srcFolder: base,
        theme: 'lightblue-theme',
        detached: true,
        elevationDiv: `#${canvas.dataset.elevation}`,
        summary: 'inline',
        height: 200,
        followMarker: false, // hovering the profile moves the marker, not the map
        closeBtn: false,
        downloadLink: false, // the shortcode renders its own download button
        ruler: false,
        edgeScale: false,
        distanceMarkers: { lazy: true, distance: true, direction: false },
      })
      .addTo(map);

    // Fit to the track first, then add the tiles: avoids fetching world-view tiles that are
    // thrown away as soon as the map zooms to the route.
    elevation.once('eledata_loaded', (e) => {
      map.fitBounds(e.layer.getBounds(), { animate: false });
      bases.OpenTopoMap.addTo(map);
      pistesLayer.addTo(map);
      L.control.layers(bases, { 'Ski pistes (OpenSnowMap)': pistesLayer }).addTo(map);
    });

    elevation.load(canvas.dataset.gpx);
  });
})();
