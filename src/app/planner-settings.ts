export type DashStyle = 'solid' | 'dashed' | 'dotted';
export type TextWeight = 'normal' | 'semibold' | 'bold';

export interface PlannerSettings {
  // General
  mapClickAdd: boolean;

  // Leg (Route line)
  routeLineColor: string;          // default: '#2563eb'
  routeLineStyle: DashStyle;       // default: 'solid'
  routeLineWidth: number;          // default: 3.5 (px)
  legTickIntervalMin: number;      // default: 1 (min, 0 = disabled)

  // Leg Info (Doghouse frame)
  doghouseFrameColor: string;      // default: '#1d4ed8'
  doghouseFrameStyle: DashStyle;   // default: 'solid'
  doghouseFrameWidth: number;      // default: 1.6 (px)
  doghouseTextSize: number;        // default: 11 (px)
  doghouseFontWeight: TextWeight;  // default: 'normal'
  doghouseOpacity: number;         // default: 100 (percentage 0 to 100)

  // Leg connector (Doghouse leader line)
  doghouseConnectorColor: string;  // default: '#475569'
  doghouseConnectorStyle: DashStyle; // default: 'dashed' ('4, 4')
  doghouseConnectorLineWidth: number; // default: 1.5 (px)

  // Waypoint (Data Box / Marker)
  waypointCircleRadius: number;    // default: 30 (px)
  waypointFrameColor: string;      // default: '#3b82f6'
  waypointTextSize: number;        // default: 12 (px)
  waypointFontWeight: TextWeight;  // default: 'normal'
  waypointOpacity: number;         // default: 92 (percentage 0 to 100)
}

export const DEFAULT_PLANNER_SETTINGS: PlannerSettings = {
  mapClickAdd: true,
  routeLineColor: '#2563eb',
  routeLineStyle: 'solid',
  routeLineWidth: 3.5,
  legTickIntervalMin: 1,
  doghouseFrameColor: '#1d4ed8',
  doghouseFrameStyle: 'solid',
  doghouseFrameWidth: 1.6,
  doghouseTextSize: 11,
  doghouseFontWeight: 'normal',
  doghouseOpacity: 100,
  doghouseConnectorColor: '#475569',
  doghouseConnectorStyle: 'dashed',
  doghouseConnectorLineWidth: 1.5,
  waypointCircleRadius: 30,
  waypointFrameColor: '#3b82f6',
  waypointTextSize: 12,
  waypointFontWeight: 'normal',
  waypointOpacity: 92,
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

// Layer configuration items stored in localStorage
export interface LayerSettings {
  activeBaseLayer: string;
  showIsraelCvfrPoints: boolean;
  showIsraelCvfrRoutes: boolean;
  showNavDoghouses: boolean;
  showWaypointDataBoxes: boolean;
}

export const DEFAULT_LAYER_SETTINGS: LayerSettings = {
  activeBaseLayer: 'Google Terrain',
  showIsraelCvfrPoints: true,
  showIsraelCvfrRoutes: false,
  showNavDoghouses: true,
  showWaypointDataBoxes: true,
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
