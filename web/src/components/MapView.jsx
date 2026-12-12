import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
// MapLibre finds its web worker as a file next to its own module, which works with the dev server
// but not in a production build (the bundler doesn't emit it). Import it as an asset instead.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import {
  BASEMAP_STYLE,
  CATEGORIES,
  CLASS_COLORS,
  COUNTY_BOUNDS,
  FALLBACK_STYLE,
  GROUPS,
  NO_DATA_COLOR,
  PLACES_CLICK_RADIUS,
  TYPE_LABELS,
} from '../config'
import { featureBounds, unitName } from '../lib/measures'

maplibregl.setWorkerUrl(workerUrl)

const GEOS = ['ctas', 'tracts']
const groupColor = ['match', ['get', 'group'], ...GROUPS.flatMap((g) => [g.key, g.color]), '#666']
const categoryLabel = Object.fromEntries(CATEGORIES.map((c) => [c.key, c.label]))

const fillColor = [
  'match', ['get', '_cls'],
  0, CLASS_COLORS[0], 1, CLASS_COLORS[1], 2, CLASS_COLORS[2], 3, CLASS_COLORS[3],
  NO_DATA_COLOR,
]

// Place dot styling. With every place showing, dots are tiny when zoomed out so the map stays
// readable; the fewer places showing (say, only bookstores), the larger and bolder they get, so a
// short list is easy to spot at any zoom. Street-level size stays the same.
const RADIUS_STOPS = [[8, 1.3], [10, 2], [12, 3.2], [14, 4.8], [16, 7]]
const MAX_RADIUS = 7
const dotBoost = (n) => Math.min(3, Math.max(1, Math.sqrt(3000 / Math.max(n, 1))))
// The radius MapLibre draws at this zoom for this boost (same linear interpolation as the paint).
function dotRadius(zoom, boost) {
  const r = (i) => Math.min(MAX_RADIUS, RADIUS_STOPS[i][1] * boost)
  if (zoom <= RADIUS_STOPS[0][0]) return r(0)
  for (let i = 1; i < RADIUS_STOPS.length; i++) {
    const [z1] = RADIUS_STOPS[i]
    const [z0] = RADIUS_STOPS[i - 1]
    if (zoom <= z1) return r(i - 1) + ((zoom - z0) / (z1 - z0)) * (r(i) - r(i - 1))
  }
  return r(RADIUS_STOPS.length - 1)
}
function placePaint(n) {
  const b = dotBoost(n)
  const lowOpacity = Math.min(1, 0.65 * b)
  return {
    'circle-radius': ['interpolate', ['linear'], ['zoom'],
      ...RADIUS_STOPS.flatMap(([z, r]) => [z, Math.min(MAX_RADIUS, r * b)])],
    // Outlines only appear once dots are big enough to carry one.
    'circle-stroke-width': b >= 2
      ? ['interpolate', ['linear'], ['zoom'], 8, 1, 15, 1.5]
      : ['interpolate', ['linear'], ['zoom'], 11, 0, 13, 1, 15, 1.5],
    'circle-opacity': [
      'interpolate', ['linear'], ['zoom'],
      9, ['case', ['get', 'named'], lowOpacity, lowOpacity * 0.55],
      13, ['case', ['get', 'named'], 1, 0.55],
    ],
  }
}

// Keep fitted areas clear of the controls panel (left) and, when zooming to one, the profile (right).
const viewPadding = (withProfile = false) => {
  if (window.matchMedia('(max-width: 700px)').matches) return 24
  return { top: 32, bottom: 32, left: 320, right: withProfile ? 400 : 32 }
}

// The first label layer in the basemap, so the choropleth draws under place names.
const firstSymbolLayer = (map) => map.getStyle().layers.find((l) => l.type === 'symbol')?.id

function placePopup(p) {
  const root = document.createElement('div')
  root.className = 'popup'
  const title = document.createElement('strong')
  title.textContent = p.name || `Unnamed ${(TYPE_LABELS[p.type] || p.type).toLowerCase()}`
  root.append(title)
  const dl = document.createElement('dl')
  const rows = [
    ['Type', TYPE_LABELS[p.type] || p.type],
    ['Category', categoryLabel[p.category] || p.category],
  ]
  if (p.address) rows.push(['Address', p.address])
  if (!p.named) rows.push(['Note', 'No name in OpenStreetMap, so not counted in the scores'])
  for (const [k, v] of rows) {
    const dt = document.createElement('dt')
    dt.textContent = k
    const dd = document.createElement('dd')
    dd.textContent = v
    dl.append(dt, dd)
  }
  root.append(dl)
  const kind = { n: 'node', w: 'way', r: 'relation' }[p.id[0]]
  const a = document.createElement('a')
  a.href = `https://www.openstreetmap.org/${kind}/${p.id.slice(1)}`
  a.target = '_blank'
  a.rel = 'noreferrer'
  a.textContent = 'View or edit in OpenStreetMap'
  root.append(a)
  return root
}

