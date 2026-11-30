export type DashStyle = 'solid' | 'dashed' | 'dotted';
export type TextWeight = 'normal' | 'semibold' | 'bold';
export type MapMode = 'draw' | 'pan' | 'fixed';
export type SimulatorView = 'azure' | '2d' | '3d';
export type SimulatorMap = 'Google Terrain' | 'Google Maps' | 'OpenStreetMap';

export interface PlannerSettings {
  // General
  mapClickAdd: boolean;
  mapMode?: MapMode;

  // Leg (Route line)
  routeLineColor: string;          // default: '#2563eb'
  routeLineStyle: DashStyle;       // default: 'solid'
  routeLineWidth: number;          // default: 3.5 (px)
  legTickIntervalMin: number;      // default: 1 (min, 0 = disabled)
  legMidLineColor: string;         // default: '#000000'
  legMidLineStyle: DashStyle;      // default: 'dashed'
  legMidLineWidth: number;         // default: 2 (px)
  legDriftLineColor: string;       // default: '#9333ea'
  legDriftLineStyle: DashStyle;    // default: 'dashed'
  legDriftLineWidth: number;       // default: 2 (px)

  // Leg Info (Doghouse frame)
  doghouseFrameColor: string;      // default: '#1d4ed8'
  doghouseFrameStyle: DashStyle;   // default: 'solid'
  doghouseFrameWidth: number;      // default: 1.6 (px)
  doghouseTextSize: number;        // default: 6 (px)
  doghouseSizePct: number;         // default: 100 (%)
  doghouseFontWeight: TextWeight;  // default: 'normal'
  doghouseTextColor: string;       // default: '#000000'
  doghouseOpacity: number;         // default: 100 (percentage 0 to 100)

  // Waypoint (Data Box / Marker)
  waypointCircleRadius: number;    // default: 30 (px)
  waypointFrameColor: string;      // default: '#3b82f6'
  waypointShowName: boolean;       // default: true
  waypointTextSize: number;        // default: 6 (px)
  waypointFontWeight: TextWeight;  // default: 'normal'
  waypointTextColor: string;       // default: '#0f172a'
  waypointOpacity: number;         // default: 92 (percentage 0 to 100)

  // Visual Check Point
  vcpCircleRadius: number;         // default: 12 (px)
  vcpColor: string;                // default: '#f97316' (orange)
  vcpTextSize: number;             // default: 6 (px)
  vcpFontWeight: TextWeight;       // default: 'normal'
  vcpTextColor: string;            // default: '#0f172a'

  // ATC Switch / Radio
  atcSwitchTextSize: number;       // default: 6 (px)
  atcSwitchFontWeight: TextWeight; // default: 'bold'
  atcSwitchTextColor: string;      // default: '#000000'

  // Simulator
  simulatorView: SimulatorView;    // default: 'azure'
  simulatorMap: SimulatorMap;      // default: 'OpenStreetMap'
}

export const DEFAULT_PLANNER_SETTINGS: PlannerSettings = {
  mapClickAdd: true,
  mapMode: 'draw',
  routeLineColor: '#2563eb',
  routeLineStyle: 'solid',
  routeLineWidth: 3.5,
  legTickIntervalMin: 1,
  legMidLineColor: '#000000',
  legMidLineStyle: 'dashed',
  legMidLineWidth: 2,
  legDriftLineColor: '#9333ea',
  legDriftLineStyle: 'dashed',
  legDriftLineWidth: 2,
  doghouseFrameColor: '#1d4ed8',
  doghouseFrameStyle: 'solid',
  doghouseFrameWidth: 1.6,
  doghouseTextSize: 6,
  doghouseSizePct: 100,
  doghouseFontWeight: 'normal',
  doghouseTextColor: '#000000',
  doghouseOpacity: 100,
  waypointCircleRadius: 30,
  waypointFrameColor: '#3b82f6',
  waypointShowName: true,
  waypointTextSize: 6,
  waypointFontWeight: 'normal',
  waypointTextColor: '#0f172a',
  waypointOpacity: 92,
  vcpCircleRadius: 12,
  vcpColor: '#f97316',
  vcpTextSize: 6,
  vcpFontWeight: 'normal',
  vcpTextColor: '#0f172a',
  atcSwitchTextSize: 6,
  atcSwitchFontWeight: 'bold',
  atcSwitchTextColor: '#000000',
  simulatorView: 'azure',
  simulatorMap: 'OpenStreetMap',
};

const SETTINGS_KEY = 'c172_planner_settings';

