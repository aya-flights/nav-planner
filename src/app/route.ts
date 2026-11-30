import type { Speeds, Wind } from './flight';
import { ISRAEL_CVFR_POINTS } from './cvfr-points';

export interface AtcSwitchInfo {
  label: string;
  pos?: { lat: number; lon: number };
  rotation?: number;
}

export interface AtisSwitchItem {
  label: string;
  lat: number;
  lon: number;
  pos?: { lat: number; lon: number };
  rotation?: number;
  width?: number;
  height?: number;
  tablePos?: { lat: number; lon: number };
  tableRotation?: number;
}

export interface Waypoint {
  name: string;
  lat: number;
  lon: number;
  altFt: number; // MSL
  legAltFt?: number; // altitude for leg starting at this waypoint (defaults to altFt)
  groundFt?: number; // terrain under a clicked waypoint, for the low-altitude warning
  runways?: number[]; // true runway headings (deg) for final approach alignment
  dataBoxPos?: { lat: number; lon: number };
  dataBoxRotation?: number;
  doghousePos?: { lat: number; lon: number };
  doghouseRotation?: number;
  atcSwitch?: AtcSwitchInfo;
}

export interface VisualCheckPoint {
  name: string;
  lat: number;
  lon: number;
  eta?: string; // MM:SS from start of leg
  labelPos?: { lat: number; lon: number };
  labelRotation?: number;
}

/** Israel AIP aerodrome reference points (WGS84), field elevations (ft MSL), and runway true headings. */
export const AIRPORTS: Waypoint[] = [
  { name: 'LLHZ Herzliya', lat: 32.1794, lon: 34.8344, altFt: 121, runways: [104, 284] },
  { name: 'LLHA Haifa', lat: 32.8083, lon: 35.0428, altFt: 28, runways: [160, 340] },
  { name: 'LLBG Ben Gurion', lat: 32.0094, lon: 34.8856, altFt: 135, runways: [80, 260, 121, 301, 29, 209] },
  { name: 'LLMG Megiddo', lat: 32.5972, lon: 35.2347, altFt: 200, runways: [91, 271] },
  { name: 'LLIB Rosh Pina', lat: 32.9808, lon: 35.5719, altFt: 884, runways: [150, 330] },
  { name: 'LLBS Beersheba', lat: 31.2869, lon: 34.7228, altFt: 656, runways: [139, 319] },
  { name: 'LLEY Ein Yahav', lat: 30.6217, lon: 35.2031, altFt: -164, runways: [11, 191] },
  { name: 'LLER Ramon', lat: 29.7272, lon: 35.0142, altFt: 288, runways: [14, 194] },
];

export const DEFAULT_ROUTE: Waypoint[] = [
  AIRPORTS[0],
  { name: 'Netanya', lat: 32.33, lon: 34.845, altFt: 1500 },
  { name: 'Caesarea', lat: 32.5, lon: 34.89, altFt: 1500 },
  AIRPORTS[1],
];

/**
 * Determines whether a waypoint represents an airport or airfield.
 */
export function isAirportWaypoint(wp: Waypoint): boolean {
  if (wp.runways && wp.runways.length > 0) return true;
  const nameTrimmed = (wp.name || '').trim().toUpperCase();
  if (/^LL[A-Z0-9]{2}(\s|$)/.test(nameTrimmed)) return true;
  return AIRPORTS.some((a) => {
    const icao = a.name.split(' ')[0].toUpperCase();
    return (
      nameTrimmed === icao ||
      nameTrimmed === a.name.toUpperCase() ||
      nameTrimmed.startsWith(icao + ' ')
    );
  });
}

const KEY = 'c172-route';
const VCP_KEY = 'c172-vcp';

export function loadVisualCheckPoints(): VisualCheckPoint[] {
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(VCP_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr
      .filter((v) => v && typeof v.name === 'string' && Number.isFinite(Number(v.lat)) && Number.isFinite(Number(v.lon)))
      .map((v) => ({
        name: String(v.name).slice(0, 100),
        lat: Number(v.lat),
        lon: Number(v.lon),
        ...(typeof v.eta === 'string' && v.eta.trim() ? { eta: v.eta.trim().slice(0, 10) } : {}),
        ...(v.labelPos && Number.isFinite(Number(v.labelPos.lat)) && Number.isFinite(Number(v.labelPos.lon))
          ? { labelPos: { lat: Number(v.labelPos.lat), lon: Number(v.labelPos.lon) } }
          : {}),
        ...(typeof v.labelRotation === 'number' && Number.isFinite(v.labelRotation)
          ? { labelRotation: Math.round(v.labelRotation) }
          : {}),
      }));
  } catch {
    return [];
  }
}

export function saveVisualCheckPoints(vcps: VisualCheckPoint[]): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(VCP_KEY, JSON.stringify(vcps));
  } catch {
    // Ignore storage quota / access errors
  }
}

