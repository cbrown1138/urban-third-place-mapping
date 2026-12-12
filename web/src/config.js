// Central settings for the map: basemap, view, colors, measures and data paths.

export const BASEMAP_STYLE = 'https://tiles.openfreemap.org/styles/positron'

// Shown instead of the basemap if its style can't be loaded, so the data still draws.
export const FALLBACK_STYLE = {
  version: 8,
  sources: {},
  layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#f2f3f5' } }],
}

// Harris County, from the TIGER 2020 outline.
export const COUNTY_BOUNDS = [
  [-95.961, 29.497],
  [-94.908, 30.171],
]

// Data files written by scripts/export_web.py. BASE_URL keeps paths right on a GitHub Pages project site.
const dataUrl = (name) => `${import.meta.env.BASE_URL}data/${name}`
export const DATA_URLS = {
  ctas: dataUrl('ctas.geojson'),
  tracts: dataUrl('tracts.geojson'),
  places: dataUrl('places.geojson'),
  county: dataUrl('county.geojson'),
  meta: dataUrl('meta.json'),
}

// Sequential blue ramp (one hue, light to dark), four classes plus "no data".
// Steps 250/350/500/650 of the reference blue ramp: the lightest clears 2:1 against the page.
export const CLASS_COLORS = ['#c6dbef', '#6baed6', '#2171b5', '#08306b']
export const NO_DATA_COLOR = '#dedcd6'

// Percentile measures use the Third Place Index's four bands.
export const PERCENTILE_BANDS = [
  { label: 'Limited (bottom quarter)', short: '0–25th' },
  { label: 'Below average', short: '25th–50th' },
  { label: 'Above average', short: '50th–75th' },
  { label: 'High (top quarter)', short: '75th–100th' },
]

// The ten TPI categories, grouped into three point colors (orange, aqua, violet). These three
// pass the colorblind-safety checks for every pair; a fourth color would not, on a map.
export const GROUPS = [
  { key: 'food', label: 'Food and drink', color: '#eb6834' },
  { key: 'civic', label: 'Civic and public', color: '#1baf7a' },
  { key: 'shops', label: 'Shops and services', color: '#6250d6' },
]

export const CATEGORIES = [
  { key: 'food_beverage', label: 'Food and beverage', group: 'food', examples: 'Restaurants, cafes, bars, pubs, ice cream' },
  { key: 'civic_educational', label: 'Civic and educational', group: 'civic', examples: 'Places of worship, libraries, community centres' },
  { key: 'public_spaces', label: 'Public spaces', group: 'civic', examples: 'Parks, gardens, squares' },
  { key: 'cultural_arts', label: 'Cultural and arts', group: 'civic', examples: 'Theatres, cinemas, arts centres' },
  { key: 'traditional_retail', label: 'Traditional retail', group: 'shops', examples: 'Convenience stores, bookstores, markets' },
  { key: 'personal_service', label: 'Personal services', group: 'shops', examples: 'Hair salons, barbers, beauty' },
  { key: 'fitness_wellness', label: 'Fitness and wellness', group: 'shops', examples: 'Gyms, sports centres' },
  { key: 'commercial_retail', label: 'Commercial retail', group: 'shops', examples: 'Department stores, malls' },
  { key: 'entertainment_gaming', label: 'Entertainment and gaming', group: 'shops', examples: 'Bowling, arcades, escape rooms' },
  { key: 'work_creation', label: 'Work and creation', group: 'shops', examples: 'Coworking spaces' },
]

// The place toggles in the controls panel. Mostly the TPI categories, but food and beverage is split
// by type and places of worship get their own row. Scores and measures still use CATEGORIES.
const FILTER_TYPES = {
  restaurants: ['restaurant', 'food_court'],
  cafes: ['cafe', 'coffee'],
  bars_pubs: ['bar', 'pub', 'biergarten'],
  ice_cream: ['ice_cream'],
  worship: ['place_of_worship'],
}
export const PLACE_FILTERS = [
  { key: 'restaurants', label: 'Restaurants', group: 'food', examples: 'Restaurants, food courts' },
  { key: 'cafes', label: 'Cafes', group: 'food', examples: 'Cafes, coffee shops' },
  { key: 'bars_pubs', label: 'Bars and pubs', group: 'food', examples: 'Bars, pubs, beer gardens' },
  { key: 'ice_cream', label: 'Ice cream', group: 'food', examples: 'Ice cream shops' },
  { key: 'worship', label: 'Places of worship', group: 'civic', examples: 'Churches, mosques, temples, synagogues' },
  { key: 'civic_educational', label: 'Civic and educational', group: 'civic', examples: 'Libraries, community centres, social facilities' },
  ...CATEGORIES.filter((c) => !['food_beverage', 'civic_educational'].includes(c.key)),
]
const filterByType = Object.fromEntries(
  Object.entries(FILTER_TYPES).flatMap(([key, types]) => types.map((t) => [t, key])),
)
// Which toggle a place belongs to. An unexpected food type falls under restaurants.
export const filterOf = ({ category, type }) =>
  filterByType[type] ?? (category === 'food_beverage' ? 'restaurants' : category)