export function loadPlannerSettings(): PlannerSettings {
  if (typeof localStorage === 'undefined') return { ...DEFAULT_PLANNER_SETTINGS };
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_PLANNER_SETTINGS };
    const parsed = JSON.parse(raw);
    if (typeof parsed.doghouseOpacity === 'number' && parsed.doghouseOpacity <= 1) {
      parsed.doghouseOpacity = Math.round(parsed.doghouseOpacity * 100);
    }
    if (typeof parsed.waypointOpacity === 'number' && parsed.waypointOpacity <= 1) {
      parsed.waypointOpacity = Math.round(parsed.waypointOpacity * 100);
    }
    return { ...DEFAULT_PLANNER_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_PLANNER_SETTINGS };
  }
}

export function savePlannerSettings(settings: PlannerSettings): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota / access errors
  }
}

const VALID_DASH_STYLES: ReadonlySet<DashStyle> = new Set(['solid', 'dashed', 'dotted']);
const VALID_TEXT_WEIGHTS: ReadonlySet<TextWeight> = new Set(['normal', 'semibold', 'bold']);
const VALID_SIM_VIEWS: ReadonlySet<SimulatorView> = new Set(['azure', '2d', '3d']);
const VALID_SIM_MAPS: ReadonlySet<SimulatorMap> = new Set(['Google Terrain', 'Google Maps', 'OpenStreetMap']);

/** Parse and validate a JSON settings file against known PlannerSettings keys. */
export function parsePlannerSettings(rawText: string): PlannerSettings {
  const parsed = JSON.parse(rawText);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Settings file must contain a JSON object.');
  }

  const next: PlannerSettings = { ...DEFAULT_PLANNER_SETTINGS };
  const rec = parsed as Record<string, unknown>;

  if (typeof rec['mapClickAdd'] === 'boolean') next.mapClickAdd = rec['mapClickAdd'];

  if (typeof rec['routeLineColor'] === 'string') next.routeLineColor = rec['routeLineColor'];
  if (VALID_DASH_STYLES.has(rec['routeLineStyle'] as DashStyle)) next.routeLineStyle = rec['routeLineStyle'] as DashStyle;
  if (typeof rec['routeLineWidth'] === 'number' && Number.isFinite(rec['routeLineWidth'])) next.routeLineWidth = rec['routeLineWidth'];
  if (typeof rec['legTickIntervalMin'] === 'number' && Number.isFinite(rec['legTickIntervalMin'])) next.legTickIntervalMin = rec['legTickIntervalMin'];
  if (typeof rec['legMidLineColor'] === 'string') next.legMidLineColor = rec['legMidLineColor'];
  if (VALID_DASH_STYLES.has(rec['legMidLineStyle'] as DashStyle)) next.legMidLineStyle = rec['legMidLineStyle'] as DashStyle;
  if (typeof rec['legMidLineWidth'] === 'number' && Number.isFinite(rec['legMidLineWidth'])) next.legMidLineWidth = rec['legMidLineWidth'];
  if (typeof rec['legDriftLineColor'] === 'string') next.legDriftLineColor = rec['legDriftLineColor'];
  if (VALID_DASH_STYLES.has(rec['legDriftLineStyle'] as DashStyle)) next.legDriftLineStyle = rec['legDriftLineStyle'] as DashStyle;
  if (typeof rec['legDriftLineWidth'] === 'number' && Number.isFinite(rec['legDriftLineWidth'])) next.legDriftLineWidth = rec['legDriftLineWidth'];

  if (typeof rec['doghouseFrameColor'] === 'string') next.doghouseFrameColor = rec['doghouseFrameColor'];
  if (VALID_DASH_STYLES.has(rec['doghouseFrameStyle'] as DashStyle)) next.doghouseFrameStyle = rec['doghouseFrameStyle'] as DashStyle;
  if (typeof rec['doghouseFrameWidth'] === 'number' && Number.isFinite(rec['doghouseFrameWidth'])) next.doghouseFrameWidth = rec['doghouseFrameWidth'];
  if (typeof rec['doghouseTextSize'] === 'number' && Number.isFinite(rec['doghouseTextSize'])) next.doghouseTextSize = rec['doghouseTextSize'];
  if (typeof rec['doghouseSizePct'] === 'number' && Number.isFinite(rec['doghouseSizePct'])) next.doghouseSizePct = rec['doghouseSizePct'];
  if (VALID_TEXT_WEIGHTS.has(rec['doghouseFontWeight'] as TextWeight)) next.doghouseFontWeight = rec['doghouseFontWeight'] as TextWeight;
  if (typeof rec['doghouseTextColor'] === 'string') next.doghouseTextColor = rec['doghouseTextColor'];
  if (typeof rec['doghouseOpacity'] === 'number' && Number.isFinite(rec['doghouseOpacity'])) {
    next.doghouseOpacity = rec['doghouseOpacity'] <= 1 ? Math.round(rec['doghouseOpacity'] * 100) : rec['doghouseOpacity'];
  }

  if (typeof rec['waypointCircleRadius'] === 'number' && Number.isFinite(rec['waypointCircleRadius'])) next.waypointCircleRadius = rec['waypointCircleRadius'];
  if (typeof rec['waypointFrameColor'] === 'string') next.waypointFrameColor = rec['waypointFrameColor'];
  if (typeof rec['waypointShowName'] === 'boolean') next.waypointShowName = rec['waypointShowName'];
  if (typeof rec['waypointTextSize'] === 'number' && Number.isFinite(rec['waypointTextSize'])) next.waypointTextSize = rec['waypointTextSize'];
  if (typeof rec['atcSwitchTextSize'] === 'number' && Number.isFinite(rec['atcSwitchTextSize'])) next.atcSwitchTextSize = rec['atcSwitchTextSize'];
  if (VALID_TEXT_WEIGHTS.has(rec['waypointFontWeight'] as TextWeight)) next.waypointFontWeight = rec['waypointFontWeight'] as TextWeight;
  if (typeof rec['waypointTextColor'] === 'string') next.waypointTextColor = rec['waypointTextColor'];
  if (typeof rec['vcpTextSize'] === 'number' && Number.isFinite(rec['vcpTextSize'])) next.vcpTextSize = rec['vcpTextSize'];
  if (VALID_TEXT_WEIGHTS.has(rec['vcpFontWeight'] as TextWeight)) next.vcpFontWeight = rec['vcpFontWeight'] as TextWeight;
  if (typeof rec['vcpTextColor'] === 'string') next.vcpTextColor = rec['vcpTextColor'];
  if (VALID_TEXT_WEIGHTS.has(rec['atcSwitchFontWeight'] as TextWeight)) next.atcSwitchFontWeight = rec['atcSwitchFontWeight'] as TextWeight;
  if (typeof rec['atcSwitchTextColor'] === 'string') next.atcSwitchTextColor = rec['atcSwitchTextColor'];
  if (typeof rec['waypointOpacity'] === 'number' && Number.isFinite(rec['waypointOpacity'])) {
    next.waypointOpacity = rec['waypointOpacity'] <= 1 ? Math.round(rec['waypointOpacity'] * 100) : rec['waypointOpacity'];
  }

  if (typeof rec['vcpCircleRadius'] === 'number' && Number.isFinite(rec['vcpCircleRadius'])) next.vcpCircleRadius = rec['vcpCircleRadius'];
  if (typeof rec['vcpColor'] === 'string') next.vcpColor = rec['vcpColor'];
  if (VALID_SIM_VIEWS.has(rec['simulatorView'] as SimulatorView)) next.simulatorView = rec['simulatorView'] as SimulatorView;
  if (VALID_SIM_MAPS.has(rec['simulatorMap'] as SimulatorMap)) next.simulatorMap = rec['simulatorMap'] as SimulatorMap;

  return next;
}

