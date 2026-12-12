import { useState } from 'react'
import { GEOGRAPHIES, GROUPS, NO_DATA_COLOR, PLACE_FILTERS, TYPE_LABELS } from '../config'
import { measuresFor } from '../lib/measures'

// Left panel: geography, measure, choropleth legend, and the place-point layer controls.
export default function ControlsPanel({
  geography, onGeography, measure, onMeasure, legend, noData,
  showPlaces, onShowPlaces, showUnnamed, onShowUnnamed, hiddenTypes, onSetTypes, typeCounts, typesByFilter,
  loading, error,
}) {
  // On phones the panel starts collapsed behind its Map options button; on wider screens it is
  // always open and the button is hidden.
  const [open, setOpen] = useState(false)
  // Which place sections and category rows are open. All start closed.
  const [expanded, setExpanded] = useState({})
  const toggleOpen = (key) => setExpanded((e) => ({ ...e, [key]: !e[key] }))
  const sum = (types) => types.reduce((n, t) => n + typeCounts[t], 0)
  const visibleOf = (types) => types.filter((t) => !hiddenTypes[t])
  const measures = measuresFor(geography)
  const main = measures.filter((m) => !m.group)
  const byCategory = measures.filter((m) => m.group)
  const geo = GEOGRAPHIES.find((g) => g.key === geography)

  return (
    <aside className={`panel controls ${open ? 'is-open' : ''}`} aria-label="Map controls">
      {/* Phones only (hidden by CSS on wider screens): the panel would cover half the map. */}
      <button
        type="button"
        className="controls__toggle"
        aria-expanded={open}
        aria-controls="controls-body"
        onClick={() => setOpen(!open)}
      >
        Map options {open ? '▾' : '▸'}
      </button>
      <div id="controls-body" className="controls__body">
        <fieldset className="segmented">
          <legend>Show</legend>
          {GEOGRAPHIES.map((g) => (
            <label key={g.key} className={g.key === geography ? 'is-active' : ''}>
              <input
                type="radio"
                name="geography"
                value={g.key}
                checked={g.key === geography}
                onChange={() => onGeography(g.key)}
              />
              {g.label}
            </label>
          ))}
        </fieldset>

        <label className="field">
          <select aria-label="Color by" value={measure.key} onChange={(e) => onMeasure(e.target.value)}>
            {main.map((m) => (
              <option key={m.key} value={m.key}>{m.label}</option>
            ))}
            <optgroup label="By category">
              {byCategory.map((m) => (
                <option key={m.key} value={m.key}>{m.label}</option>
              ))}
            </optgroup>
          </select>
        </label>

        <ul className="legend__list" aria-label="Map classes">
          {[...legend].reverse().map((l) => (
            <li key={l.label}>
              <span className="swatch" style={{ background: l.color }} />
              <span className="legend__label">
                {l.label}
                <small>{l.detail}</small>
              </span>
              <span className="count">{loading ? '—' : l.count}</span>
            </li>
          ))}
          {noData > 0 && (
            <li>
              <span className="swatch" style={{ background: NO_DATA_COLOR }} />
              <span className="legend__label">No data<small>fewer than 500 residents</small></span>
              <span className="count">{noData}</span>
            </li>
          )}
        </ul>
        <p className="note">{typeof measure.note === 'function' ? measure.note(geo.plural) : measure.note}</p>
        <p className="note">
          Counts are {geo.singular === 'CTA' ? 'CTAs' : 'tracts'}. Click one for its profile.
        </p>

        <div className="places-controls">
          <label className="check check--strong">
            <input type="checkbox" checked={showPlaces} onChange={(e) => onShowPlaces(e.target.checked)} />
            Show third places
          </label>
          {showPlaces && (
            <>
              {GROUPS.map((g) => {
                const shown = PLACE_FILTERS.filter((c) => c.group === g.key && typesByFilter[c.key])
                const groupTypes = shown.flatMap((c) => typesByFilter[c.key])
                const anyOn = visibleOf(groupTypes).length > 0
                const isOpen = !!expanded[g.key]
                return (
                  <div key={g.key} className="group">
                    <div className="group__head">
                      <button
                        type="button"
                        className={`dot dot--toggle ${anyOn ? '' : 'is-off'}`}
                        style={{ background: g.color }}
                        aria-pressed={anyOn}
                        aria-label={`All ${g.label.toLowerCase()}`}
                        title={`${anyOn ? 'Hide' : 'Show'} all ${g.label.toLowerCase()}`}
                        onClick={() => onSetTypes(groupTypes, !anyOn)}
                      />
                      <button
                        type="button"
                        className="group__expand"
                        aria-expanded={isOpen}
                        aria-controls={`group-${g.key}`}
                        onClick={() => toggleOpen(g.key)}
                      >
                        {g.label}
                        <span className="count">{sum(groupTypes).toLocaleString()}</span>
                        <span className="group__chevron" aria-hidden="true">{isOpen ? '▾' : '▸'}</span>
                      </button>
                    </div>
                    <div id={`group-${g.key}`} hidden={!isOpen}>
                      {shown.map((c) => {
                        const types = typesByFilter[c.key]
                        const on = visibleOf(types).length
                        const rowOpen = !!expanded[c.key]
                        return (
                          <div key={c.key} className="subgroup">
                            <div className="subgroup__row">
                              <label className="check" title={c.examples}>
                                <input
                                  type="checkbox"
                                  checked={on === types.length}
                                  ref={(el) => el && (el.indeterminate = on > 0 && on < types.length)}
                                  onChange={() => onSetTypes(types, on < types.length)}
                                />
                                {c.label}
                                <span className="count">{sum(types).toLocaleString()}</span>
                              </label>
                              {types.length > 1 && (
                                <button
                                  type="button"
                                  className="subgroup__expand"
                                  aria-expanded={rowOpen}
                                  aria-controls={`types-${c.key}`}
                                  aria-label={`${c.label}: show types`}
                                  onClick={() => toggleOpen(c.key)}
                                >
                                  {rowOpen ? '▾' : '▸'}
                                </button>
                              )}
                            </div>
                            {types.length > 1 && (
                              <div id={`types-${c.key}`} className="subgroup__types" hidden={!rowOpen}>
                                {types.map((t) => (
                                  <label key={t} className="check">
                                    <input
                                      type="checkbox"
                                      checked={!hiddenTypes[t]}
                                      onChange={() => onSetTypes([t], !!hiddenTypes[t])}
                                    />
                                    {TYPE_LABELS[t] || t}
                                    <span className="count">{typeCounts[t].toLocaleString()}</span>
                                  </label>
                                ))}
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
              <label className="check">
                <input type="checkbox" checked={showUnnamed} onChange={(e) => onShowUnnamed(e.target.checked)} />
                Include unnamed places (not scored)
              </label>
            </>
          )}
        </div>

        {error && (
          <p className="note note--error" role="alert">Couldn&rsquo;t load the map data. Try reloading the page.</p>
        )}
        {loading && <p className="note">Loading data…</p>}
      </div>
    </aside>
  )
}