/** Validates untrusted JSON (file import / localStorage) into waypoints. */
export function parseRoute(text: string): Waypoint[] {
  const arr = JSON.parse(text);
  if (!Array.isArray(arr)) throw new Error('Route file must be a JSON array of waypoints');
  return arr.map((w, i) => {
    const lat = Number(w?.lat), lon = Number(w?.lon), altFt = Number(w?.altFt), groundFt = Number(w?.groundFt);
    if (![lat, lon, altFt].every(Number.isFinite) || Math.abs(lat) > 90 || Math.abs(lon) > 180)
      throw new Error(`Waypoint ${i + 1} needs numeric lat, lon, altFt`);
    const runways = Array.isArray(w?.runways)
      ? w.runways.map(Number).filter((h: number) => Number.isFinite(h) && h >= 0 && h <= 360)
      : undefined;
    const parsePos = (pos: any) => {
      if (!pos || typeof pos !== 'object') return undefined;
      const pLat = Number(pos.lat), pLon = Number(pos.lon ?? pos.lng);
      return Number.isFinite(pLat) && Number.isFinite(pLon) ? { lat: pLat, lon: pLon } : undefined;
    };
    const parseRot = (r: any) => {
      const rot = Number(r);
      return Number.isFinite(rot) ? rot : undefined;
    };
    return {
      name: String(w.name ?? `WP${i + 1}`).slice(0, 40),
      lat, lon, altFt,
      groundFt: Number.isFinite(groundFt) ? groundFt : undefined,
      runways: runways?.length ? runways : undefined,
      dataBoxPos: parsePos(w.dataBoxPos),
      dataBoxRotation: parseRot(w.dataBoxRotation),
      doghousePos: parsePos(w.doghousePos),
      doghouseRotation: parseRot(w.doghouseRotation),
    };
  });
}

/**
 * Reads a route file: either this app's own export (an array of waypoints) or a navigation-plan file
 * ({ waypoints: [{ lat, lng, name }], legAltitudes, defaultAltitude, cruiseSpeed }).
 * In a plan, leg n runs from waypoint n to n+1 (1-based, like its "n_n+1" leg keys) and each waypoint
 * takes the altitude of the leg leading to it; a known departure/arrival airport sits at field elevation.
 */
export function parseRouteFile(text: string): { waypoints: Waypoint[]; cruiseKt?: number } {
  const data = JSON.parse(text);
  if (Array.isArray(data)) return { waypoints: parseRoute(text) };
  if (!Array.isArray(data?.waypoints) || data.waypoints.length < 2)
    throw new Error('Expected a "waypoints" list with at least 2 points');
  const num = (v: unknown) => (v === null || v === undefined || v === '' ? NaN : Number(v));
  const fallback = num(data.defaultAltitude), def = Number.isFinite(fallback) ? fallback : 1500;
  const legAlt = (leg: number) => {
    const v = num(data.legAltitudes?.[leg]);
    return Number.isFinite(v) ? v : def;
  };
  const last = data.waypoints.length - 1;
  const waypoints = data.waypoints.map((w: any, i: number) => {
    const name = String(w?.name ?? `WP${i + 1}`);
    const airport = AIRPORTS.find((a) => a.name.split(' ')[0] === name.trim().toUpperCase());
    const altFt = (i === 0 || i === last) && airport ? airport.altFt : i === 0 ? def : legAlt(i);
    return { name, lat: w?.lat, lon: w?.lng ?? w?.lon, altFt, runways: airport?.runways };
  });
  const cruise = num(data.cruiseSpeed);
  return { waypoints: parseRoute(JSON.stringify(waypoints)), cruiseKt: Number.isFinite(cruise) ? cruise : undefined };
}

export function loadRoute(): Waypoint[] {
  try {
    const s = localStorage.getItem(KEY);
    return s ? parseRoute(s) : [];
  } catch {
    return [];
  }
}

/**
 * Resolves an ICAO airfield/airport code or CVFR reporting point name/id into a Waypoint.
 */
