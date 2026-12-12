import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Header from './components/Header'
import MapView from './components/MapView'
import ControlsPanel from './components/ControlsPanel'
import ProfilePanel from './components/ProfilePanel'
import AboutPanel from './components/AboutPanel'
import { CATEGORIES, DATA_URLS, GEOGRAPHIES, filterOf } from './config'
import { classify, displayValue, measureByKey, measuresFor } from './lib/measures'

const groupOf = Object.fromEntries(CATEGORIES.map((c) => [c.key, c.group]))
const geoByKey = (k) => GEOGRAPHIES.find((g) => g.key === k) ?? GEOGRAPHIES[0]

// The map's state lives in the URL hash, so a view can be shared: #geo=ctas&m=per_1k_percentile&sel=K030
function readHash() {
  const h = new URLSearchParams(window.location.hash.slice(1))
  const geography = geoByKey(h.get('geo')).key
  const allowed = measuresFor(geography).map((m) => m.key)
  const m = h.get('m')
  return {
    geography,
    measure: allowed.includes(m) ? m : geoByKey(geography).defaultMeasure,
    selected: h.get('sel') || null,
  }
}

const EMPTY = []
const json = (url) => fetch(url).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${r.status} ${url}`))))

export default function App() {
  const mapRef = useRef(null)
  const [initial] = useState(readHash)
  const [geography, setGeography] = useState(initial.geography)
  const [measureKey, setMeasureKey] = useState(initial.measure)
  const [selected, setSelected] = useState(initial.selected)
  const [data, setData] = useState(null)
  const [error, setError] = useState(false)
  const [aboutOpen, setAboutOpen] = useState(false)
  const [showPlaces, setShowPlaces] = useState(true)
  const [showUnnamed, setShowUnnamed] = useState(false)
  // Place types the user has hidden (type -> true). Every type starts visible.
  const [hiddenTypes, setHiddenTypes] = useState({})

  useEffect(() => {
    Promise.all([DATA_URLS.ctas, DATA_URLS.tracts, DATA_URLS.places, DATA_URLS.county, DATA_URLS.meta].map(json))
      .then(([ctas, tracts, places, county, meta]) => {
        for (const f of places.features) {
          f.properties.group = groupOf[f.properties.category]
          f.properties.filter = filterOf(f.properties)
        }
        setData({ ctas, tracts, places, county, meta })
      })
      .catch(() => setError(true))
  }, [])

  // A link pasted into the address bar changes only the hash; follow it.
  useEffect(() => {
    const onHash = () => {
      const s = readHash()
      setGeography(s.geography)
      setMeasureKey(s.measure)
      setSelected(s.selected)
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  useEffect(() => {
    const h = new URLSearchParams({ geo: geography, m: measureKey })
    if (selected) h.set('sel', selected)
    window.history.replaceState(null, '', `#${h}`)
  }, [geography, measureKey, selected])

  const measure = measureByKey(measureKey)
  const features = useMemo(() => data?.[geography].features ?? EMPTY, [data, geography])
  const { classOf, legend, noData } = useMemo(() => classify(features, measure), [features, measure])
  const selectedFeature = useMemo(
    () => features.find((f) => f.properties.id === selected) ?? null,
    [features, selected],
  )

  const places = useMemo(() => {
    if (!data) return { type: 'FeatureCollection', features: [] }
    if (!showPlaces) return { type: 'FeatureCollection', features: [] }
    return {
      type: 'FeatureCollection',
      features: data.places.features.filter(
        (f) => !hiddenTypes[f.properties.type] && (showUnnamed || f.properties.named),
      ),
    }
  }, [data, showPlaces, showUnnamed, hiddenTypes])

  // Places per type, and the types under each toggle row (most common first).
  const { typeCounts, typesByFilter } = useMemo(() => {
    const counts = {}
    const filterOfType = {}
    for (const f of data?.places.features ?? []) {
      if (!showUnnamed && !f.properties.named) continue
      counts[f.properties.type] = (counts[f.properties.type] ?? 0) + 1
      filterOfType[f.properties.type] = f.properties.filter
    }
    const byFilter = {}
    for (const t of Object.keys(counts).sort((a, b) => counts[b] - counts[a])) {
      ;(byFilter[filterOfType[t]] ??= []).push(t)
    }
    return { typeCounts: counts, typesByFilter: byFilter }
  }, [data, showUnnamed])

  const changeGeography = (key) => {
    if (key === geography) return
    // Keep the selection meaningful: a tract opens its CTA, a CTA clears it.
    const tractCta = geography === 'tracts' ? selectedFeature?.properties.cta_code : null
    setGeography(key)
    setMeasureKey(geoByKey(key).defaultMeasure)
    setSelected(key === 'ctas' ? tractCta ?? null : null)
  }

  const select = useCallback((id) => setSelected((cur) => (cur === id ? null : id)), [])

  const searchSelect = (id) => {
    if (geography !== 'ctas') {
      setGeography('ctas')
      setMeasureKey(geoByKey('ctas').defaultMeasure)
    }
    setSelected(id)
    const f = data?.ctas.features.find((x) => x.properties.id === id)
    if (f) mapRef.current?.zoomTo(f)
  }

  const valueText = useCallback(
    (p) => {
      const v = displayValue(p, measure)
      return v == null ? 'no data' : measure.valueLabel(v)
    },
    [measure],
  )

  return (
    <div className="app">
      <Header
        ctas={data?.ctas.features ?? []}
        onSearch={searchSelect}
        onAbout={() => setAboutOpen(true)}
        onReset={() => mapRef.current?.resetView()}
      />
      <main className="map-area">
        {/* The panel comes before the map in the DOM, so keyboard users reach it first. */}
        <ControlsPanel
          geography={geography}
          onGeography={changeGeography}
          measure={measure}
          onMeasure={setMeasureKey}
          legend={legend}
          noData={noData}
          showPlaces={showPlaces}
          onShowPlaces={setShowPlaces}
          showUnnamed={showUnnamed}
          onShowUnnamed={setShowUnnamed}
          hiddenTypes={hiddenTypes}
          onSetTypes={(types, visible) =>
            setHiddenTypes((h) => ({ ...h, ...Object.fromEntries(types.map((t) => [t, !visible])) }))
          }
          typeCounts={typeCounts}
          typesByFilter={typesByFilter}
          loading={!data && !error}
          error={error}
        />
        <MapView
          ref={mapRef}
          data={data}
          geography={geography}
          classOf={classOf}
          valueText={valueText}
          selected={selected}
          places={places}
          onSelect={select}
          onError={setError}
        />
        {selectedFeature && (
          <ProfilePanel
            feature={selectedFeature}
            features={features}
            geography={geography}
            measure={measure}
            onClose={() => setSelected(null)}
            onZoom={() => mapRef.current?.zoomTo(selectedFeature)}
            onOpenCta={(code) => {
              setGeography('ctas')
              setMeasureKey(geoByKey('ctas').defaultMeasure)
              setSelected(code)
            }}
          />
        )}
      </main>
      {aboutOpen && <AboutPanel meta={data?.meta} onClose={() => setAboutOpen(false)} />}
    </div>
  )
}
