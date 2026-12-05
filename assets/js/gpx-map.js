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

  // Photos on the map (optional `photos="photos.json"`, passed as JSON in data-photos on the canvas).
  // Photos closer than GROUP_RADIUS metres share one marker, whose popup is a small gallery.
  const GROUP_RADIUS = 40; // metres
  const CAMERA =
    '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path fill="currentColor" d="M9 3 7.2 5H4a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3.2L15 3H9zm3 5.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9zm0 2a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z"/></svg>';

  const readPhotos = (canvas) => {
    try {
      return JSON.parse(canvas.dataset.photos || '[]').filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon) && p.src);
    } catch {
      return []; // malformed data: show the map without photos
    }
  };

  // Greedy grouping: a photo joins the first group whose centre is within GROUP_RADIUS of it.
  const groupPhotos = (photos) => {
    const groups = [];
    photos.forEach((photo) => {
      const at = L.latLng(photo.lat, photo.lon);
      const group = groups.find((g) => g.latlng.distanceTo(at) <= GROUP_RADIUS);
      if (!group) {
        groups.push({ latlng: at, photos: [photo] });
        return;
      }
      group.photos.push(photo);
      const n = group.photos.length; // the marker sits at the centre of its photos
      group.latlng = L.latLng(
        group.photos.reduce((sum, p) => sum + p.lat, 0) / n,
        group.photos.reduce((sum, p) => sum + p.lon, 0) / n,
      );
    });
    return groups;
  };

  const el = (tag, cls, props) => Object.assign(document.createElement(tag), { className: cls }, props);

  // Popup content: one photo, or a gallery (prev/next buttons and a count) when there are several.
  const gallery = (photos, popup) => {
    let i = 0;
    let count = null; // "1/4" label, only for galleries
    const root = el('div', 'gpx-photo-gallery');
    const link = el('a', 'gpx-photo-gallery__link', { target: '_blank', rel: 'noopener' });
    const img = el('img', 'gpx-photo-gallery__img', { loading: 'lazy', decoding: 'async' });
    const missing = el('span', 'gpx-photo-gallery__missing', { hidden: true });
    const caption = el('p', 'gpx-photo-gallery__caption');
    link.append(img, missing);
    root.append(link, caption);
    img.addEventListener('error', () => {
      img.hidden = true; // a missing image falls back to its description
      missing.hidden = false;
    });

    const show = (n) => {
      i = (n + photos.length) % photos.length;
      const p = photos[i];
      img.hidden = false;
      missing.hidden = true;
      img.alt = p.alt || p.caption || '';
      img.src = p.thumb || p.src;
      missing.textContent = p.alt || p.caption || 'Photo not available';
      link.href = p.src;
      caption.replaceChildren(p.caption || '');
      if (p.time) caption.append(el('span', 'gpx-photo-gallery__time', { textContent: p.time }));
      if (count) count.textContent = `${i + 1}/${photos.length}`;
    };

    if (photos.length > 1) {
      const button = (label, glyph, step) => {
        const b = el('button', 'gpx-photo-gallery__btn', { type: 'button', textContent: glyph, title: label });
        b.setAttribute('aria-label', label);
        b.addEventListener('click', () => show(i + step));
        return b;
      };
      count = el('span', 'gpx-photo-gallery__count', { role: 'status' });
      const nav = el('div', 'gpx-photo-gallery__nav');
      nav.append(button('Previous photo', '‹', -1), count, button('Next photo', '›', 1));
      root.append(nav);
    }
    root.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        popup.close(); // the map's own Esc handler only runs while the map itself has focus
      } else if (photos.length > 1 && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        e.stopPropagation(); // do not pan the map
        show(i + (e.key === 'ArrowLeft' ? -1 : 1));
      }
    });
    show(0);
    return root;
  };

  const photoMarker = (group) => {
    const n = group.photos.length;
    const first = group.photos[0];
    const label = n > 1 ? `${n} photos` : `Photo: ${first.caption || first.alt || ''}`;
    const marker = L.marker(group.latlng, {
      title: label,
      icon: L.divIcon({
        className: 'gpx-photo-marker',
        html: `<span class="gpx-photo-marker__chip">${CAMERA}</span>${n > 1 ? `<span class="gpx-photo-marker__count">${n}</span>` : ''}`,
        iconSize: [34, 34],
        popupAnchor: [0, -14],
      }),
    });
    const popup = L.popup({
      maxWidth: 300,
      className: 'gpx-photo-popup',
      autoPanPaddingTopLeft: [16, 64], // keep clear of the zoom and layer controls
      autoPanPaddingBottomRight: [16, 32],
    });
    popup.setContent(gallery(group.photos, popup));
    marker.bindPopup(popup);
    marker.on('add', () => marker.getElement().setAttribute('aria-label', label)); // the icon is rebuilt each time the layer is re-added
    // Keyboard users: move focus into the popup, and back to the marker when it closes.
    marker.on('popupopen', () => popup.getElement().querySelector('button, a')?.focus({ preventScroll: true }));
    marker.on('popupclose', () => popup.getElement()?.contains(document.activeElement) && marker.getElement()?.focus({ preventScroll: true }));
    return marker;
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

    const groups = groupPhotos(readPhotos(canvas));
    const photosLayer = L.layerGroup(groups.map(photoMarker));

    // Fit to the track first, then add the tiles: avoids fetching world-view tiles that are
    // thrown away as soon as the map zooms to the route.
    elevation.once('eledata_loaded', (e) => {
      const bounds = e.layer.getBounds();
      const near = bounds.pad(0.1); // photos far from the track stay out of the initial view
      groups.forEach((g) => near.contains(g.latlng) && bounds.extend(g.latlng));
      map.fitBounds(bounds, { animate: false });
      bases.OpenTopoMap.addTo(map);
      pistesLayer.addTo(map);
      const overlays = { 'Ski pistes (OpenSnowMap)': pistesLayer };
      if (groups.length) {
        photosLayer.addTo(map);
        overlays.Photos = photosLayer;
      }
      L.control.layers(bases, overlays).addTo(map);
    });

    elevation.load(canvas.dataset.gpx);
    tuneSummary(canvas);
  });
})();