// Full-screen MapLibre map: CTA or tract choropleth, county outline, and third place points.
const MapView = forwardRef(function MapView(
  { data, geography, classOf, valueText, selected, places, onSelect, onError },
  ref,
) {
  const containerRef = useRef(null)
  const mapRef = useRef(null)
  const readyRef = useRef(false)
  const addLayersRef = useRef(null)
  // True between a style's load event and the next setStyle. map.isStyleLoaded() can't be used:
  // it stays false while tiles load, so data arriving then would never be added.
  const styleReadyRef = useRef(false)
  const applied = useRef({})
  const latest = useRef({})
  latest.current = { data, geography, classOf, selected, places, onSelect, valueText }

  useImperativeHandle(ref, () => ({
    resetView() {
      mapRef.current?.fitBounds(COUNTY_BOUNDS, { padding: viewPadding() })
    },
    zoomTo(feature) {
      mapRef.current?.fitBounds(featureBounds(feature), { padding: viewPadding(true), maxZoom: 14 })
    },
  }))

  // Create the map once.
  useEffect(() => {
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: FALLBACK_STYLE,
      bounds: COUNTY_BOUNDS,
      fitBoundsOptions: { padding: viewPadding() },
      attributionControl: { compact: true },
      minZoom: 8,
    })
    map.addControl(new maplibregl.NavigationControl(), 'top-right')
    map.addControl(new maplibregl.ScaleControl({ unit: 'imperial' }), 'bottom-right')
    mapRef.current = map
    // For browser tests: ?debug exposes the map object.
    if (import.meta.env.DEV || new URLSearchParams(window.location.search).has('debug')) window.__map = map

    const tooltip = new maplibregl.Popup({ closeButton: false, closeOnClick: false, className: 'tooltip', offset: 12 })
    const popup = new maplibregl.Popup({ closeButton: true, maxWidth: '300px' })
    const hovered = { ctas: null, tracts: null }

    fetch(BASEMAP_STYLE)
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
      .then((style) => {
        if (!style || mapRef.current !== map) return
        styleReadyRef.current = false
        map.setStyle(style, { diff: false })
      })

    // True when the pointer is on a place dot that should take the hover or click.
    // Dots take hovers and clicks once they are drawn big enough to aim at, whatever the zoom.
    const dotsClickable = () =>
      dotRadius(map.getZoom(), dotBoost(latest.current.places.features.length)) >= PLACES_CLICK_RADIUS
    const onPlace = (point) =>
      dotsClickable() && map.queryRenderedFeatures(point, { layers: ['places-points'] }).length > 0

    let handlersAdded = false
    const addLayers = () => {
      styleReadyRef.current = true
      const { data: d } = latest.current
      if (!d || map.getSource('ctas')) return
      const before = firstSymbolLayer(map)
      for (const geo of GEOS) {
        map.addSource(geo, { type: 'geojson', data: d[geo], promoteId: 'id' })
        map.addLayer({
          id: `${geo}-fill`, type: 'fill', source: geo,
          paint: {
            'fill-color': fillColor,
            'fill-opacity': ['interpolate', ['linear'], ['zoom'], 9, 0.82, 11, 0.72, 13, 0.5, 15, 0.28],
          },
        }, before)
        map.addLayer({
          id: `${geo}-line`, type: 'line', source: geo,
          paint: {
            'line-color': '#ffffff',
            'line-width': ['interpolate', ['linear'], ['zoom'], 9, geo === 'ctas' ? 0.8 : 0.3, 14, 1.6],
          },
        }, before)
        map.addLayer({
          id: `${geo}-hover`, type: 'line', source: geo,
          paint: {
            'line-color': '#0b0b0b',
            'line-width': ['case', ['boolean', ['feature-state', 'hover'], false], 1.6, 0],
          },
        })
        map.addLayer({
          id: `${geo}-selected`, type: 'line', source: geo,
          filter: ['==', ['get', 'id'], ''],
          paint: { 'line-color': '#0b0b0b', 'line-width': 3 },
        })
      }
      map.addSource('county', { type: 'geojson', data: d.county })
      map.addLayer({
        id: 'county-line', type: 'line', source: 'county',
        paint: { 'line-color': '#3b3f46', 'line-width': 1.5, 'line-dasharray': [3, 2] },
      })
      applied.current = {}
      map.addSource('places', {
        type: 'geojson',
        data: latest.current.places,
      })
      // Every place is drawn at every zoom (no clustering); placePaint sizes the dots.
      map.addLayer({
        id: 'places-points', type: 'circle', source: 'places',
        paint: {
          'circle-color': groupColor,
          'circle-stroke-color': '#ffffff',
          'circle-stroke-opacity': ['case', ['get', 'named'], 1, 0.55],
          ...placePaint(latest.current.places.features.length),
        },
      })
      readyRef.current = true
      applyState()

      if (handlersAdded) return
      handlersAdded = true
      for (const geo of GEOS) {
        map.on('mousemove', `${geo}-fill`, (e) => {
          if (onPlace(e.point)) return
          const f = e.features[0]
          map.getCanvas().style.cursor = 'pointer'
          if (hovered[geo] !== f.id) {
            if (hovered[geo] != null) map.setFeatureState({ source: geo, id: hovered[geo] }, { hover: false })
            hovered[geo] = f.id
            map.setFeatureState({ source: geo, id: f.id }, { hover: true })
          }
          const { valueText: vt, geography: g } = latest.current
          const el = document.createElement('div')
          const name = document.createElement('strong')
          name.textContent = unitName(f.properties, g)
          const line = document.createElement('span')
          line.textContent = vt(f.properties)
          el.append(name, line)
          tooltip.setLngLat(e.lngLat).setDOMContent(el).addTo(map)
        })
        map.on('mouseleave', `${geo}-fill`, () => {
          map.getCanvas().style.cursor = ''
          if (hovered[geo] != null) map.setFeatureState({ source: geo, id: hovered[geo] }, { hover: false })
          hovered[geo] = null
          tooltip.remove()
        })
        map.on('click', `${geo}-fill`, (e) => {
          if (onPlace(e.point)) return
          latest.current.onSelect(e.features[0].properties.id)
        })
      }
      map.on('mousemove', 'places-points', () => {
        if (!dotsClickable()) return
        map.getCanvas().style.cursor = 'pointer'
        tooltip.remove()
      })
      map.on('mouseleave', 'places-points', () => (map.getCanvas().style.cursor = ''))
      map.on('click', 'places-points', (e) => {
        if (!dotsClickable()) return
        popup.setLngLat(e.features[0].geometry.coordinates).setDOMContent(placePopup(e.features[0].properties)).addTo(map)
      })
    }

    addLayersRef.current = addLayers
    map.on('style.load', addLayers)
    map.on('error', (e) => {
      if (e.sourceId && GEOS.includes(e.sourceId)) onError?.(true)
    })

    return () => {
      tooltip.remove()
      popup.remove()
      map.remove()
      mapRef.current = null
      readyRef.current = false
      styleReadyRef.current = false
    }
  }, [onError])

  // Push the current state (classes, geography, selection, places) to the map, changing only
  // what differs from the last call.
  function applyState() {
    const map = mapRef.current
    const s = latest.current
    if (!map || !readyRef.current || !s.data || !map.getSource('places')) return
    const a = applied.current
    if (a.geography !== s.geography) {
      for (const geo of GEOS) {
        const visible = geo === s.geography ? 'visible' : 'none'
        for (const suffix of ['fill', 'line', 'hover', 'selected']) {
          map.setLayoutProperty(`${geo}-${suffix}`, 'visibility', visible)
        }
      }
    }
    if (a.geography !== s.geography || a.classOf !== s.classOf) {
      const fc = s.data[s.geography]
      for (const f of fc.features) f.properties._cls = s.classOf(f.properties)
      map.getSource(s.geography).setData(fc)
    }
    if (a.geography !== s.geography || a.selected !== s.selected) {
      map.setFilter(`${s.geography}-selected`, ['==', ['get', 'id'], s.selected ?? ''])
    }
    if (a.places !== s.places) {
      map.getSource('places').setData(s.places)
      for (const [k, v] of Object.entries(placePaint(s.places.features.length))) {
        map.setPaintProperty('places-points', k, v)
      }
    }
    applied.current = { geography: s.geography, classOf: s.classOf, selected: s.selected, places: s.places }
  }

  // Add the layers if the data arrives after the style has loaded, then keep the map in sync.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !data) return
    if (!map.getSource('ctas')) {
      if (styleReadyRef.current) addLayersRef.current?.()
    } else applyState()
  })

  return <div ref={containerRef} className="map" aria-label="Map of third places in Harris County" />
})

export default MapView