// Layer configuration items stored in localStorage
export interface LayerSettings {
  activeBaseLayer: string;
  showIsraelCvfrPoints: boolean;
  showIsraelCvfrRoutes: boolean;
  showNavDoghouses: boolean;
  showWaypointDataBoxes: boolean;
  showVisualCheckPoints: boolean;
}

export const DEFAULT_LAYER_SETTINGS: LayerSettings = {
  activeBaseLayer: 'Google Terrain',
  showIsraelCvfrPoints: true,
  showIsraelCvfrRoutes: false,
  showNavDoghouses: true,
  showWaypointDataBoxes: true,
  showVisualCheckPoints: true,
};

const LAYERS_KEY = 'c172_layers';

export function loadLayerSettings(): LayerSettings {
  if (typeof localStorage === 'undefined') return { ...DEFAULT_LAYER_SETTINGS };
  try {
    const raw = localStorage.getItem(LAYERS_KEY);
    if (!raw) return { ...DEFAULT_LAYER_SETTINGS };
    const parsed = JSON.parse(raw);
    // Migrate legacy base layer names to new clean names
    if (parsed.activeBaseLayer === 'Google Terrain (with labels)') {
      parsed.activeBaseLayer = 'Google Terrain';
    } else if (parsed.activeBaseLayer === 'Google Satellite (no labels)') {
      parsed.activeBaseLayer = 'Google Satellite';
    } else if (parsed.activeBaseLayer === 'Google Satellite (Hybrid)') {
      parsed.activeBaseLayer = 'Google Hybrid';
    } else if (parsed.activeBaseLayer === 'Google Maps (Roadmap)') {
      parsed.activeBaseLayer = 'Google Maps';
    } else if (parsed.activeBaseLayer === 'Google Terrain (no labels)') {
      parsed.activeBaseLayer = 'Google Satellite';
    }
    return { ...DEFAULT_LAYER_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_LAYER_SETTINGS };
  }
}

export function saveLayerSettings(settings: LayerSettings): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(LAYERS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota / access errors
  }
}