export function resolveCodeToWaypoint(rawCode: string): Waypoint | null {
  const code = rawCode.trim();
  if (!code) return null;
  const upper = code.toUpperCase();

  // 1. Check AIRPORTS (ICAO prefix, full name, or city name)
  const airport = AIRPORTS.find((a) => {
    const icao = a.name.split(' ')[0].toUpperCase();
    const city = a.name.split(' ').slice(1).join(' ').toUpperCase();
    return icao === upper || a.name.toUpperCase() === upper || (city && city === upper);
  });
  if (airport) {
    return {
      name: airport.name,
      lat: airport.lat,
      lon: airport.lon,
      altFt: airport.altFt,
      runways: airport.runways,
    };
  }

  // 2. Check ISRAEL_CVFR_POINTS (by id e.g. 'HADRA', Hebrew name, or description)
  const cvfr = ISRAEL_CVFR_POINTS.find((p) => {
    return (
      p.id.toUpperCase() === upper ||
      p.name === code ||
      p.name.toUpperCase() === upper ||
      (p.description && p.description.toUpperCase() === upper)
    );
  });
  if (cvfr) {
    let altFt = 1500;
    if (cvfr.alt && cvfr.alt.length > 0 && Number.isFinite(cvfr.alt[0]) && cvfr.alt[0] > 0) {
      altFt = cvfr.alt[0];
    } else if (cvfr.altLimits) {
      const match = cvfr.altLimits.match(/\d+/);
      if (match) altFt = Number(match[0]);
    }
    return {
      name: cvfr.id,
      lat: cvfr.lat,
      lon: cvfr.lon,
      altFt,
    };
  }

  return null;
}

export const saveRoute = (wps: Waypoint[]) => localStorage.setItem(KEY, JSON.stringify(wps));

const PLAN_NAME_KEY = 'c172-plan-name';

export function loadPlanName(): string | null {
  try {
    const s = localStorage.getItem(KEY);
    if (!s || s === '[]') return null;
    return localStorage.getItem(PLAN_NAME_KEY) || null;
  } catch {
    return null;
  }
}

export function savePlanName(name: string | null): void {
  try {
    if (name) {
      localStorage.setItem(PLAN_NAME_KEY, name);
    } else {
      localStorage.removeItem(PLAN_NAME_KEY);
    }
  } catch {}
}

const SPEEDS_KEY = 'c172-speeds';
// Sensible C172 limits: cruise between slow flight and max cruise, climb between Vx-ish and cruise-climb.
export const CRUISE_RANGE = [60, 125] as const, CLIMB_RANGE = [55, 90] as const;
const clampKt = (v: unknown, [lo, hi]: readonly [number, number], fallback: number) =>
  v !== "" && v != null && Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Math.round(Number(v)))) : fallback;

export function loadSpeeds(defaults: Speeds): Speeds {
  try {
    const s = JSON.parse(localStorage.getItem(SPEEDS_KEY) ?? '{}');
    return { cruiseKt: clampKt(s.cruiseKt, CRUISE_RANGE, defaults.cruiseKt), climbKt: clampKt(s.climbKt, CLIMB_RANGE, defaults.climbKt) };
  } catch {
    return defaults;
  }
}

export function setSpeed(current: Speeds, key: keyof Speeds, value: string): Speeds {
  const next = { ...current, [key]: clampKt(value, key === 'cruiseKt' ? CRUISE_RANGE : CLIMB_RANGE, current[key]) };
  localStorage.setItem(SPEEDS_KEY, JSON.stringify(next));
  return next;
}

const WIND_KEY = 'c172-wind';
export const WIND_KT_RANGE = [0, 50] as const;

export function loadWind(defaults: Wind): Wind {
  try {
    const w = JSON.parse(localStorage.getItem(WIND_KEY) ?? '{}');
    const dir = Number(w.dirDeg);
    return {
      dirDeg: Number.isFinite(dir) ? ((Math.round(dir) % 360) + 360) % 360 : defaults.dirDeg,
      kt: clampKt(w.kt, WIND_KT_RANGE, defaults.kt),
    };
  } catch {
    return defaults;
  }
}

export function setWind(current: Wind, key: keyof Wind, value: string): Wind {
  const n = Number(value);
  const next = key === 'dirDeg'
    ? { ...current, dirDeg: value !== '' && Number.isFinite(n) ? ((Math.round(n) % 360) + 360) % 360 : current.dirDeg }
    : { ...current, kt: clampKt(value, WIND_KT_RANGE, current.kt) };
  localStorage.setItem(WIND_KEY, JSON.stringify(next));
  return next;
}

const MAG_VAR_KEY = 'c172-mag-var';
export const MAG_VAR_RANGE = [-180, 180] as const;

export function loadMagVar(defaults: number): number {
  try {
    const raw = localStorage.getItem(MAG_VAR_KEY);
    if (raw === null || raw === undefined) return defaults;
    if (raw === '-5') {
      // Migrate old -5 default to new default (5)
      localStorage.setItem(MAG_VAR_KEY, String(defaults));
      return defaults;
    }
    const v = Number(raw);
    return Number.isFinite(v) ? Math.max(MAG_VAR_RANGE[0], Math.min(MAG_VAR_RANGE[1], v)) : defaults;
  } catch {
    return defaults;
  }
}

export function setMagVar(value: string | number, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  const next = Number.isFinite(n) ? Math.max(MAG_VAR_RANGE[0], Math.min(MAG_VAR_RANGE[1], Math.round(n * 10) / 10)) : fallback;
  try {
    localStorage.setItem(MAG_VAR_KEY, String(next));
  } catch {}
  return next;
}
