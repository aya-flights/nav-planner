import { AfterViewInit, Component, ElementRef, HostListener, OnDestroy, computed, effect, inject, signal, viewChild } from '@angular/core';
import { SlicePipe } from '@angular/common';
import {
  Cartesian2, Cartesian3, Cartographic, Cesium3DTileset, Color, Entity, HeightReference, ImageryLayer, Ion, JulianDate, LabelStyle,
  Math as CMath, OpenStreetMapImageryProvider, PerspectiveFrustum, ScreenSpaceEventHandler,
  ScreenSpaceEventType, Terrain, UrlTemplateImageryProvider, VerticalOrigin, Viewer, createGooglePhotorealistic3DTileset, createOsmBuildingsAsync, sampleTerrainMostDetailed,
} from 'cesium';
import { egm96ToEllipsoid, ellipsoidToEgm96 } from 'egm96-universal';
import { environment } from '../environments/environment';
import { CockpitPanel, NavInfo } from './cockpit-panel';
import { MovingMap } from './moving-map';
import { PlannerMap } from './planner-map';
import { AuthService } from './auth.service';
import { PlanService } from './plan.service';
import { NavigationPlan } from './plan.model';
import {
  DEFAULT_PLANNER_SETTINGS,
  MapMode,
  PlannerSettings,
  loadPlannerSettings,
  parsePlannerSettings,
  savePlannerSettings,
  DashStyle,
  LayerSettings,
  loadLayerSettings,
  saveLayerSettings,
} from './planner-settings';
import {
  DEFAULT_SPEEDS, DEFAULT_WIND, DEFAULT_MAG_VAR_DEG, FlightState, Speeds, Wind,
  bearing, buildTrajectory, computeCheckPointEta, describeApproach, describeLegs, distanceM, sampleAt,
} from './flight';
import {
  AIRPORTS, AtisSwitchItem, CLIMB_RANGE, CRUISE_RANGE, WIND_KT_RANGE, MAG_VAR_RANGE, VisualCheckPoint, Waypoint,
  loadSpeeds, loadWind, loadMagVar, setMagVar, parseRouteFile, resolveCodeToWaypoint, setSpeed, setWind,
} from './route';
import {
  AtcFrequencyEntry, ISRAEL_AIP_ATC_FREQUENCIES, applyNotamTextUpdates, checkLiveNotamUpdates,
} from './radio-data';

const FT = 3.28084;
const EYE_M = 1.5;
const WAYPOINT_LEAD_S = 80; // flight seconds before arrival that a waypoint appears
const VCP_LEAD_S = 120; // flight seconds (2 minutes) before arrival that a visual checkpoint appears
// Base look direction per view; front pitch is the pilot's sightline over the nose (tall pilot sees more terrain).
const VIEWS = { left: { yaw: -45, pitch: -15 }, front: { yaw: 0, pitch: -8 }, low: { yaw: 0, pitch: -8 }, right: { yaw: 45, pitch: -15 } };
export type View = keyof typeof VIEWS;

export interface PlanTemplate {
  name: string;
  codes: string;
}

export const PLAN_TEMPLATES: PlanTemplate[] = [
  {
    name: 'LLHZ to LLHA',
    codes: 'LLHZ, BAZRA, DEROR, SHARO, ZYAAR, HADRA, FRDIS, BOREN, HOTRM, DAROM, GALIM, LLHA',
  },
  {
    name: 'LLHA to LLHZ',
    codes: 'LLHA, GALIM, DAROM, HOTRM, BOREN, FRDIS, HADRA, ZYAAR, SHARO, DEROR, BAZRA, LLHZ',
  },
  {
    name: 'LLHZ to LLIB',
    codes: 'LLHZ, BAZRA, DEROR, SHARO, ZYAAR, HADRA, EIRON, ZMGID, AFULA, TAVOR, DESHE, AMNON, LLIB',
  },
  {
    name: 'LLIB to LLHZ',
    codes: 'LLIB, AMNON, DESHE, TAVOR, AFULA, ZMGID, EIRON, HADRA, ZYAAR, SHARO, DEROR, BAZRA, LLHZ',
  },
  {
    name: 'LLHZ to LLMG',
    codes: 'LLHZ, BAZRA, DEROR, SHARO, ZYAAR, HADRA, EIRON, ZMGID, LLMG',
  },
  {
    name: 'LLMG to LLHZ',
    codes: 'LLMG, ZMGID, EIRON, HADRA, ZYAAR, SHARO, DEROR, BAZRA, LLHZ',
  },
];

interface TerrainSample { distNm: number; groundFt: number; }
interface StatusMsg { text: string; kind: 'info' | 'error'; }

