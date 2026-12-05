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

  // Ski stats. For skiing the average elevation says little and the recorded time includes stops,
  // so the summary line is reworked: "Avg Elevation" and the exact "Total Time" are removed, and
  // "Vertical drop" and "Ascent" are added, computed from the GPX with a 5 m hysteresis so GPS
  // altitude noise does not inflate either figure. A hand-written estimate can be shown instead of
  // the exact time: `{{< gpx duration="about 35 min" >}}` (data-duration on the canvas).
  const NOISE = 5; // metres

  const dropAndAscent = (xmlText) => {
    const xml = new DOMParser().parseFromString(xmlText, 'application/xml');
    const z = Array.from(xml.getElementsByTagName('ele'), (e) => parseFloat(e.textContent)).filter(Number.isFinite);
    let ref = z[0];
    let drop = 0;
    let ascent = 0;
    z.slice(1).forEach((v) => {
      if (v - ref >= NOISE) {
        ascent += v - ref;
        ref = v;
      } else if (ref - v >= NOISE) {
        drop += ref - v;
        ref = v;
      }
    });
    return { drop: Math.round(drop), ascent: Math.round(ascent) };
  };

  const stat = (cls, label, value) => {
    const item = document.createElement('span');
    item.className = cls;
    const l = document.createElement('span');
    l.className = 'summarylabel';
    l.textContent = `${label}: `;
    const v = document.createElement('span');
    v.className = 'summaryvalue';
    v.textContent = value;
    item.append(l, v);
    return item;
  };

  const tuneSummary = (canvas) => {
    const container = document.getElementById(canvas.dataset.elevation);
    let figures = null;
    // The plugin can rebuild its summary (on load, on resize...), so keep re-applying the changes.
    const apply = () => {
      const summary = container.querySelector('.elevation-summary');
      if (!figures || !summary || summary.querySelector('.vertdrop')) return;
      summary.querySelector('.avgele')?.remove();
      const added = [];
      if (canvas.dataset.duration) {
        summary.querySelector('.tottime')?.remove();
        added.push(stat('estime', 'Est. time', canvas.dataset.duration));
      }
      added.push(
        stat('vertdrop', 'Vertical drop', `${figures.drop}\u00a0m`),
        stat('vertascent', 'Ascent', `${figures.ascent}\u00a0m`),
      );
      const anchor = summary.querySelector('.totlen');
      if (anchor) anchor.after(...added);
      else summary.prepend(...added);
    };
    new MutationObserver(apply).observe(container, { childList: true, subtree: true });
    fetch(canvas.dataset.gpx)
      .then((r) => r.text())
      .then(dropAndAscent)
      .then((f) => {
        figures = f;
        apply();
      });
  };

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
    tuneSummary(canvas);
  });
})();