export const TYPE_LABELS = {
  restaurant: 'Restaurant', cafe: 'Cafe', bar: 'Bar', pub: 'Pub', ice_cream: 'Ice cream',
  coffee: 'Coffee shop', food_court: 'Food court', biergarten: 'Beer garden',
  hairdresser: 'Hair salon or barber', beauty: 'Beauty salon', convenience: 'Convenience store',
  books: 'Bookstore', marketplace: 'Marketplace', place_of_worship: 'Place of worship',
  library: 'Library', social_facility: 'Social facility', community_centre: 'Community centre',
  park: 'Park', garden: 'Garden', square: 'Square', village_green: 'Village green',
  plaza: 'Plaza', community_garden: 'Community garden', theatre: 'Theatre', cinema: 'Cinema',
  arts_centre: 'Arts centre', department_store: 'Department store', mall: 'Mall',
  fitness_centre: 'Fitness centre', sports_centre: 'Sports centre', gym: 'Gym',
  bowling_alley: 'Bowling alley', amusement_arcade: 'Arcade', escape_game: 'Escape room',
  game_cafe: 'Game cafe', coworking_space: 'Coworking space', hackerspace: 'Hackerspace',
  workshop: 'Workshop',
}

// Measures shown in the picker. `kind: 'percentile'` uses the fixed TPI bands; `kind: 'rate'`
// gives zero its own class and splits the rest of the values on the map into thirds.
export const MEASURES = [
  {
    key: 'per_1k_percentile',
    label: 'Places per 1,000 residents',
    kind: 'percentile',
    value: 'places_per_1k',
    valueLabel: (v) => `${v.toFixed(1)} per 1,000 residents`,
    note: (units) => `Ranked among Harris County ${units} by third places per 1,000 residents. ${units} with fewer than 500 residents have no rate.`,
  },
  {
    key: 'local_percentile',
    label: 'Total third places',
    kind: 'percentile',
    value: 'total_places',
    valueLabel: (v) => `${v.toLocaleString()} third places`,
    note: (units) => `Ranked among Harris County ${units} by number of third places, using the Third Place Index formula. Best for tracts, which hold similar populations.`,
  },
  {
    key: 'tpi_percentile',
    label: 'National Third Place Index',
    kind: 'percentile',
    value: 'tpi_total_places',
    geographies: ['tracts'],
    valueLabel: (v) => `${v.toLocaleString()} places in TPI 1.1`,
    note: 'The published TPI 1.1 score (OSM data from November 2024): the tract ranked against U.S. tracts in its urban/rural class.',
  },
  ...CATEGORIES.filter((c) => c.key !== 'work_creation').map((c) => ({
    key: `${c.key}_per_1k`,
    label: `${c.label} per 1,000 residents`,
    kind: 'rate',
    count: `${c.key}_count`,
    group: 'Categories',
    valueLabel: (v) => `${v.toFixed(2)} ${c.label.toLowerCase()} places per 1,000 residents`,
    note: `${c.examples}. Areas with none are lightest; the rest are split into thirds (low, middle, high).`,
  })),
]

export const GEOGRAPHIES = [
  { key: 'ctas', label: 'Neighborhoods (CTAs)', singular: 'CTA', plural: 'CTAs', defaultMeasure: 'per_1k_percentile' },
  { key: 'tracts', label: 'Census tracts', singular: 'tract', plural: 'Census Tracts', defaultMeasure: 'local_percentile' },
]

// Place dots drawn smaller than this radius (in pixels) are too small to aim at: hovering and
// clicking go to the area under them. Bigger dots, at any zoom, can be clicked.
export const PLACES_CLICK_RADIUS = 3