@Component({
  selector: 'app-root',
  imports: [CockpitPanel, MovingMap, PlannerMap, SlicePipe],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App implements AfterViewInit, OnDestroy {
  private globe = viewChild.required<ElementRef<HTMLDivElement>>('globe');
  private clearDialog = viewChild<ElementRef<HTMLDialogElement>>('clearDialog');
  private saveDialog = viewChild<ElementRef<HTMLDialogElement>>('saveDialog');
  private shareDialog = viewChild<ElementRef<HTMLDialogElement>>('shareDialog');
  private newPlanDialog = viewChild<ElementRef<HTMLDialogElement>>('newPlanDialog');
  private shortcutsPopover = viewChild<ElementRef<HTMLDivElement>>('shortcutsPopover');
  private plannerMap = viewChild(PlannerMap);
  private viewer!: Viewer;

  protected readonly auth = inject(AuthService);
  protected readonly planService = inject(PlanService);

  protected readonly hasToken = !!environment.cesiumToken;
  protected readonly supportsPopover = typeof HTMLElement !== 'undefined' && Object.hasOwn(HTMLElement.prototype, 'popover');
  protected readonly shortcutsOpenFallback = signal(false);
  protected readonly airports = AIRPORTS;
  protected readonly rates = [1, 2, 4, 8, 16];
  protected readonly mode = signal<'plan' | 'fly'>('plan');
  protected readonly panelOpen = signal(true);
  protected readonly mapClickAdd = signal(true);
  protected readonly waypoints = signal<Waypoint[]>([]);
  private readonly history = signal<Waypoint[][]>([]);
  protected readonly canUndo = computed(() => this.history().length > 0);
  protected readonly status = signal<StatusMsg | null>(null);
  protected readonly speeds = signal<Speeds>(loadSpeeds(DEFAULT_SPEEDS));
  protected readonly wind = signal<Wind>(loadWind(DEFAULT_WIND));
  protected readonly magVar = signal<number>(loadMagVar(DEFAULT_MAG_VAR_DEG));
  protected readonly activeTab = signal<'plans' | 'route' | 'radio' | 'info' | 'settings'>('plans');
  protected readonly routeSubTab = signal<'waypoints' | 'legs' | 'vcp'>('waypoints');
  protected readonly plannerSettings = signal<PlannerSettings>(loadPlannerSettings());

  // Plan & Auth state
  protected readonly readOnly = signal<boolean>(false);
  protected readonly activePlan = signal<NavigationPlan | null>(null);
  protected readonly currentLocalPlanName = signal<string | null>(null);
  protected readonly hasActivePlan = computed(() => !!this.activePlan() || !!this.currentLocalPlanName());
  protected readonly userPlans = signal<NavigationPlan[]>([]);
  protected readonly loadingPlans = signal<boolean>(false);
  protected readonly savingPlan = signal<boolean>(false);
  protected readonly planNameInput = signal<string>('');
  protected readonly planDescInput = signal<string>('');
  protected readonly planIsPublic = signal<boolean>(true);
  protected readonly isSaveAs = signal<boolean>(false);
  protected readonly sharePlanId = signal<string>('');
  protected readonly shareCopied = signal<boolean>(false);

  // New Plan modal state
  protected readonly planTemplates = PLAN_TEMPLATES;
  protected readonly selectedTemplate = signal<string>('');
  protected readonly newPlanNameInput = signal<string>('Plan 1');
  protected readonly newPlanCodesInput = signal<string>('');
  protected readonly newPlanError = signal<string | null>(null);
  protected readonly shareUrl = computed(() => {
    const id = this.sharePlanId() || this.activePlan()?.id;
    if (!id || typeof window === 'undefined') return '';
    return `${window.location.origin}${window.location.pathname}?plan=${id}`;
  });

  private planSnapshot: string | null = null;

  private takePlanSnapshot(): string {
    return JSON.stringify({
      name: this.currentLocalPlanName() || '',
      waypoints: (this.waypoints() || []).map((w) => ({
        name: w.name,
        lat: Number(w.lat?.toFixed(5)),
        lon: Number(w.lon?.toFixed(5)),
        altFt: Math.round(w.altFt || 0),
        legAltFt: w.legAltFt !== undefined ? Math.round(w.legAltFt) : undefined,
        dataBoxPos: w.dataBoxPos ? { lat: Number(w.dataBoxPos.lat.toFixed(5)), lon: Number(w.dataBoxPos.lon.toFixed(5)) } : undefined,
        dataBoxRotation: w.dataBoxRotation !== undefined ? Math.round(w.dataBoxRotation) : undefined,
        doghousePos: w.doghousePos ? { lat: Number(w.doghousePos.lat.toFixed(5)), lon: Number(w.doghousePos.lon.toFixed(5)) } : undefined,
        doghouseRotation: w.doghouseRotation !== undefined ? Math.round(w.doghouseRotation) : undefined,
        atcSwitch: w.atcSwitch
          ? {
              label: w.atcSwitch.label,
              pos: w.atcSwitch.pos ? { lat: Number(w.atcSwitch.pos.lat.toFixed(5)), lon: Number(w.atcSwitch.pos.lon.toFixed(5)) } : undefined,
              rotation: w.atcSwitch.rotation !== undefined ? Math.round(w.atcSwitch.rotation) : undefined,
            }
          : undefined,
      })),
      visualCheckPoints: (this.visualCheckPoints() || []).map((v) => ({
        name: v.name,
        lat: Number(v.lat?.toFixed(5)),
        lon: Number(v.lon?.toFixed(5)),
        eta: v.eta || undefined,
        labelPos: v.labelPos ? { lat: Number(v.labelPos.lat.toFixed(5)), lon: Number(v.labelPos.lon.toFixed(5)) } : undefined,
        labelRotation: v.labelRotation !== undefined ? Math.round(v.labelRotation) : undefined,
      })),
      atisItems: (this.atisItems() || []).map((a) => ({
        label: a.label,
        lat: Number(a.lat?.toFixed(5)),
        lon: Number(a.lon?.toFixed(5)),
        pos: a.pos ? { lat: Number(a.pos.lat.toFixed(5)), lon: Number(a.pos.lon.toFixed(5)) } : undefined,
        rotation: a.rotation !== undefined ? Math.round(a.rotation) : undefined,
        width: a.width !== undefined ? Math.round(a.width) : undefined,
        height: a.height !== undefined ? Math.round(a.height) : undefined,
        tablePos: a.tablePos ? { lat: Number(a.tablePos.lat.toFixed(5)), lon: Number(a.tablePos.lon.toFixed(5)) } : undefined,
        tableRotation: a.tableRotation !== undefined ? Math.round(a.tableRotation) : undefined,
      })),
      speeds: this.speeds(),
      wind: this.wind(),
    });
  }

  protected isCurrentPlanDirty(): boolean {
    if (!this.hasActivePlan()) return false;
    if (!this.planSnapshot) return false;
    return this.takePlanSnapshot() !== this.planSnapshot;
  }

  constructor() {
    effect(() => {
      const user = this.auth.currentUser();
      if (user) {
        this.loadUserPlans();
        const current = this.activePlan();
        if (current && current.ownerUid === user.uid) {
          this.readOnly.set(false);
        }
      }
    });
    this.planSnapshot = this.takePlanSnapshot();
  }

  // Layers state
  protected readonly baseLayerOptions = [
    'Google Terrain',
    'Google Satellite',
    'Google Hybrid',
    'Google Maps',
    'Azure Satellite',
    'Azure Hybrid',
    'Azure Road',
    'OpenStreetMap',
  ];
  private readonly initialLayers = loadLayerSettings();
  protected readonly activeBaseLayer = signal<string>(this.initialLayers.activeBaseLayer);
  protected readonly showIsraelCvfrPoints = signal<boolean>(this.initialLayers.showIsraelCvfrPoints);
  protected readonly showIsraelCvfrRoutes = signal<boolean>(this.initialLayers.showIsraelCvfrRoutes);
  protected readonly showNavDoghouses = signal<boolean>(this.initialLayers.showNavDoghouses);
  protected readonly showWaypointDataBoxes = signal<boolean>(this.initialLayers.showWaypointDataBoxes ?? true);
  protected readonly showVisualCheckPoints = signal<boolean>(this.initialLayers.showVisualCheckPoints ?? true);

  protected setBaseLayer(layer: string): void {
    this.activeBaseLayer.set(layer);
    this.saveCurrentLayers();
  }

  protected setOverlayLayer(key: 'showIsraelCvfrPoints' | 'showIsraelCvfrRoutes' | 'showNavDoghouses' | 'showWaypointDataBoxes' | 'showVisualCheckPoints', val: boolean): void {
    this[key].set(val);
    this.saveCurrentLayers();
  }

  private saveCurrentLayers(): void {
    saveLayerSettings({
      activeBaseLayer: this.activeBaseLayer(),
      showIsraelCvfrPoints: this.showIsraelCvfrPoints(),
      showIsraelCvfrRoutes: this.showIsraelCvfrRoutes(),
      showNavDoghouses: this.showNavDoghouses(),
      showWaypointDataBoxes: this.showWaypointDataBoxes(),
      showVisualCheckPoints: this.showVisualCheckPoints(),
    });
  }

  protected readonly mapMode = computed<MapMode>(() => {
    const s = this.plannerSettings();
    return s.mapMode ?? (s.mapClickAdd ? 'draw' : 'pan');
  });

  protected cycleMapMode(): void {
    const current = this.mapMode();
    const next: MapMode = current === 'draw' ? 'pan' : (current === 'pan' ? 'fixed' : 'draw');
    this.placingCheckPoint.set(false);
    const updated: PlannerSettings = {
      ...this.plannerSettings(),
      mapMode: next,
      mapClickAdd: next === 'draw',
    };
    this.plannerSettings.set(updated);
    savePlannerSettings(updated);
    this.mapClickAdd.set(next === 'draw');
  }

  protected updatePlannerSetting<K extends keyof PlannerSettings>(key: K, val: PlannerSettings[K]): void {
    const updated = { ...this.plannerSettings(), [key]: val };
    this.plannerSettings.set(updated);
    savePlannerSettings(updated);
    if (key === 'simulatorView') {
      this.applySimulatorMapMode();
    }
  }

  protected resetSettingsToDefault(): void {
    this.plannerSettings.set({ ...DEFAULT_PLANNER_SETTINGS });
    savePlannerSettings(this.plannerSettings());
    this.applySimulatorMapMode();
  }

  protected readonly cruiseRange = CRUISE_RANGE;
  protected readonly climbRange = CLIMB_RANGE;
  protected readonly windKtRange = WIND_KT_RANGE;
  protected readonly magVarRange = MAG_VAR_RANGE;
  protected readonly trajectory = computed(() => buildTrajectory(this.waypoints(), this.speeds(), this.wind()));
  protected readonly legs = computed(() => describeLegs(this.waypoints(), this.speeds(), this.wind(), this.magVar()));
  protected readonly visualCheckPoints = signal<VisualCheckPoint[]>([]);
  protected readonly atisItems = signal<AtisSwitchItem[]>([]);
  protected readonly placingCheckPoint = signal(false);
  protected readonly placingAtcSwitch = signal(false);
  protected readonly atcFrequencies = signal<AtcFrequencyEntry[]>(ISRAEL_AIP_ATC_FREQUENCIES);
  protected readonly selectedAtcSwitchTarget = signal<string>(`${ISRAEL_AIP_ATC_FREQUENCIES[0].callsign} ${ISRAEL_AIP_ATC_FREQUENCIES[0].frequency}`);
  protected readonly placingAtisMode = computed(() => /\bATIS\b/i.test(this.selectedAtcSwitchTarget()));
  protected readonly notamCheckStatus = signal<string>('AIP baseline loaded');
  protected readonly notamChecking = signal(false);
  protected readonly notamPasteOpen = signal(false);
  protected readonly notamPasteText = signal('');
  protected readonly printMode = signal(false);
  protected readonly approach = computed(() => describeApproach(this.waypoints(), this.wind()));
  protected readonly duration = computed(() => this.trajectory().at(-1)?.t ?? 0);
  protected readonly totalNm = computed(() => {
    const w = this.waypoints();
    return w.slice(1).reduce((s, p, i) => s + distanceM(w[i].lat, w[i].lon, p.lat, p.lon), 0) / 1852;
  });
  protected readonly summary = computed(() => `${this.totalNm().toFixed(1)} NM · ${this.fmt(this.duration())} flight time`);

  private readonly terrainSamples = signal<TerrainSample[]>([]);
  protected readonly profileChart = computed(() => {
    const wps = this.waypoints();
    if (wps.length < 2) return null;
    const total = Math.max(0.1, this.totalNm());
    let cum = 0;
    const wpDists = wps.map((w, i) => {
      if (i > 0) cum += distanceM(wps[i - 1].lat, wps[i - 1].lon, w.lat, w.lon) / 1852;
      return { distNm: cum, altFt: w.altFt, groundFt: w.groundFt ?? 0 };
    });
    const samples = this.terrainSamples().length
      ? this.terrainSamples()
      : wpDists.map((p) => ({ distNm: p.distNm, groundFt: p.groundFt }));
    const minAlt = Math.min(0, ...wpDists.map((p) => p.altFt), ...samples.map((s) => s.groundFt));
    const maxAlt = Math.max(minAlt + 1500, ...wpDists.map((p) => p.altFt), ...samples.map((s) => s.groundFt)) + 200;
    const x = (d: number) => (d / total) * 300;
    const y = (a: number) => 64 - ((a - minAlt) / (maxAlt - minAlt)) * 58;
    const groundAt = (d: number) => {
      let best = samples[0];
      for (const s of samples) if (Math.abs(s.distNm - d) < Math.abs(best.distNm - d)) best = s;
      return best?.groundFt ?? 0;
    };
    const terrainPath = `M0 68 ${samples.map((s) => `L${x(s.distNm).toFixed(1)} ${y(s.groundFt).toFixed(1)}`).join(' ')} L300 68 Z`;
    const segments = wpDists.slice(1).map((p, i) => {
      const a = wpDists[i];
      const low = a.altFt - groundAt(a.distNm) < 1000 || p.altFt - groundAt(p.distNm) < 1000;
      return { x1: x(a.distNm), y1: y(a.altFt), x2: x(p.distNm), y2: y(p.altFt), low };
    });
    const dots = wpDists.map((p) => ({ cx: x(p.distNm), cy: y(p.altFt), low: p.altFt - groundAt(p.distNm) < 1000 }));
    return { terrainPath, segments, dots, minAlt: Math.round(minAlt), maxAlt: Math.round(maxAlt) };
  });

  protected readonly simT = signal(0);
  protected readonly playing = signal(false);
  protected readonly rate = signal(1);
  protected readonly state = signal<FlightState | null>(null);
  protected readonly aglFt = signal<number | null>(null);
  protected readonly terrainWarn = signal(false);
  protected readonly nav = computed<NavInfo>(() => {
    const s = this.state(), wp = s && this.waypoints()[s.next];
    if (!s || !wp) return { name: '-', distNm: 0, eteSec: 0 };
    const m = distanceM(s.lat, s.lon, wp.lat, wp.lon);
    return { name: wp.name, distNm: m / 1852, eteSec: m / (Math.max(1, s.gsKt) * 0.514444) };
  });

  private look = { yaw: 0, pitch: 0, dragging: false };
  protected readonly lookOffset = signal(false);
  protected readonly view = signal<View>('front');
  protected readonly windowView = signal<'sim' | 'map'>('sim');

  private prevViewBeforeMap: View = 'front';
  private google3dTileset?: Cesium3DTileset;
  private osmBuildingsTileset?: Cesium3DTileset;
  private google2dLayer?: ImageryLayer;
  private azure2dLayer?: ImageryLayer;

  protected toggleWindowView() {
    if (this.windowView() === 'sim') {
      this.prevViewBeforeMap = this.view();
      this.windowView.set('map');
      this.view.set('low');
    } else {
      this.windowView.set('sim');
      this.view.set(this.prevViewBeforeMap || 'front');
      this.applySimulatorMapMode();
    }
  }

  private applySimulatorMapMode() {
    const v = this.viewer;
    if (!v) return;
    const simView = this.plannerSettings().simulatorView ?? 'azure';
    const isGlobeMode = simView === '2d' || simView === 'azure';
    if (this.google3dTileset) {
      this.google3dTileset.show = !isGlobeMode;
      v.scene.globe.show = isGlobeMode;
    } else {
      v.scene.globe.show = true;
    }
    if (this.osmBuildingsTileset) {
      this.osmBuildingsTileset.show = isGlobeMode || !this.google3dTileset;
    }
    if (this.google2dLayer) {
      this.google2dLayer.show = simView === '2d';
    }
    if (this.azure2dLayer) {
      this.azure2dLayer.show = simView === 'azure';
    }
  }

  protected setView(v: View) {
    this.view.set(v);
    this.look = { ...this.look, yaw: 0, pitch: 0 };
    this.lookOffset.set(false);
  }
  private lastFrame = performance.now();
  private wpEntities: Entity[] = [];
  private vcpEntities: Entity[] = [];
  private dragWpIdx: number | null = null;
  private dragStartWps: Waypoint[] | null = null;
  private lastWpInteractMs = 0;
  private profileSeq = 0;

  ngAfterViewInit() {
    if (this.hasToken) Ion.defaultAccessToken = environment.cesiumToken;
    const v = (this.viewer = new Viewer(this.globe().nativeElement, {
      terrain: this.hasToken ? Terrain.fromWorldTerrain() : undefined,
      baseLayer: this.hasToken ? undefined : new ImageryLayer(new OpenStreetMapImageryProvider({ url: 'https://tile.openstreetmap.org/', maximumLevel: 19 })),
      baseLayerPicker: false, geocoder: false, homeButton: false, sceneModePicker: false,
      navigationHelpButton: false, animation: false, timeline: false, fullscreenButton: false,
      infoBox: false, selectionIndicator: false,
    }));
    const simView = this.plannerSettings().simulatorView ?? 'azure';
    this.google2dLayer = v.imageryLayers.addImageryProvider(
      new UrlTemplateImageryProvider({
        url: 'https://mt1.google.com/vt/lyrs=s&x={x}&y={y}&z={z}',
        maximumLevel: 20,
      })
    );
    this.google2dLayer.show = simView === '2d';

    const azureKey = (environment as any).azureMapsKey || '';
    if (azureKey) {
      this.azure2dLayer = v.imageryLayers.addImageryProvider(
        new UrlTemplateImageryProvider({
          url: `https://atlas.microsoft.com/map/tile?api-version=2024-04-01&tilesetId=microsoft.imagery&zoom={z}&x={x}&y={y}&subscription-key=${azureKey}`,
          maximumLevel: 19,
        })
      );
      this.azure2dLayer.show = simView === 'azure';
    }

    if (this.hasToken) {
      createGooglePhotorealistic3DTileset()
        .then((tileset) => {
          this.google3dTileset = tileset;
          v.scene.primitives.add(tileset);
          this.applySimulatorMapMode();
        })
        .catch(() => {
          this.applySimulatorMapMode();
        });
      createOsmBuildingsAsync()
        .then((b) => {
          this.osmBuildingsTileset = b;
          v.scene.primitives.add(b);
          this.applySimulatorMapMode();
        })
        .catch(() => {});
    }
    v.scene.globe.enableLighting = true;
    v.scene.globe.depthTestAgainstTerrain = true;
    v.clock.currentTime = JulianDate.fromDate(new Date(new Date().toDateString() + ' 12:00 GMT+0200'));

    const h = new ScreenSpaceEventHandler(v.scene.canvas);
    h.setInputAction((e: ScreenSpaceEventHandler.PositionedEvent) => this.onClick(e.position), ScreenSpaceEventType.LEFT_CLICK);
    h.setInputAction(() => {
      if (!this.hasActivePlan() || this.readOnly()) return;
      if (this.mode() === 'plan' && this.waypoints().length) {
        this.update(this.waypoints().slice(0, -1));
        this.notify('Removed last waypoint', 'info');
      }
    }, ScreenSpaceEventType.RIGHT_CLICK);
    h.setInputAction((e: ScreenSpaceEventHandler.PositionedEvent) => this.onLeftDown(e.position), ScreenSpaceEventType.LEFT_DOWN);
    h.setInputAction(() => this.onLeftUp(), ScreenSpaceEventType.LEFT_UP);
    h.setInputAction((e: ScreenSpaceEventHandler.MotionEvent) => this.onMouseMove(e), ScreenSpaceEventType.MOUSE_MOVE);

    const attachOutside = (d?: HTMLDialogElement) => {
      if (d && !('closedBy' in HTMLDialogElement.prototype)) {
        let pressedOutside = false;
        const outside = (e: PointerEvent) => {
          const r = d.getBoundingClientRect();
          return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
        };
        d.addEventListener('pointerdown', (e) => { pressedOutside = outside(e); });
        d.addEventListener('pointerup', (e) => { if (pressedOutside && outside(e)) d.close(); });
      }
    };

    attachOutside(this.clearDialog()?.nativeElement);
    attachOutside(this.saveDialog()?.nativeElement);
    attachOutside(this.shareDialog()?.nativeElement);

    v.scene.preRender.addEventListener(() => this.frame());
    this.draw();
    this.refreshTerrainProfile();
    this.overview();

    // Check for shared plan in URL query params (?plan=<id>)
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const planId = params.get('plan');
      if (planId) {
        this.loadPlanFromUrl(planId);
      }
    }
  }

  ngOnDestroy() {
    this.viewer?.destroy();
  }

  protected onWaypointAdded(wp: Waypoint) {
    if (!this.hasActivePlan() || this.readOnly()) return;
    this.update([...this.waypoints(), wp]);
  }

  protected onPlannerWpMoved(evt: { index: number; lat: number; lon: number }) {
    if (this.readOnly() || !this.hasActivePlan()) return;
    const wps = [...this.waypoints()];
    if (!wps[evt.index]) return;
    this.pushHistory(this.waypoints());
    wps[evt.index] = { ...wps[evt.index], lat: evt.lat, lon: evt.lon };
    this.update(wps);
  }

  protected onDoghouseChanged(evt: { legIndex: number; lat: number; lon: number; rotation: number }) {
    if (this.readOnly() || !this.hasActivePlan()) return;
    const wps = [...this.waypoints()];
    if (!wps[evt.legIndex]) return;
    this.pushHistory(this.waypoints());
    wps[evt.legIndex] = {
      ...wps[evt.legIndex],
      doghousePos: { lat: evt.lat, lon: evt.lon },
      doghouseRotation: evt.rotation,
    };
    this.update(wps);
  }

  protected onWpDataBoxChanged(evt: { wpIndex: number; lat: number; lon: number; rotation: number }) {
    if (this.readOnly() || !this.hasActivePlan()) return;
    const wps = [...this.waypoints()];
    if (!wps[evt.wpIndex]) return;
    this.pushHistory(this.waypoints());
    wps[evt.wpIndex] = {
      ...wps[evt.wpIndex],
      dataBoxPos: { lat: evt.lat, lon: evt.lon },
      dataBoxRotation: evt.rotation,
    };
    this.update(wps);
  }

  private pickGround(pos: Cartesian2) {
    const ray = this.viewer.camera.getPickRay(pos);
    const p = ray && this.viewer.scene.globe.pick(ray, this.viewer.scene);
    if (!p) return null;
    const c = Cartographic.fromCartesian(p);
    const lat = CMath.toDegrees(c.latitude), lon = CMath.toDegrees(c.longitude);
    const groundFt = Math.round(ellipsoidToEgm96(lat, lon, c.height) * FT);
    return { lat, lon, groundFt };
  }

  private onLeftDown(pos: Cartesian2) {
    if (this.mode() === 'fly') {
      this.look.dragging = true;
      return;
    }
    if (this.readOnly() || !this.hasActivePlan()) return;
    const picked = this.viewer.scene.pick(pos);
    const idx = picked?.id ? this.wpEntities.indexOf(picked.id) : -1;
    if (idx >= 0) {
      this.dragWpIdx = idx;
      this.dragStartWps = this.waypoints();
      this.viewer.scene.screenSpaceCameraController.enableInputs = false;
    }
  }

  private onLeftUp() {
    if (this.mode() === 'fly') {
      this.look.dragging = false;
      return;
    }
    if (this.dragWpIdx !== null) {
      this.viewer.scene.screenSpaceCameraController.enableInputs = true;
      this.lastWpInteractMs = performance.now();
      if (this.dragStartWps && this.dragStartWps !== this.waypoints()) {
        this.pushHistory(this.dragStartWps);
        this.refreshTerrainProfile();
      }
      this.dragWpIdx = null;
      this.dragStartWps = null;
    }
  }

  private onMouseMove(e: ScreenSpaceEventHandler.MotionEvent) {
    if (this.mode() === 'fly') {
      if (!this.look.dragging) return;
      this.look.yaw = Math.max(-150, Math.min(150, this.look.yaw + (e.endPosition.x - e.startPosition.x) * 0.15));
      this.look.pitch = Math.max(-60, Math.min(60, this.look.pitch - (e.endPosition.y - e.startPosition.y) * 0.15));
      this.lookOffset.set(Math.abs(this.look.yaw) > 0.5 || Math.abs(this.look.pitch) > 0.5);
      return;
    }
    if (this.readOnly() || this.dragWpIdx === null) return;
    const pt = this.pickGround(e.endPosition);
    if (!pt) return;
    const wps = [...this.waypoints()];
    wps[this.dragWpIdx] = { ...wps[this.dragWpIdx], lat: pt.lat, lon: pt.lon, groundFt: pt.groundFt };
    this.waypoints.set(wps);
    this.draw();
  }

  private onClick(pos: Cartesian2) {
    if (this.readOnly() || !this.hasActivePlan() || this.mode() !== 'plan' || !this.mapClickAdd() || performance.now() - this.lastWpInteractMs < 150) return;
    const picked = this.viewer.scene.pick(pos);
    if (picked?.id && this.wpEntities.includes(picked.id)) return;
    const pt = this.pickGround(pos);
    if (!pt) return;
    const w = this.waypoints();
    const altFt = Math.max(w.at(-1)?.altFt ?? 0, Math.ceil((pt.groundFt + 1000) / 500) * 500);
    this.update([...w, { name: `WP${w.length + 1}`, lat: pt.lat, lon: pt.lon, altFt, groundFt: pt.groundFt }]);
  }

  private frame() {
    const now = performance.now(), dt = Math.min(0.2, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    if (this.mode() !== 'fly') return;
    const traj = this.trajectory();
    if (this.playing()) {
      const t = Math.min(this.duration(), this.simT() + dt * this.rate());
      this.simT.set(t);
      if (t >= this.duration()) this.playing.set(false);
    }
    const s = sampleAt(traj, this.simT());
    this.state.set(s);
    const altM = egm96ToEllipsoid(s.lat, s.lon, s.altFt / FT);
    const ground = this.viewer.scene.globe.getHeight(Cartographic.fromDegrees(s.lon, s.lat));
    this.aglFt.set(ground !== undefined ? Math.round((altM - ground) * FT) : null);
    this.terrainWarn.set(ground !== undefined && altM < ground - 15);
    // In flight, show only the waypoint being flown to, from WAYPOINT_LEAD_S before arrival until it's reached.
    const next = this.waypoints()[s.next];
    const showNext = !!next && distanceM(s.lat, s.lon, next.lat, next.lon) / (Math.max(1, s.gsKt) * 0.514444) <= WAYPOINT_LEAD_S;
    this.wpEntities.forEach((e, i) => {
      const show = i === s.next && showNext;
      if (e.show !== show) e.show = show;
    });
    // In flight, show visual checkpoints from VCP_LEAD_S (2 minutes) before reaching them until passed.
    const vcps = this.visualCheckPoints();
    this.vcpEntities.forEach((e, i) => {
      const vcp = vcps[i];
      const show = !!vcp && this.shouldShowVcpInFlight(s, vcp);
      if (e.show !== show) e.show = show;
    });
    // Looking sideways, aircraft roll shows up as view pitch and aircraft pitch as view roll.
    const yaw = VIEWS[this.view()].yaw + this.look.yaw, y = CMath.toRadians(yaw);
    this.viewer.camera.setView({
      destination: Cartesian3.fromDegrees(s.lon, s.lat, Math.max(altM, (ground ?? -1000) + 1) + EYE_M),
      orientation: {
        heading: CMath.toRadians(s.heading + yaw),
        pitch: CMath.toRadians(s.pitch * Math.cos(y) - s.roll * Math.sin(y) + VIEWS[this.view()].pitch + this.look.pitch),
        roll: CMath.toRadians(s.roll * Math.cos(y) + s.pitch * Math.sin(y)),
      },
    });
  }

  private draw() {
    const v = this.viewer;
    if (!v) return;
    v.entities.removeAll();
    const wps = this.waypoints();
    const pos = wps.map((w) => Cartesian3.fromDegrees(w.lon, w.lat)); // markers and track sit on the terrain
    this.wpEntities = wps.map((w, i) => v.entities.add({
      show: this.mode() === 'plan',
      position: pos[i],
      point: { heightReference: HeightReference.CLAMP_TO_GROUND, pixelSize: 10, color: Color.YELLOW, outlineColor: Color.BLACK, outlineWidth: 2, disableDepthTestDistance: Infinity },
      label: {
        heightReference: HeightReference.CLAMP_TO_GROUND,
        text: this.mode() === 'plan' ? `${i + 1}. ${w.name}\n${w.altFt} ft` : w.name, // index + altitude while planning
        font: '13px sans-serif', style: LabelStyle.FILL_AND_OUTLINE,
        outlineWidth: 3, outlineColor: Color.BLACK, verticalOrigin: VerticalOrigin.BOTTOM,
        pixelOffset: new Cartesian2(0, -12), disableDepthTestDistance: Infinity,
      },
    }));
    this.vcpEntities = this.visualCheckPoints().map((vcp) => v.entities.add({
      show: false,
      position: Cartesian3.fromDegrees(vcp.lon, vcp.lat),
      point: {
        heightReference: HeightReference.CLAMP_TO_GROUND,
        pixelSize: 12,
        color: Color.fromCssColorString('#f97316'),
        outlineColor: Color.BLACK,
        outlineWidth: 2,
        disableDepthTestDistance: Infinity,
      },
      billboard: {
        heightReference: HeightReference.CLAMP_TO_GROUND,
        image: this.buildVcpBillboardSvg(vcp),
        verticalOrigin: VerticalOrigin.BOTTOM,
        pixelOffset: new Cartesian2(0, -10),
        disableDepthTestDistance: Infinity,
      },
    }));
    if (pos.length > 1 && this.mode() === 'plan') { // route lines only while planning
      v.entities.add({ polyline: { positions: pos, width: 2, clampToGround: true, material: Color.YELLOW.withAlpha(0.5) } });
    }
  }

  protected shouldShowVcpInFlight(s: FlightState, vcp: VisualCheckPoint): boolean {
    const distM = distanceM(s.lat, s.lon, vcp.lat, vcp.lon);
    const timeToVcpSec = distM / (Math.max(1, s.gsKt) * 0.514444);
    if (timeToVcpSec > VCP_LEAD_S) return false;
    const brg = bearing(s.lat, s.lon, vcp.lat, vcp.lon);
    const ahead = Math.cos(CMath.toRadians(brg - s.heading)) > 0;
    return ahead || distM < 150;
  }

  protected buildVcpBillboardSvg(vcp: VisualCheckPoint): string {
    const esc = (str: string) => str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const title = vcp.eta ? `${vcp.name} (${vcp.eta})` : vcp.name;
    const boxW = Math.max(72, Math.min(220, title.length * 8 + 20));
    const boxH = 26;
    const arrowH = 18;
    const totalH = boxH + arrowH;
    const cx = boxW / 2;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${boxW}" height="${totalH}" viewBox="0 0 ${boxW} ${totalH}">`
      + `<rect x="1" y="1" width="${boxW - 2}" height="${boxH - 2}" rx="5" fill="#0f172a" fill-opacity="0.9" stroke="#f97316" stroke-width="2"/>`
      + `<text x="${cx}" y="17" text-anchor="middle" fill="#ffffff" font-family="system-ui, -apple-system, sans-serif" font-size="12" font-weight="600">${esc(title)}</text>`
      + `<line x1="${cx}" y1="${boxH}" x2="${cx}" y2="${totalH - 5}" stroke="#f97316" stroke-width="2.5"/>`
      + `<polygon points="${cx - 5},${totalH - 7} ${cx + 5},${totalH - 7} ${cx},${totalH}" fill="#f97316"/>`
      + `</svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }

  private async refreshTerrainProfile() {
    const wps = this.waypoints();
    const seq = ++this.profileSeq;
    if (wps.length < 2) {
      this.terrainSamples.set([]);
      return;
    }
    const pts: { lat: number; lon: number; distNm: number }[] = [];
    let cumNm = 0;
    for (let i = 0; i < wps.length - 1; i++) {
      const a = wps[i], b = wps[i + 1];
      const legNm = distanceM(a.lat, a.lon, b.lat, b.lon) / 1852;
      const steps = Math.max(2, Math.min(12, Math.ceil(legNm / 2)));
      for (let s = 0; s < steps; s++) {
        const f = s / steps;
        pts.push({ lat: a.lat + (b.lat - a.lat) * f, lon: a.lon + (b.lon - a.lon) * f, distNm: cumNm + legNm * f });
      }
      cumNm += legNm;
    }
    const last = wps[wps.length - 1];
    pts.push({ lat: last.lat, lon: last.lon, distNm: cumNm });

    if (!this.hasToken || !this.viewer?.terrainProvider) {
      this.terrainSamples.set(pts.map((p) => ({ distNm: p.distNm, groundFt: 0 })));
      return;
    }
    try {
      const cartos = pts.map((p) => Cartographic.fromDegrees(p.lon, p.lat));
      const updated = await sampleTerrainMostDetailed(this.viewer.terrainProvider, cartos);
      if (seq !== this.profileSeq) return;
      this.terrainSamples.set(updated.map((c, i) => ({
        distNm: pts[i].distNm,
        groundFt: Math.round(ellipsoidToEgm96(pts[i].lat, pts[i].lon, c.height || 0) * FT),
      })));
    } catch {
      if (seq === this.profileSeq) this.terrainSamples.set([]);
    }
  }

  private overview() {
    if (!this.viewer) return;
    (this.viewer.camera.frustum as PerspectiveFrustum).fov = CMath.toRadians(60);
    if (this.waypoints().length > 1) this.viewer.zoomTo(this.viewer.entities);
    else this.viewer.camera.setView({ destination: Cartesian3.fromDegrees(35.0, 31.4, 550000) });
  }

  private pushHistory(prev: Waypoint[]) {
    this.history.update((h) => [...h.slice(-29), prev]);
  }

  private notify(text: string, kind: 'info' | 'error' = 'info') {
    this.status.set({ text, kind });
  }

  protected update(wps: Waypoint[], record = true) {
    if (this.readOnly()) return;
    if (record) this.pushHistory(this.waypoints());
    this.waypoints.set(wps);
    this.draw();
    this.refreshTerrainProfile();
  }

  protected undo() {
    if (this.readOnly() || !this.hasActivePlan()) return;
    const h = this.history();
    if (!h.length) return;
    const prev = h[h.length - 1];
    this.history.set(h.slice(0, -1));
    this.update(prev, false);
    this.notify('Undid last change');
  }

  protected requestClear() {
    if (this.readOnly() || !this.hasActivePlan() || !this.waypoints().length) return;
    this.clearDialog()?.nativeElement.showModal();
  }

  protected onClearDialogClose() {
    if (this.readOnly() || !this.hasActivePlan()) return;
    const dlg = this.clearDialog()?.nativeElement;
    if (!dlg) return;
    const confirmed = dlg.returnValue === 'confirm';
    dlg.returnValue = '';
    if (confirmed) {
      this.visualCheckPoints.set([]);
      this.update([]);
      this.notify('Route cleared');
    }
  }

  protected edit(i: number, key: 'name' | 'altFt', value: string) {
    if (this.readOnly() || !this.hasActivePlan()) return;
    const wps = [...this.waypoints()];
    if (key === 'altFt') {
      const n = Number(value);
      if (!Number.isFinite(n)) return;
      wps[i] = { ...wps[i], altFt: Math.round(n) };
    } else wps[i] = { ...wps[i], name: value.slice(0, 40) };
    this.update(wps);
  }

  protected editSpeed(key: keyof Speeds, input: HTMLInputElement) {
    if (this.readOnly() || !this.hasActivePlan()) return;
    this.speeds.set(setSpeed(this.speeds(), key, input.value));
    input.value = String(this.speeds()[key]); // show the clamped value
  }

  protected editWind(key: keyof Wind, input: HTMLInputElement) {
    if (this.readOnly() || !this.hasActivePlan()) return;
    this.wind.set(setWind(this.wind(), key, input.value));
    input.value = String(this.wind()[key]);
  }

  protected editMagVar(input: HTMLInputElement) {
    if (this.readOnly() || !this.hasActivePlan()) return;
    this.magVar.set(setMagVar(input.value, this.magVar()));
    input.value = String(this.magVar());
  }

  protected remove(i: number) {
    if (this.readOnly() || !this.hasActivePlan()) return;
    this.update(this.waypoints().filter((_, j) => j !== i));
  }

  protected move(i: number, d: number) {
    if (this.readOnly() || !this.hasActivePlan()) return;
    const wps = [...this.waypoints()], j = i + d;
    if (j < 0 || j >= wps.length) return;
    [wps[i], wps[j]] = [wps[j], wps[i]];
    this.update(wps);
  }

  protected insertBetween(i: number) {
    if (this.readOnly() || !this.hasActivePlan()) return;
    const wps = [...this.waypoints()], a = wps[i], b = wps[i + 1];
    if (!a || !b) return;
    const mid: Waypoint = {
      name: `WP${wps.length + 1}`,
      lat: (a.lat + b.lat) / 2,
      lon: (a.lon + b.lon) / 2,
      altFt: Math.round((a.altFt + b.altFt) / 2 / 100) * 100,
    };
    wps.splice(i + 1, 0, mid);
    this.update(wps);
  }

  protected isLow = (w: Waypoint) => w.groundFt !== undefined && w.altFt - w.groundFt < 1000;

  protected exportRoute() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(this.waypoints(), null, 2)], { type: 'application/json' }));
    a.download = 'route.json';
    a.click();
    URL.revokeObjectURL(a.href);
    this.notify('Exported route.json');
  }

  protected async importRoute(input: HTMLInputElement) {
    if (this.readOnly() || !this.hasActivePlan()) return;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      const { waypoints, cruiseKt } = parseRouteFile(await file.text());
      this.visualCheckPoints.set([]);
      this.update(waypoints);
      if (cruiseKt !== undefined) this.speeds.set(setSpeed(this.speeds(), 'cruiseKt', String(cruiseKt)));
      this.overview();
      this.notify(`Imported ${waypoints.length} waypoints from ${file.name}`);
    } catch (e) {
      this.notify(`Could not import route: ${(e as Error).message}`, 'error');
    }
  }

  protected editLegAlt(legIndex: number, val: string) {
    if (this.readOnly()) return;
    const n = +val;
    if (!Number.isFinite(n)) return;
    const clamped = Math.max(0, Math.min(60000, Math.round(n)));
    this.update(this.waypoints().map((w, i) => (i === legIndex ? { ...w, legAltFt: clamped } : w)));
  }

  protected togglePlacingCheckPoint() {
    if (this.readOnly() || !this.hasActivePlan()) return;
    this.placingAtcSwitch.set(false);
    this.placingCheckPoint.update((v) => !v);
  }

  protected togglePlacingAtcSwitch() {
    if (this.readOnly() || !this.hasActivePlan()) return;
    this.placingCheckPoint.set(false);
    this.placingAtcSwitch.update((v) => !v);
  }

  protected onAtcSwitchRequested(wpIndex: number) {
    if (this.readOnly() || !this.hasActivePlan()) return;
    const label = this.selectedAtcSwitchTarget().trim() || 'Tel Aviv Control 121.400';
    const next = this.waypoints().map((w, i) =>
      i === wpIndex ? { ...w, atcSwitch: { ...w.atcSwitch, label } } : w
    );
    this.placingAtcSwitch.set(false);
    this.update(next);
    this.notify(`Added ATC Switch "${label}" on ${next[wpIndex]?.name || 'waypoint'}`);
  }

  protected onAtcSwitchChanged({ wpIndex, lat, lon, rotation }: { wpIndex: number; lat: number; lon: number; rotation: number }) {
    if (this.readOnly() || !this.hasActivePlan()) return;
    const next = this.waypoints().map((w, i) =>
      i === wpIndex && w.atcSwitch
        ? { ...w, atcSwitch: { ...w.atcSwitch, pos: { lat, lon }, rotation } }
        : w
    );
    this.update(next, false);
  }

  protected editAtcSwitchLabel(wpIndex: number, value: string) {
    if (this.readOnly() || !this.hasActivePlan()) return;
    const label = value.trim();
    if (!label) return;
    const next = this.waypoints().map((w, i) =>
      i === wpIndex && w.atcSwitch ? { ...w, atcSwitch: { ...w.atcSwitch, label } } : w
    );
    this.update(next);
  }

  protected removeAtcSwitch(wpIndex: number) {
    if (this.readOnly() || !this.hasActivePlan()) return;
    const next = this.waypoints().map((w, i) => {
      if (i !== wpIndex) return w;
      const { atcSwitch: _removed, ...rest } = w;
      return rest;
    });
    this.update(next);
  }

  protected onAtisItemAdded({ lat, lon }: { lat: number; lon: number }) {
    if (this.readOnly() || !this.hasActivePlan()) return;
    const label = this.selectedAtcSwitchTarget().trim() || 'LLBG ATIS';
    const next: AtisSwitchItem[] = [
      ...this.atisItems(),
      { label, lat, lon },
    ];
    this.atisItems.set(next);
    this.placingAtcSwitch.set(false);
    this.notify(`Added ATIS "${label}"`);
  }

  protected onAtisItemChanged(evt: {
    index: number;
    pos?: { lat: number; lon: number };
    rotation?: number;
    width?: number;
    height?: number;
  }) {
    if (this.readOnly() || !this.hasActivePlan()) return;
    const next = this.atisItems().map((a, i) =>
      i === evt.index
        ? {
            ...a,
            ...(evt.pos !== undefined ? { pos: evt.pos } : {}),
            ...(evt.rotation !== undefined ? { rotation: evt.rotation } : {}),
            ...(evt.width !== undefined ? { width: evt.width } : {}),
            ...(evt.height !== undefined ? { height: evt.height } : {}),
          }
        : a,
    );
    this.atisItems.set(next);
  }

  protected editAtisLabel(index: number, value: string) {
    if (this.readOnly() || !this.hasActivePlan()) return;
    const label = value.trim();
    if (!label) return;
    this.atisItems.set(this.atisItems().map((a, i) => (i === index ? { ...a, label } : a)));
  }

  protected removeAtisItem(index: number) {
    if (this.readOnly() || !this.hasActivePlan()) return;
    this.atisItems.set(this.atisItems().filter((_, i) => i !== index));
  }

  protected async checkNotams() {
    this.notamChecking.set(true);
    try {
      const result = await checkLiveNotamUpdates(ISRAEL_AIP_ATC_FREQUENCIES);
      this.atcFrequencies.set(result.entries);
      this.notamCheckStatus.set(result.statusMessage);
    } finally {
      this.notamChecking.set(false);
    }
  }

  protected applyPastedNotams() {
    const text = this.notamPasteText();
    const updated = applyNotamTextUpdates(ISRAEL_AIP_ATC_FREQUENCIES, text);
    const changed = updated.filter((e) => e.source === 'NOTAM').length;
    this.atcFrequencies.set(updated);
    this.notamCheckStatus.set(
      changed > 0
        ? `NOTAM check: ${changed} frequency update${changed === 1 ? '' : 's'} applied`
        : 'NOTAM check: No frequency changes found in NOTAM text'
    );
  }

  protected onCheckPointAdded(vcp: VisualCheckPoint) {
    if (this.readOnly() || !this.hasActivePlan()) return;
    const eta = computeCheckPointEta(vcp, this.waypoints(), this.speeds().cruiseKt);
    const nextVcp: VisualCheckPoint = eta !== undefined ? { ...vcp, eta } : vcp;
    const next = [...this.visualCheckPoints(), nextVcp];
    this.visualCheckPoints.set(next);
    this.placingCheckPoint.set(false);
    this.notify(`Added visual check point "${nextVcp.name}"`);
  }

  protected onCheckPointMoved({ index, lat, lon }: { index: number; lat: number; lon: number }) {
    if (this.readOnly() || !this.hasActivePlan()) return;
    const eta = computeCheckPointEta({ lat, lon }, this.waypoints(), this.speeds().cruiseKt);
    const next = this.visualCheckPoints().map((v, i) =>
      i === index ? { ...v, lat, lon, ...(eta !== undefined ? { eta } : {}) } : v
    );
    this.visualCheckPoints.set(next);
  }

  protected onCheckPointLabelChanged({ index, lat, lon, rotation }: { index: number; lat: number; lon: number; rotation: number }) {
    if (this.readOnly() || !this.hasActivePlan()) return;
    const next = this.visualCheckPoints().map((v, i) =>
      i === index ? { ...v, labelPos: { lat, lon }, labelRotation: rotation } : v
    );
    this.visualCheckPoints.set(next);
  }

  protected editCheckPoint(index: number, field: 'name' | 'eta', value: string) {
    if (this.readOnly() || !this.hasActivePlan()) return;
    const trimmed = value.trim();
    if (field === 'name' && !trimmed) return;
    const next = this.visualCheckPoints().map((v, i) =>
      i === index ? { ...v, [field]: trimmed || undefined } : v
    );
    this.visualCheckPoints.set(next);
  }

  protected onVcpCircleRadiusChanged(radius: number) {
    this.updatePlannerSetting('vcpCircleRadius', radius);
  }

  protected moveCheckPoint(i: number, d: number) {
    if (this.readOnly() || !this.hasActivePlan()) return;
    const vcps = [...this.visualCheckPoints()], j = i + d;
    if (j < 0 || j >= vcps.length) return;
    [vcps[i], vcps[j]] = [vcps[j], vcps[i]];
    this.visualCheckPoints.set(vcps);
  }

  protected removeCheckPoint(index: number) {
    if (this.readOnly() || !this.hasActivePlan()) return;
    const next = this.visualCheckPoints().filter((_, i) => i !== index);
    this.visualCheckPoints.set(next);
  }

  protected focusMapOnPoint(lat: number, lon: number) {
    this.plannerMap()?.focusPoint(lat, lon);
  }

  protected exportSettings() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(this.plannerSettings(), null, 2)], { type: 'application/json' }));
    a.download = 'nav-planner-settings.json';
    a.click();
    URL.revokeObjectURL(a.href);
    this.notify('Exported nav-planner-settings.json');
  }

  protected async importSettings(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      const next = parsePlannerSettings(await file.text());
      this.plannerSettings.set(next);
      savePlannerSettings(next);
      this.mapClickAdd.set(next.mapClickAdd);
      this.notify(`Imported settings from ${file.name}`);
    } catch (e) {
      this.notify(`Could not import settings: ${(e as Error).message}`, 'error');
    }
  }

  // --- Auth & Cloud Plan Management Methods ---

  protected async login() {
    try {
      await this.auth.loginWithGoogle();
      this.notify('Signed in successfully');
    } catch (err: any) {
      this.notify(`Sign-in failed: ${err?.message || err}`, 'error');
    }
  }

  protected async logout() {
    try {
      await this.auth.logout();
      this.userPlans.set([]);
      if (this.activePlan()) {
        this.readOnly.set(true);
      }
      this.notify('Signed out');
    } catch (err: any) {
      this.notify(`Sign-out failed: ${err?.message || err}`, 'error');
    }
  }

  protected async loadUserPlans() {
    const uid = this.auth.uid();
    if (!uid) return;
    this.loadingPlans.set(true);
    try {
      const plans = await this.planService.listUserPlans(uid);
      this.userPlans.set(plans);
    } catch (err: any) {
      console.error('Failed to load user plans', err);
    } finally {
      this.loadingPlans.set(false);
    }
  }

  protected async loadPlanFromUrl(id: string) {
    this.loadingPlans.set(true);
    try {
      const plan = await this.planService.getPlan(id);
      if (!plan) {
        this.notify('Plan not found or could not be loaded', 'error');
        return;
      }
      this.applyPlan(plan, true);
      this.activeTab.set('route');
      this.notify(`Loaded shared plan: "${plan.name}" (Read-Only)`);
    } catch (err: any) {
      this.notify(`Failed to load plan: ${err?.message || err}`, 'error');
    } finally {
      this.loadingPlans.set(false);
    }
  }

  protected applyPlan(plan: NavigationPlan, forceReadOnly = false) {
    this.activePlan.set(plan);
    this.currentLocalPlanName.set(plan.name);
    const currentUid = this.auth.uid();
    const isOwner = !forceReadOnly && !!currentUid && plan.ownerUid === currentUid;
    this.readOnly.set(!isOwner);
    this.waypoints.set(plan.waypoints);
    const vcps = plan.visualCheckPoints || [];
    this.visualCheckPoints.set(vcps);
    this.atisItems.set(plan.atisItems || []);
    if (plan.speeds) this.speeds.set(plan.speeds);
    if (plan.wind) this.wind.set(plan.wind);
    this.planSnapshot = this.takePlanSnapshot();
    this.draw();
    this.refreshTerrainProfile();
    this.overview();
  }

  protected loadPlan(plan: NavigationPlan) {
    if (this.isCurrentPlanDirty()) {
      const ok = confirm(
        `You have unsaved changes in "${this.currentLocalPlanName()}". Loading "${plan.name}" will discard your changes. Are you sure you want to proceed?`
      );
      if (!ok) return;
    }
    this.applyPlan(plan);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (plan.id) {
        url.searchParams.set('plan', plan.id);
      } else {
        url.searchParams.delete('plan');
      }
      window.history.replaceState({}, '', url.toString());
    }
    this.activeTab.set('route');
    this.notify(`Loaded plan: "${plan.name}"`);
  }

  protected forkPlan() {
    const cur = this.activePlan();
    this.readOnly.set(false);
    this.activePlan.set(null);
    const copyName = cur ? `${cur.name} (Copy)` : 'Local Route';
    this.currentLocalPlanName.set(copyName);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('plan');
      window.history.replaceState({}, '', url.toString());
    }
    this.notify('Plan duplicated locally. You can now edit and save your own copy.');
  }

  protected openNewPlanModal() {
    if (!this.auth.isAuthenticated()) {
      this.notify('Please sign in to add plans', 'info');
      return;
    }
    const count = (this.userPlans().length || 0) + 1;
    this.selectedTemplate.set('');
    this.newPlanNameInput.set(`Plan ${count}`);
    this.newPlanCodesInput.set('');
    this.newPlanError.set(null);
    this.newPlanDialog()?.nativeElement.showModal();
  }

  protected onTemplateSelected(templateName: string) {
    this.selectedTemplate.set(templateName);
    if (!templateName) return;

    const tpl = PLAN_TEMPLATES.find((t) => t.name === templateName);
    if (!tpl) return;

    this.newPlanCodesInput.set(tpl.codes);
    this.newPlanError.set(null);

    const currentName = this.newPlanNameInput().trim();
    // Auto-populate name if it's default 'Plan X' or matches another template name, or is empty
    const isDefaultOrTemplateName =
      !currentName ||
      /^Plan \d+$/i.test(currentName) ||
      PLAN_TEMPLATES.some((t) => t.name === currentName);

    if (isDefaultOrTemplateName) {
      this.newPlanNameInput.set(tpl.name);
    }
  }

  protected closeNewPlanModal() {
    this.newPlanDialog()?.nativeElement.close?.();
  }

  protected createPlanFromCodes() {
    this.newPlanError.set(null);
    const name = this.newPlanNameInput().trim() || 'Plan 1';
    const tokens = this.newPlanCodesInput()
      .split(/[\s,;]+/)
      .map((s) => s.trim().replace(/^[-–—]+|[-–—]+$/g, ''))
      .filter(Boolean);

    const unknownTokens: string[] = [];
    const waypoints: Waypoint[] = [];

    for (const token of tokens) {
      const wp = resolveCodeToWaypoint(token);
      if (wp) {
        waypoints.push(wp);
      } else {
        unknownTokens.push(token);
      }
    }

    if (unknownTokens.length > 0) {
      this.newPlanError.set(`Unrecognized code(s): ${unknownTokens.join(', ')}`);
      return;
    }

    this.currentLocalPlanName.set(name);
    this.planNameInput.set(name);
    this.activePlan.set(null);
    this.readOnly.set(false);

    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('plan');
      window.history.replaceState({}, '', url.toString());
    }

    this.visualCheckPoints.set([]);
    this.atisItems.set([]);
    this.update(waypoints);
    this.planSnapshot = this.takePlanSnapshot();
    this.closeNewPlanModal();
    this.activeTab.set('route');
    this.overview();
    this.notify(`Created plan "${name}" with ${waypoints.length} waypoint${waypoints.length === 1 ? '' : 's'}`);
  }

  protected openSaveModal(asCopy = false) {
    if (!this.auth.isAuthenticated()) {
      this.notify('Please sign in to save plans to your account', 'info');
      this.activeTab.set('plans');
      return;
    }
    this.isSaveAs.set(asCopy);
    const current = this.activePlan();
    if (asCopy || !current) {
      const defaultName = this.waypoints().length > 1
        ? `${this.waypoints()[0].name} to ${this.waypoints()[this.waypoints().length - 1].name}`
        : 'New Flight Plan';
      this.planNameInput.set(current ? `${current.name} (Copy)` : defaultName);
      this.planDescInput.set(current?.description || '');
      this.planIsPublic.set(current?.isPublic ?? true);
    } else {
      this.planNameInput.set(current.name);
      this.planDescInput.set(current.description || '');
      this.planIsPublic.set(current.isPublic);
    }
    this.saveDialog()?.nativeElement.showModal();
  }

  protected closeSaveModal() {
    this.saveDialog()?.nativeElement.close();
  }

  protected async confirmSavePlan() {
    const name = this.planNameInput().trim() || 'Untitled Plan';
    const uid = this.auth.uid();
    if (!uid) return;
    this.savingPlan.set(true);
    try {
      const current = this.activePlan();
      if (!this.isSaveAs() && current && current.ownerUid === uid && current.id) {
        await this.planService.updatePlan(current.id, {
          name,
          description: this.planDescInput().trim(),
          isPublic: this.planIsPublic(),
          speeds: this.speeds(),
          wind: this.wind(),
          waypoints: this.waypoints(),
          visualCheckPoints: this.visualCheckPoints(),
          atisItems: this.atisItems(),
        });
        const updated = await this.planService.getPlan(current.id);
        if (updated) this.activePlan.set(updated);
        this.currentLocalPlanName.set(name);
        this.planSnapshot = this.takePlanSnapshot();
        this.notify(`Plan "${name}" updated successfully`);
      } else {
        const newId = await this.planService.createPlan({
          name,
          description: this.planDescInput().trim(),
          authorName: this.auth.displayName(),
          authorEmail: this.auth.currentUser()?.email || undefined,
          ownerUid: uid,
          isPublic: this.planIsPublic(),
          speeds: this.speeds(),
          wind: this.wind(),
          waypoints: this.waypoints(),
          visualCheckPoints: this.visualCheckPoints(),
          atisItems: this.atisItems(),
        });
        const created = await this.planService.getPlan(newId);
        if (created) this.activePlan.set(created);
        this.currentLocalPlanName.set(name);
        this.readOnly.set(false);
        this.planSnapshot = this.takePlanSnapshot();
        if (typeof window !== 'undefined') {
          const url = new URL(window.location.href);
          url.searchParams.set('plan', newId);
          window.history.replaceState({}, '', url.toString());
        }
        this.notify(`Plan "${name}" created and saved`);
      }
      this.closeSaveModal();
      await this.loadUserPlans();
    } catch (err: any) {
      this.notify(`Failed to save plan: ${err?.message || err}`, 'error');
    } finally {
      this.savingPlan.set(false);
    }
  }

  protected async shareCurrentPlan() {
    if (!this.auth.isAuthenticated()) {
      this.notify('Please sign in to share plans', 'info');
      return;
    }
    if (this.waypoints().length < 2) {
      this.notify('Please add at least 2 waypoints before sharing', 'info');
      return;
    }

    let planId = this.activePlan()?.id;
    if (!planId) {
      try {
        this.savingPlan.set(true);
        const name = this.currentLocalPlanName() || 'Plan 1';
        planId = await this.planService.createPlan({
          name,
          authorName: this.auth.displayName(),
          authorEmail: this.auth.currentUser()?.email || undefined,
          ownerUid: this.auth.uid()!,
          isPublic: true,
          speeds: this.speeds(),
          wind: this.wind(),
          waypoints: this.waypoints(),
          visualCheckPoints: this.visualCheckPoints(),
          atisItems: this.atisItems(),
        });
        const created = await this.planService.getPlan(planId);
        if (created) this.activePlan.set(created);
        this.planSnapshot = this.takePlanSnapshot();
        await this.loadUserPlans();
        if (typeof window !== 'undefined') {
          const url = new URL(window.location.href);
          url.searchParams.set('plan', planId);
          window.history.replaceState({}, '', url.toString());
        }
      } catch (err: any) {
        this.notify(`Failed to save plan before sharing: ${err?.message || err}`, 'error');
        return;
      } finally {
        this.savingPlan.set(false);
      }
    } else if (this.isCurrentPlanDirty()) {
      try {
        this.savingPlan.set(true);
        await this.planService.updatePlan(planId, {
          name: this.currentLocalPlanName() || 'Untitled Plan',
          speeds: this.speeds(),
          wind: this.wind(),
          waypoints: this.waypoints(),
          visualCheckPoints: this.visualCheckPoints(),
          atisItems: this.atisItems(),
        });
        const updated = await this.planService.getPlan(planId);
        if (updated) this.activePlan.set(updated);
        this.planSnapshot = this.takePlanSnapshot();
        await this.loadUserPlans();
      } catch (err: any) {
        this.notify(`Failed to update plan before sharing: ${err?.message || err}`, 'error');
        return;
      } finally {
        this.savingPlan.set(false);
      }
    }

    this.sharePlanId.set(planId);
    this.shareCopied.set(false);
    this.shareDialog()?.nativeElement.showModal();

    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      const url = `${window.location.origin}${window.location.pathname}?plan=${planId}`;
      try {
        await navigator.clipboard.writeText(url);
        this.shareCopied.set(true);
        this.notify('Share link copied to clipboard!');
      } catch {
        // Fallback: dialog shows the URL
      }
    }
  }

  protected clearCurrentPlanFromScreen() {
    this.activePlan.set(null);
    this.currentLocalPlanName.set(null);
    this.planNameInput.set('');
    this.readOnly.set(false);
    this.visualCheckPoints.set([]);
    this.atisItems.set([]);
    this.update([]);
    this.planSnapshot = this.takePlanSnapshot();
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('plan');
      window.history.replaceState({}, '', url.toString());
    }
    if (this.viewer) {
      this.overview();
    }
  }

  protected async removeCurrentPlan() {
    if (!this.auth.isAuthenticated()) {
      this.notify('Please sign in to manage plans', 'info');
      return;
    }
    const cur = this.activePlan();
    const name = cur?.name || this.currentLocalPlanName() || 'Current Plan';
    const isSaved = !!cur?.id;

    if (this.waypoints().length === 0 && !isSaved) {
      this.notify('No active plan on screen to remove', 'info');
      return;
    }

    const confirmMsg = isSaved
      ? `Are you sure you want to remove plan "${name}"? This will delete it from the cloud store and remove it from the screen.`
      : `Are you sure you want to clear "${name}" from the screen?`;

    if (!confirm(confirmMsg)) return;

    try {
      if (cur?.id) {
        await this.planService.deletePlan(cur.id);
        await this.loadUserPlans();
      }
      this.clearCurrentPlanFromScreen();
      this.notify(`Plan "${name}" removed`);
    } catch (err: any) {
      this.notify(`Failed to remove plan: ${err?.message || err}`, 'error');
    }
  }

  protected openShareModal(plan?: NavigationPlan) {
    const target = plan || this.activePlan();
    if (!target?.id) {
      this.notify('Please save the plan before sharing', 'info');
      return;
    }
    this.sharePlanId.set(target.id);
    this.shareCopied.set(false);
    this.shareDialog()?.nativeElement.showModal();
  }

  protected closeShareModal() {
    this.shareDialog()?.nativeElement.close();
  }

  protected async copyShareUrl() {
    const url = this.shareUrl();
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      this.shareCopied.set(true);
      this.notify('Share link copied to clipboard!');
      setTimeout(() => this.shareCopied.set(false), 3000);
    } catch {
      this.notify('Could not copy link automatically', 'error');
    }
  }

  protected async deletePlan(plan: NavigationPlan) {
    if (!plan.id) return;
    const isCurrent = this.activePlan()?.id === plan.id;
    const confirmMsg = isCurrent
      ? `Are you sure you want to delete plan "${plan.name}"? This will delete it from the store and remove it from the screen.`
      : `Are you sure you want to delete plan "${plan.name}"? This will delete it from the store.`;

    if (!confirm(confirmMsg)) return;

    try {
      await this.planService.deletePlan(plan.id);
      if (isCurrent) {
        this.clearCurrentPlanFromScreen();
      }
      await this.loadUserPlans();
      this.notify(`Plan "${plan.name}" deleted`);
    } catch (err: any) {
      this.notify(`Failed to delete plan: ${err?.message || err}`, 'error');
    }
  }

  protected fly() {
    if (this.trajectory().length < 2) return;
    this.look = { yaw: 0, pitch: 0, dragging: false };
    this.lookOffset.set(false);
    this.view.set('front');
    this.simT.set(0);
    this.state.set(this.trajectory()[0]);
    this.viewer.scene.screenSpaceCameraController.enableInputs = false;
    (this.viewer.camera.frustum as PerspectiveFrustum).fov = CMath.toRadians(80);
    this.mode.set('fly');
    this.draw();
    this.playing.set(true);
  }

  protected plan() {
    this.playing.set(false);
    this.mode.set('plan');
    this.shortcutsOpenFallback.set(false);
    this.draw();
    this.viewer.scene.screenSpaceCameraController.enableInputs = true;
    this.overview();
  }

  protected toggleShortcutsFallback() {
    if (this.supportsPopover) return;
    const next = !this.shortcutsOpenFallback();
    this.shortcutsOpenFallback.set(next);
    this.shortcutsPopover()?.nativeElement.classList.toggle(':popover-open', next);
  }

  protected seek(t: number) {
    this.simT.set(t);
  }

  protected blurSimulatorControl(e: Event) {
    const target = e.target as HTMLElement | null;
    if (!target) return;
    if (target.tagName === 'INPUT' || (e instanceof MouseEvent && e.detail > 0)) {
      target.blur();
    }
  }

  @HostListener('document:keydown', ['$event'])
  onKey(e: KeyboardEvent) {
    const target = e.target as HTMLElement | null;
    const tag = target?.tagName;
    const isRangeInControls = tag === 'INPUT' && (target as HTMLInputElement).type === 'range' && !!target?.closest('.controls');
    if ((tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') && !isRangeInControls) return;
    if (this.mode() === 'plan' && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      this.undo();
      return;
    }
    if (this.mode() !== 'fly') return;
    if (e.key === ' ') { e.preventDefault(); this.playing.update((p) => !p); }
    if (e.key === 'c' || e.key === 'C') this.setView('front');
    if (e.key === 'ArrowLeft') { e.preventDefault(); this.setView(this.view() === 'right' ? 'front' : 'left'); }
    if (e.key === 'ArrowRight') { e.preventDefault(); this.setView(this.view() === 'left' ? 'front' : 'right'); }
    if (e.key === 'Escape') this.plan();
    // Hold ↓ for the low cockpit view; ignore key auto-repeat so the look offset isn't reset every repeat.
    if (e.key === 'ArrowDown') { e.preventDefault(); if (!e.repeat) this.setView('low'); }
  }

  @HostListener('document:keyup', ['$event'])
  onKeyUp(e: KeyboardEvent) {
    if (e.key === 'ArrowDown' && this.mode() === 'fly' && this.view() === 'low') this.setView('front');
  }

  protected fmt(s: number) {
    const m = Math.floor(s / 60);
    return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  }

  protected fmtShort(s: number) {
    const m = Math.round(s / 60);
    return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`;
  }

  protected fmtDeg(d: number) {
    return String(Math.round(d) % 360 || 360).padStart(3, '0');
  }
}
