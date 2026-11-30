import { ComponentFixture, TestBed } from '@angular/core/testing';
import * as L from 'leaflet';
import { PlannerMap } from './planner-map';
import { ISRAEL_CVFR_POINTS, ISRAEL_CVFR_ROUTES } from './cvfr-points';
import { DEFAULT_PLANNER_SETTINGS } from './planner-settings';

describe('PlannerMap', () => {
  let component: PlannerMap;
  let fixture: ComponentFixture<PlannerMap>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PlannerMap],
    }).compileComponents();

    fixture = TestBed.createComponent(PlannerMap);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should have loaded Israel CVFR reporting points dataset', () => {
    expect(ISRAEL_CVFR_POINTS.length).toBeGreaterThan(20);
    const mandatoryPoints = ISRAEL_CVFR_POINTS.filter(p => p.mandatory);
    const optionalPoints = ISRAEL_CVFR_POINTS.filter(p => !p.mandatory);
    const atcChangePoints = ISRAEL_CVFR_POINTS.filter(p => p.atcChange);

    expect(mandatoryPoints.length).toBeGreaterThan(10);
    expect(optionalPoints.length).toBeGreaterThan(5);
    expect(atcChangePoints.length).toBeGreaterThan(5);

    // Verify key points exist
    expect(ISRAEL_CVFR_POINTS.find(p => p.id === 'KNTRY')).toBeDefined();
    expect(ISRAEL_CVFR_POINTS.find(p => p.id === 'HADRA')).toBeDefined();
    expect(ISRAEL_CVFR_POINTS.find(p => p.id === 'AFULA')).toBeDefined();

    // Verify type field logic
    const airports = ['LLBG', 'LLER', 'LLHZ', 'LLHA', 'LLIB'];
    for (const airportId of airports) {
      const pt = ISRAEL_CVFR_POINTS.find(p => p.id === airportId);
      expect(pt?.type).toBe('airport');
    }

    const airfields = ['LLBO', 'LLBS', 'LLEY', 'LLFK', 'LLKS', 'LLMG', 'LLMR', 'LLMZ', 'LLNN', 'LLRS', 'LLSO', 'LLSV'];
    for (const airfieldId of airfields) {
      const pt = ISRAEL_CVFR_POINTS.find(p => p.id === airfieldId);
      expect(pt?.type).toBe('airfield');
    }

    const nonLlPoints = ISRAEL_CVFR_POINTS.filter(p => !p.id.startsWith('LL'));
    expect(nonLlPoints.every(p => p.type === '' || p.type === undefined)).toBe(true);

    // Verify alt field
    expect(ISRAEL_CVFR_POINTS.every(p => Array.isArray(p.alt))).toBe(true);
    for (const pt of ISRAEL_CVFR_POINTS) {
      expect(pt.alt.every(a => typeof a === 'number' && a > 0)).toBe(true);
      if (pt.type === 'airport' || pt.type === 'airfield') {
        expect(pt.alt.length).toBe(1);
      } else {
        expect(pt.alt.length).toBe(2);
        expect(pt.alt[0]).toBeLessThanOrEqual(pt.alt[1]);
      }
    }

    // Key airfield/airport circuit altitudes
    expect(ISRAEL_CVFR_POINTS.find(p => p.id === 'LLHZ')?.alt).toEqual([800]);
    expect(ISRAEL_CVFR_POINTS.find(p => p.id === 'LLHA')?.alt).toEqual([1000]);
    expect(ISRAEL_CVFR_POINTS.find(p => p.id === 'LLIB')?.alt).toEqual([1700]);
    expect(ISRAEL_CVFR_POINTS.find(p => p.id === 'LLER')?.alt).toEqual([1500]);
    expect(ISRAEL_CVFR_POINTS.find(p => p.id === 'LLBG')?.alt).toEqual([1200]);

    // Key route points directional separation altitudes
    expect(ISRAEL_CVFR_POINTS.find(p => p.id === 'HADRA')?.alt).toEqual([1500, 2000]);
    expect(ISRAEL_CVFR_POINTS.find(p => p.id === 'AFULA')?.alt).toEqual([2500, 3000]);
  });

  it('should have loaded Israel CVFR routes dataset', () => {
    expect(ISRAEL_CVFR_ROUTES.length).toBeGreaterThan(50);
    const first = ISRAEL_CVFR_ROUTES[0];
    expect(first.from).toBeDefined();
    expect(first.to).toBeDefined();
    expect(first.path.length).toBeGreaterThanOrEqual(2);

    const oneWayRoutes = ISRAEL_CVFR_ROUTES.filter(r => r.oneWay);
    expect(oneWayRoutes.length).toBeGreaterThan(0);
  });

  it('should render compact, draggable aviation navigation doghouses without labels and with dashed leader lines', () => {
    const waypoints = [
      { name: 'LLHZ', lat: 32.18, lon: 34.83, altFt: 800 },
      { name: 'HADRA', lat: 32.44, lon: 34.91, altFt: 2000 },
      { name: 'LLHA', lat: 32.81, lon: 35.04, altFt: 1000 },
    ];

    fixture.componentRef.setInput('waypoints', waypoints);
    fixture.detectChanges();

    // Verify doghouses and leader lines rendered in doghouseLayerGroup
    const doghouseLayerGroup = (component as any).doghouseLayerGroup as L.LayerGroup;
    expect(doghouseLayerGroup).toBeDefined();

    const layers = doghouseLayerGroup.getLayers();
    const markers = layers.filter(l => l instanceof L.Marker) as L.Marker[];
    const lines = layers.filter(l => l instanceof L.Polyline) as L.Polyline[];

    expect(markers.length).toBe(2); // 3 waypoints = 2 legs = 2 doghouses
    expect(lines.length).toBe(2);   // 2 leader lines connecting legs to doghouses

    // Check leader line options: fixed dashed, 1px, black, hidden by default
    expect(lines[0].options.dashArray).toBe('4, 4');
    expect(lines[0].options.weight).toBe(1);
    expect(lines[0].options.color).toBe('#000000');
    expect(lines[0].options.opacity).toBe(0);

    // Check first doghouse marker is draggable and shows leader line while dragging
    const firstMarker = markers[0];
    expect(firstMarker.options.draggable).toBe(true);
    firstMarker.fire('dragstart');
    expect(lines[0].options.opacity).toBeGreaterThan(0);
    firstMarker.fire('dragend');
    expect(lines[0].options.opacity).toBe(0);

    const icon = firstMarker.options.icon as L.DivIcon;
    const html = icon.options.html as string;

    // Verify compact size at 100% (42x54)
    expect(html).toContain('width="42"');
    expect(html).toContain('height="54"');

    // Verify labels are removed
    expect(html).not.toContain('>HDG<');
    expect(html).not.toContain('>ALT<');
    expect(html).not.toContain('>DIST<');
    expect(html).not.toContain('>ETE<');
    expect(html).not.toContain('LEG 1');

    // Verify Heading has no leading zero and includes degree symbol (with 5° MagVar: 15° True - 5 = 10° Magnetic)
    expect(html).toContain('10°');
    expect(html).not.toContain('010°');

    // Verify Altitude without ALT label (from leg starting endpoint: 800 ft)
    expect(html).toContain("800'");

    // Verify Distance without DIST label
    expect(html).toContain('NM');

    // Verify orange rotation handle in bottom right corner
    expect(html).toContain('nav-doghouse-rotate-handle');
    // Verify doghouse row order (ETE, Altitude, Distance) without NM suffix and black text fill
    const eteIdx = html.indexOf('y="19.5"');
    const altIdx = html.indexOf('y="30.5"');
    const distIdx = html.indexOf('y="41"');
    expect(eteIdx).toBeGreaterThan(-1);
    expect(altIdx).toBeGreaterThan(eteIdx);
    expect(distIdx).toBeGreaterThan(altIdx);
    expect(html).toContain('y="19.5" text-anchor="middle" fill="#000000"');
    expect(html).toContain('y="30.5" text-anchor="middle" fill="#000000"');
    expect(html).toContain('y="41" text-anchor="middle" fill="#000000"');
    expect(html.slice(altIdx, distIdx)).toContain("800'");
    expect(html.slice(distIdx)).not.toContain('NM');
    expect(html).toContain('fill="#f97316"');
    expect(html).toContain('cx="32"');
    expect(html).toContain('cy="41.5"');
    // Default rotation aligns parallel with leg 1 heading (~15° True)
    expect(html).toContain('transform: rotate(15deg);');
  });

  it('should render draggable waypoint databoxes with ETE, dashed leader lines, and rotation handles for non-airports', () => {
    const waypoints = [
      { name: 'LLHZ', lat: 32.18, lon: 34.83, altFt: 800 },
      { name: 'HADRA', lat: 32.44, lon: 34.91, altFt: 2000 },
      { name: 'LLHA', lat: 32.81, lon: 35.04, altFt: 1000 },
    ];

    fixture.componentRef.setInput('waypoints', waypoints);
    fixture.detectChanges();

    const wpDataBoxLayerGroup = (component as any).wpDataBoxLayerGroup as L.LayerGroup;
    expect(wpDataBoxLayerGroup).toBeDefined();

    const layers = wpDataBoxLayerGroup.getLayers();
    const markers = layers.filter(l => l instanceof L.Marker) as L.Marker[];
    const lines = layers.filter(l => l instanceof L.Polyline) as L.Polyline[];

    // LLHZ and LLHA are airports, so only HADRA gets a databox marker and leader line
    expect(markers.length).toBe(1);
    expect(lines.length).toBe(1);

    // Leader lines have fixed dashed, 1px, black styling, hidden by default
    expect(lines[0].options.dashArray).toBe('4, 4');
    expect(lines[0].options.weight).toBe(1);
    expect(lines[0].options.color).toBe('#000000');
    expect(lines[0].options.opacity).toBe(0);

    // All databox markers must be draggable and show leader line while dragging
    expect(markers.every(m => m.options.draggable === true)).toBe(true);
    markers[0].fire('dragstart');
    expect(lines[0].options.opacity).toBeGreaterThan(0);
    markers[0].fire('dragend');
    expect(lines[0].options.opacity).toBe(0);

    // HADRA databox has name, cumulative ETE, white background, bottom-right handle, font-weight: 400
    const hadraIcon = markers[0].options.icon as L.DivIcon;
    const hadraHtml = hadraIcon.options.html as string;
    expect(hadraHtml).toContain('>HADRA</span>');
    expect(hadraHtml).toContain('class="wp-databox-ete"');
    expect(hadraHtml).not.toContain('2000 ft');
    expect(hadraHtml).toContain('background: #ffffff;');
    expect(hadraHtml).toContain('border: 1.5px solid');
    expect(hadraHtml).toContain('color: #0f172a;');
    expect(hadraHtml).toContain('color: #000000;');
    expect(hadraHtml).toContain('font-weight: 400;');
    expect(hadraHtml).toContain('flex-direction: column;');
    expect(hadraHtml).toContain('wp-databox-rotate-handle');
    expect(hadraHtml).toContain('title="Drag to rotate"');
  });

  it('should render waypoint circle marker with radius 30px (diameter 60px) by default and respond to settings', () => {
    const waypoints = [
      { name: 'LLHZ', lat: 32.18, lon: 34.83, altFt: 800 },
    ];
    fixture.componentRef.setInput('waypoints', waypoints);
    fixture.detectChanges();

    const wpMarkers = (component as any).wpMarkers as L.Marker[];
    expect(wpMarkers.length).toBe(1);

    const markerIcon = wpMarkers[0].options.icon as L.DivIcon;
    expect(markerIcon.options.iconSize).toEqual([60, 60]);
    expect(markerIcon.options.iconAnchor).toEqual([30, 30]);
    expect(markerIcon.options.html).toContain('width: 60px; height: 60px;');

    // Test updating setting with custom radius
    fixture.componentRef.setInput('settings', {
      ...component.settings(),
      waypointCircleRadius: 40,
    });
    fixture.detectChanges();

    const updatedMarkers = (component as any).wpMarkers as L.Marker[];
    const updatedIcon = updatedMarkers[0].options.icon as L.DivIcon;
    expect(updatedIcon.options.iconSize).toEqual([80, 80]);
    expect(updatedIcon.options.iconAnchor).toEqual([40, 40]);
    expect(updatedIcon.options.html).toContain('width: 80px; height: 80px;');
  });

  it('should position navigation doghouses on the right side of the leg (~50px) and oriented along the flight track by default', () => {
    const waypoints = [
      { name: 'LLHZ', lat: 32.18, lon: 34.83, altFt: 800 },
      { name: 'HADRA', lat: 32.44, lon: 34.83, altFt: 2000 }, // Due North flight: heading 000
    ];
    fixture.componentRef.setInput('waypoints', waypoints);
    fixture.detectChanges();

    const doghouseLayerGroup = (component as any).doghouseLayerGroup as L.LayerGroup;
    const markers = doghouseLayerGroup.getLayers().filter(l => l instanceof L.Marker) as L.Marker[];
    expect(markers.length).toBe(1);

    const markerPos = markers[0].getLatLng();
    // For flight heading North, the right side is East (higher longitude)
    expect(markerPos.lng).toBeGreaterThan(34.83);
    const htmlNorth = (markers[0].options.icon as L.DivIcon).options.html as string;
    expect(htmlNorth).toContain('transform: rotate(0deg);');

    // Test North-to-South leg:
    const southWaypoints = [
      { name: 'HADRA', lat: 32.44, lon: 34.83, altFt: 2000 },
      { name: 'LLHZ', lat: 32.18, lon: 34.83, altFt: 800 }, // Due South flight: heading 180
    ];
    fixture.componentRef.setInput('waypoints', southWaypoints);
    fixture.detectChanges();

    const southMarkers = doghouseLayerGroup.getLayers().filter(l => l instanceof L.Marker) as L.Marker[];
    const southMarkerPos = southMarkers[0].getLatLng();
    // For flight heading South, the right side relative to flight is West (lower longitude / left on screen)
    expect(southMarkerPos.lng).toBeLessThan(34.83);
    const htmlSouth = (southMarkers[0].options.icon as L.DivIcon).options.html as string;
    // Rotation should be 180deg (upside down)
    expect(htmlSouth).toContain('transform: rotate(180deg);');
  });

  it('should restore saved doghouse and waypoint databox position and rotation', () => {
    const waypoints = [
      {
        name: 'LLHZ',
        lat: 32.18,
        lon: 34.83,
        altFt: 800,
        doghousePos: { lat: 32.31, lon: 34.89 },
        doghouseRotation: 90,
      },
      {
        name: 'HADRA',
        lat: 32.44,
        lon: 34.83,
        altFt: 2000,
        dataBoxPos: { lat: 32.445, lon: 34.835 },
        dataBoxRotation: 45,
      },
    ];

    fixture.componentRef.setInput('waypoints', waypoints);
    fixture.detectChanges();

    const doghouseLayerGroup = (component as any).doghouseLayerGroup as L.LayerGroup;
    const dhMarker = doghouseLayerGroup.getLayers().find(l => l instanceof L.Marker) as L.Marker;
    expect(dhMarker.getLatLng().lat).toBeCloseTo(32.31, 4);
    expect(dhMarker.getLatLng().lng).toBeCloseTo(34.89, 4);
    expect((dhMarker.options.icon as L.DivIcon).options.html).toContain('rotate(90deg)');

    const wpDataBoxLayerGroup = (component as any).wpDataBoxLayerGroup as L.LayerGroup;
    const dbMarkers = wpDataBoxLayerGroup.getLayers().filter(l => l instanceof L.Marker) as L.Marker[];
    expect(dbMarkers.length).toBe(1);
    const firstDbMarker = dbMarkers[0];
    expect(firstDbMarker.getLatLng().lat).toBeCloseTo(32.445, 4);
    expect(firstDbMarker.getLatLng().lng).toBeCloseTo(34.835, 4);
    expect((firstDbMarker.options.icon as L.DivIcon).options.html).toContain('rotate(45deg)');
  });

  it('should emit doghouseChanged and wpDataBoxChanged when positions/rotations change', () => {
    const waypoints = [
      { name: 'LLHZ', lat: 32.18, lon: 34.83, altFt: 800 },
      { name: 'HADRA', lat: 32.44, lon: 34.83, altFt: 2000 },
    ];
    fixture.componentRef.setInput('waypoints', waypoints);
    fixture.detectChanges();

    let emittedDh: any = null;
    component.doghouseChanged.subscribe(e => { emittedDh = e; });

    let emittedDb: any = null;
    component.wpDataBoxChanged.subscribe(e => { emittedDb = e; });

    const doghouseLayerGroup = (component as any).doghouseLayerGroup as L.LayerGroup;
    const dhMarker = doghouseLayerGroup.getLayers().find(l => l instanceof L.Marker) as L.Marker;
    dhMarker.setLatLng([32.32, 34.90]);
    dhMarker.fire('dragend');

    expect(emittedDh).toEqual({
      legIndex: 0,
      lat: 32.32,
      lon: 34.9,
      rotation: 0,
    });

    const wpDataBoxLayerGroup = (component as any).wpDataBoxLayerGroup as L.LayerGroup;
    const dbMarkers = wpDataBoxLayerGroup.getLayers().filter(l => l instanceof L.Marker) as L.Marker[];
    // Only HADRA (index 1) has a databox
    expect(dbMarkers.length).toBe(1);
    const hadraDb = dbMarkers[0];
    hadraDb.setLatLng([32.45, 34.84]);
    hadraDb.fire('dragend');

    expect(emittedDb).toEqual({
      wpIndex: 1,
      lat: 32.45,
      lon: 34.84,
      rotation: 0,
    });
  });

  it('should render minute ticks on legs according to legTickIntervalMin setting', () => {
    fixture.componentRef.setInput('hasActivePlan', true);
    const waypoints = [
      { name: 'LLHZ', lat: 32.18, lon: 34.83, altFt: 1000 },
      { name: 'HADRA', lat: 32.44, lon: 34.83, altFt: 2000 },
    ];
    fixture.componentRef.setInput('waypoints', waypoints);
    fixture.componentRef.setInput('settings', {
      ...DEFAULT_PLANNER_SETTINGS,
      legTickIntervalMin: 1,
    });
    fixture.detectChanges();

    const legTicksLayerGroup = (component as any).legTicksLayerGroup as L.LayerGroup;
    const ticks = legTicksLayerGroup.getLayers().filter(l => l instanceof L.Polyline) as L.Polyline[];
    const tickLabels = legTicksLayerGroup.getLayers().filter(l => l instanceof L.Marker) as L.Marker[];
    expect(ticks.length).toBeGreaterThan(1);
    expect(tickLabels.length).toBe(ticks.length);

    // Odd tick (1 min) is 20px, even tick (2 min) is twice as long (40px)
    const map = (component as any).map as L.Map;
    const lineLenPx = (line: L.Polyline) => {
      const pts = line.getLatLngs() as L.LatLng[];
      const a = map.latLngToLayerPoint(pts[0]);
      const b = map.latLngToLayerPoint(pts[1]);
      return Math.hypot(b.x - a.x, b.y - a.y);
    };
    expect(lineLenPx(ticks[0])).toBeCloseTo(20, 0);
    expect(lineLenPx(ticks[1])).toBeCloseTo(40, 0);
    expect((tickLabels[1].options.icon as L.DivIcon).options.html as string).toContain('>2<');
  });

  it('should position databox to the left of the flight track and doghouse at 25% of leg by default', () => {
    fixture.componentRef.setInput('hasActivePlan', true);
    const waypoints = [
      { name: 'LLHZ', lat: 32.18, lon: 34.83, altFt: 1000 },
      { name: 'HADRA', lat: 32.44, lon: 34.83, altFt: 2000 },
    ];
    fixture.componentRef.setInput('waypoints', waypoints);
    fixture.detectChanges();

    // Flight heading is North (~0 deg)
    // Left side is West (longitude < 34.83)
    const wpDataBoxLayerGroup = (component as any).wpDataBoxLayerGroup as L.LayerGroup;
    const dbMarkers = wpDataBoxLayerGroup.getLayers().filter(l => l instanceof L.Marker) as L.Marker[];
    expect(dbMarkers.length).toBe(1);
    const dbPos = dbMarkers[0].getLatLng();
    expect(dbPos.lng).toBeLessThan(34.83);

    // Doghouse default position should be anchored around 25% of the leg from LLHZ (lat ~ 32.245)
    const doghouseLayerGroup = (component as any).doghouseLayerGroup as L.LayerGroup;
    const dhMarker = doghouseLayerGroup.getLayers().find(l => l instanceof L.Marker) as L.Marker;
    expect(dhMarker).toBeTruthy();
    const dhPos = dhMarker.getLatLng();
    // Midpoint is 32.31; 25% is ~32.245
    expect(dhPos.lat).toBeLessThan(32.30);
    expect(dhPos.lat).toBeGreaterThan(32.20);
  });

  it('should allow dragging databox and doghouse in readOnly mode without emitting events', () => {
    fixture.componentRef.setInput('readOnly', true);
    fixture.componentRef.setInput('hasActivePlan', false);
    const waypoints = [
      { name: 'LLHZ', lat: 32.18, lon: 34.83, altFt: 1000 },
      { name: 'HADRA', lat: 32.44, lon: 34.83, altFt: 2000 },
    ];
    fixture.componentRef.setInput('waypoints', waypoints);
    fixture.detectChanges();

    let emittedDh: any = null;
    component.doghouseChanged.subscribe(e => { emittedDh = e; });
    let emittedDb: any = null;
    component.wpDataBoxChanged.subscribe(e => { emittedDb = e; });

    const doghouseLayerGroup = (component as any).doghouseLayerGroup as L.LayerGroup;
    const dhMarker = doghouseLayerGroup.getLayers().find(l => l instanceof L.Marker) as L.Marker;
    expect(dhMarker).toBeTruthy();
    dhMarker.setLatLng([32.35, 34.90]);
    dhMarker.fire('dragend');
    expect(emittedDh).toBeNull();

    const wpDataBoxLayerGroup = (component as any).wpDataBoxLayerGroup as L.LayerGroup;
    const dbMarkers = wpDataBoxLayerGroup.getLayers().filter(l => l instanceof L.Marker) as L.Marker[];
    expect(dbMarkers.length).toBe(1);
    const dbMarker = dbMarkers[0];
    dbMarker.setLatLng([32.46, 34.80]);
    dbMarker.fire('dragend');
    expect(emittedDb).toBeNull();
  });

  it('should use leg ETE in waypoint databox and allow toggling waypoint name off', () => {
    const waypoints = [
      { name: 'LLHZ', lat: 32.18, lon: 34.83, altFt: 1000 },
      { name: 'WP1', lat: 32.28, lon: 34.83, altFt: 2000 },
      { name: 'WP2', lat: 32.38, lon: 34.83, altFt: 2000 },
    ];
    fixture.componentRef.setInput('waypoints', waypoints);
    fixture.componentRef.setInput('legs', [
      { courseDeg: 0, distanceNm: 6, eteSec: 180 },
      { courseDeg: 0, distanceNm: 6, eteSec: 240 },
    ]);
    fixture.detectChanges();

    const wpDataBoxLayerGroup = (component as any).wpDataBoxLayerGroup as L.LayerGroup;
    const dbMarkers = wpDataBoxLayerGroup.getLayers().filter(l => l instanceof L.Marker) as L.Marker[];
    expect(dbMarkers.length).toBe(2);

    const wp2Html = (dbMarkers[1].options.icon as L.DivIcon).options.html as string;
    expect(wp2Html).toContain('04:00'); // leg 2 ETE (240s), not 07:00 cumulative
    expect(wp2Html).toContain('wp-databox-name');

    fixture.componentRef.setInput('settings', { ...DEFAULT_PLANNER_SETTINGS, waypointShowName: false });
    fixture.detectChanges();
    const updatedMarkers = wpDataBoxLayerGroup.getLayers().filter(l => l instanceof L.Marker) as L.Marker[];
    const updatedHtml = (updatedMarkers[1].options.icon as L.DivIcon).options.html as string;
    expect(updatedHtml).not.toContain('wp-databox-name');
  });

  it('should render Visual Check Points as configurable orange circles with draggable/rotatable ETA labels and toggle placing cursor', () => {
    fixture.componentRef.setInput('visualCheckPoints', [{ name: 'Water Tower', lat: 32.3, lon: 34.9, eta: '02:30' }]);
    fixture.componentRef.setInput('settings', { ...DEFAULT_PLANNER_SETTINGS, vcpCircleRadius: 16, vcpColor: '#f97316' });
    fixture.componentRef.setInput('placingCheckPoint', true);
    fixture.detectChanges();

    const vcpLayerGroup = (component as any).vcpLayerGroup as L.LayerGroup;
    const layers = vcpLayerGroup.getLayers();
    const markers = layers.filter(l => l instanceof L.Marker) as L.Marker[];
    const lines = layers.filter(l => l instanceof L.Polyline) as L.Polyline[];
    expect(markers.length).toBe(2); // circle marker + draggable label marker
    expect(lines.length).toBe(1);   // dashed connector line

    expect(lines[0].options.dashArray).toBe('4, 4');
    expect(lines[0].options.weight).toBe(1);
    expect(lines[0].options.color).toBe('#000000');
    expect(lines[0].options.opacity).toBe(0);

    const circleIcon = markers[0].options.icon as L.DivIcon;
    expect(circleIcon.options.iconSize).toEqual([32, 32]);
    expect(circleIcon.options.html as string).toContain('#f97316');

    const labelIcon = markers[1].options.icon as L.DivIcon;
    expect(labelIcon.options.html as string).toContain('Water Tower');
    expect(labelIcon.options.html as string).toContain('02:30');
    expect(labelIcon.options.html as string).toContain('vcp-label-rotate-handle');

    markers[1].fire('dragstart');
    expect(lines[0].options.opacity).toBeGreaterThan(0);
    markers[1].fire('dragend');
    expect(lines[0].options.opacity).toBe(0);

    const mapContainer = (component as any).map?.getContainer() as HTMLElement;
    expect(mapContainer.classList.contains('vcp-placing-cursor')).toBe(true);
  });

  it('should render resize handle on Visual Check Point circles and not on waypoint circles', () => {
    fixture.componentRef.setInput('waypoints', [
      { name: 'LLHZ', lat: 32.18, lon: 34.83, altFt: 1000 },
      { name: 'LLHA', lat: 32.81, lon: 35.04, altFt: 1000 },
    ]);
    fixture.componentRef.setInput('visualCheckPoints', [{ name: 'Tower', lat: 32.3, lon: 34.9 }]);
    fixture.detectChanges();

    const wpMarkers = (component as any).wpMarkers as L.Marker[];
    expect(wpMarkers.length).toBe(2);
    const wpHtml = (wpMarkers[0].options.icon as L.DivIcon).options.html as string;
    expect(wpHtml).not.toContain('resize-handle');

    const vcpMarkers = ((component as any).vcpLayerGroup as L.LayerGroup)
      .getLayers()
      .filter(l => l instanceof L.Marker) as L.Marker[];
    const vcpHtml = (vcpMarkers[0].options.icon as L.DivIcon).options.html as string;
    expect(vcpHtml).toContain('vcp-circle-resize-handle');
  });

  it('should keep fixed pixel distance for databoxes, doghouses, and VCP labels across zoom levels', () => {
    const waypoints = [
      { name: 'LLHZ', lat: 32.18, lon: 34.83, altFt: 1000 },
      { name: 'WP1', lat: 32.30, lon: 34.83, altFt: 2000 },
    ];
    fixture.componentRef.setInput('waypoints', waypoints);
    fixture.componentRef.setInput('visualCheckPoints', [{ name: 'Tower', lat: 32.25, lon: 34.85 }]);
    fixture.detectChanges();

    const map = (component as any).map as L.Map;
    const dbEntry = (component as any).wpDataBoxEntries[0];
    const dhEntry = (component as any).doghouseEntries[0];
    const vcpEntry = (component as any).vcpEntries[0];

    const pixelDist = (a: L.LatLng, b: L.LatLng) => {
      const p1 = map.latLngToLayerPoint(a);
      const p2 = map.latLngToLayerPoint(b);
      return Math.hypot(p2.x - p1.x, p2.y - p1.y);
    };

    const dbDistBefore = pixelDist(L.latLng(dbEntry.wp.lat, dbEntry.wp.lon), dbEntry.marker.getLatLng());
    const dhDistBefore = pixelDist(dhEntry.anchor, dhEntry.marker.getLatLng());
    const vcpDistBefore = pixelDist(vcpEntry.marker.getLatLng(), vcpEntry.labelMarker.getLatLng());

    map.setZoom(13, { animate: false });
    map.fire('zoomend');

    const dbDistAfter = pixelDist(L.latLng(dbEntry.wp.lat, dbEntry.wp.lon), dbEntry.marker.getLatLng());
    const dhDistAfter = pixelDist(dhEntry.anchor, dhEntry.marker.getLatLng());
    const vcpDistAfter = pixelDist(vcpEntry.marker.getLatLng(), vcpEntry.labelMarker.getLatLng());

    expect(dbDistAfter).toBeCloseTo(dbDistBefore, 0);
    expect(dhDistAfter).toBeCloseTo(dhDistBefore, 0);
    expect(vcpDistAfter).toBeCloseTo(vcpDistBefore, 0);
  });

  it('should render perpendicular midpoint line and 10-degree drift lines on each leg', () => {
    fixture.componentRef.setInput('waypoints', [
      { name: 'LLHZ', lat: 32.18, lon: 34.83, altFt: 1000 },
      { name: 'LLHA', lat: 32.81, lon: 35.04, altFt: 1000 },
    ]);
    fixture.detectChanges();

    const legGuidesLayerGroup = (component as any).legGuidesLayerGroup as L.LayerGroup;
    const guideLines = legGuidesLayerGroup.getLayers().filter(l => l instanceof L.Polyline) as L.Polyline[];
    expect(guideLines.length).toBe(3); // 1 midpoint perpendicular + 2 drift lines

    // Midpoint perpendicular line: 2px dashed black
    expect(guideLines[0].options.color).toBe('#000000');
    expect(guideLines[0].options.weight).toBe(2);
    expect(guideLines[0].options.dashArray).toBe('4, 4');

    // 10-degree drift lines: 2px dashed purple, connecting to opposite ends of the midpoint line
    expect(guideLines[1].options.color).toBe('#9333ea');
    expect(guideLines[1].options.weight).toBe(2);
    expect(guideLines[1].options.dashArray).toBe('4, 4');
    expect(guideLines[2].options.color).toBe('#9333ea');
    expect(guideLines[2].options.weight).toBe(2);
    expect(guideLines[2].options.dashArray).toBe('4, 4');

    const midPts = guideLines[0].getLatLngs() as L.LatLng[];
    const drift1End = (guideLines[1].getLatLngs() as L.LatLng[])[1];
    const drift2End = (guideLines[2].getLatLngs() as L.LatLng[])[1];
    expect(drift1End.lat).toBeCloseTo(midPts[1].lat, 6);
    expect(drift2End.lat).toBeCloseTo(midPts[0].lat, 6);
  });

  it('should lock zoom handlers and hide zoom control when mapFixed is true', () => {
    fixture.componentRef.setInput('mapFixed', true);
    fixture.detectChanges();

    const map = (component as any).map as L.Map;
    expect(map.scrollWheelZoom.enabled()).toBe(false);
    expect(map.doubleClickZoom.enabled()).toBe(false);
    expect(map.touchZoom.enabled()).toBe(false);
    expect(map.boxZoom.enabled()).toBe(false);
    expect((component as any).zoomControl.getContainer().style.display).toBe('none');

    fixture.componentRef.setInput('mapFixed', false);
    fixture.detectChanges();
    expect(map.scrollWheelZoom.enabled()).toBe(true);
    expect((component as any).zoomControl.getContainer().style.display).toBe('');
  });

  it('should preserve orientation when dragging databox, doghouse, and VCP label', () => {
    fixture.componentRef.setInput('hasActivePlan', true);
    fixture.componentRef.setInput('readOnly', false);
    fixture.componentRef.setInput('waypoints', [
      { name: 'LLHZ', lat: 32.18, lon: 34.83, altFt: 1000, doghouseRotation: 42 },
      { name: 'WP1', lat: 32.30, lon: 34.93, altFt: 2000, dataBoxRotation: 28 },
    ]);
    fixture.componentRef.setInput('visualCheckPoints', [
      { name: 'Tower', lat: 32.24, lon: 34.88, labelRotation: 55 },
    ]);
    fixture.detectChanges();

    let emittedDb: any = null;
    component.wpDataBoxChanged.subscribe(e => { emittedDb = e; });
    const dbMarker = ((component as any).wpDataBoxLayerGroup as L.LayerGroup)
      .getLayers()
      .find(l => l instanceof L.Marker) as L.Marker;
    dbMarker.setLatLng([32.31, 34.94]);
    dbMarker.fire('dragend');
    expect(emittedDb?.rotation).toBe(28);

    let emittedDh: any = null;
    component.doghouseChanged.subscribe(e => { emittedDh = e; });
    const dhMarker = ((component as any).doghouseLayerGroup as L.LayerGroup)
      .getLayers()
      .find(l => l instanceof L.Marker) as L.Marker;
    dhMarker.setLatLng([32.25, 34.90]);
    dhMarker.fire('dragend');
    expect(emittedDh?.rotation).toBe(42);

    let emittedVcp: any = null;
    component.checkPointLabelChanged.subscribe(e => { emittedVcp = e; });
    const vcpMarkers = ((component as any).vcpLayerGroup as L.LayerGroup)
      .getLayers()
      .filter(l => l instanceof L.Marker) as L.Marker[];
    vcpMarkers[1].setLatLng([32.25, 34.89]);
    vcpMarkers[1].fire('dragend');
    expect(emittedVcp?.rotation).toBe(55);
  });

  it('should display zoom level and ground altitude in feet in the bottom-right badge', () => {
    fixture.detectChanges();
    const badge = fixture.nativeElement.querySelector('.map-zoom-alt-badge') as HTMLElement | null;
    expect(badge).toBeTruthy();
    expect(badge?.textContent).toContain('Zoom: 10');
    expect(badge?.textContent).toContain('ft AGL');

    const map = (component as any).map as L.Map;
    map.setZoom(14, { animate: false });
    map.fire('zoomend');
    fixture.detectChanges();
    expect(badge?.textContent).toContain('Zoom: 14');

    // Toggle Fix Zoom button: disables mouse zoom while keeping +/- zoom controls visible
    const toggleBtn = badge?.querySelector('.zoom-lock-btn') as HTMLButtonElement | null;
    expect(toggleBtn?.textContent?.trim()).toBe('Freez Zoom');
    toggleBtn?.click();
    fixture.detectChanges();
    expect(toggleBtn?.textContent?.trim()).toBe('Release Zoom');
    expect(map.scrollWheelZoom.enabled()).toBe(false);
    expect(map.doubleClickZoom.enabled()).toBe(false);
    expect((component as any).zoomControl.getContainer().style.display).toBe('');

    toggleBtn?.click();
    fixture.detectChanges();
    expect(toggleBtn?.textContent?.trim()).toBe('Freez Zoom');
    expect(map.scrollWheelZoom.enabled()).toBe(true);
  });

  it('should render Print Mode toolbar and area frame for A4, A3, and Custom Area', () => {
    fixture.componentRef.setInput('printMode', true);
    fixture.detectChanges();

    const toolbar = fixture.nativeElement.querySelector('.print-toolbar') as HTMLElement | null;
    const frame = fixture.nativeElement.querySelector('.print-frame-box') as HTMLElement | null;
    expect(toolbar).toBeTruthy();
    expect(frame).toBeTruthy();

    const select = toolbar?.querySelector('select') as HTMLSelectElement;
    const options = Array.from(select.options).map(o => o.value);
    expect(options).toEqual(['a4-portrait', 'a4-landscape', 'a3-portrait', 'a3-landscape', 'custom']);

    (component as any).setPrintPreset('a3-portrait');
    fixture.detectChanges();
    expect((component as any).printFrame().height).toBeGreaterThan((component as any).printFrame().width);

    (component as any).setPrintPreset('custom');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.print-custom-backdrop')).toBeTruthy();

    vi.spyOn(window, 'print').mockImplementation(() => {});
    (component as any).printFrame.set({ left: 100, top: 50, width: 500, height: 400 });
    (component as any).executePrint();
    fixture.detectChanges();
    expect((component as any).printingNow()).toBe(true);
    expect((component as any).printMapWidth()).toBeGreaterThan(0);
    expect((component as any).printMapHeight()).toBeGreaterThan(0);
    expect((component as any).printScale()).toBeGreaterThan(0);
    expect(document.getElementById('dynamic-print-page-style')?.textContent).toContain('margin: 0;');
    const scaleBar = fixture.nativeElement.querySelector('.print-nm-scale-bar') as HTMLElement | null;
    expect(scaleBar).toBeTruthy();
    expect(scaleBar?.textContent).toContain('NM');
    expect((component as any).printScaleBarPx()).toBeGreaterThan(0);
    const tickSpans = scaleBar?.querySelectorAll('.print-nm-scale-graphic span') ?? [];
    expect(tickSpans.length).toBe((component as any).printScaleBarNm());
  });

  it('should use reduced wheel zoom sensitivity and suppress scroll zoom briefly after panning', () => {
    const map = (component as any).map as L.Map;
    expect(map.options.zoomSnap).toBe(0.25);
    expect(map.options.zoomDelta).toBe(0.25);
    expect(map.options.wheelPxPerZoomLevel).toBeGreaterThanOrEqual(180);
    expect(map.options.wheelDebounceTime).toBeGreaterThanOrEqual(100);

    expect(map.scrollWheelZoom.enabled()).toBe(true);
    map.fire('dragstart');
    expect(map.scrollWheelZoom.enabled()).toBe(false);
    map.fire('dragend');
    expect(map.scrollWheelZoom.enabled()).toBe(false);
  });

  it('should focus the map on a given point and preserve zoom when zoom is locked', () => {
    const map = (component as any).map as L.Map;
    const setViewSpy = vi.spyOn(map, 'setView');

    map.setZoom(8);
    component.focusPoint(32.12, 34.85);
    expect(setViewSpy).toHaveBeenLastCalledWith([32.12, 34.85], 15, expect.objectContaining({ animate: true }));

    (component as any).zoomFixedByBadge.set(true);
    map.setZoom(9);
    component.focusPoint(31.95, 34.77);
    expect(setViewSpy).toHaveBeenLastCalledWith([31.95, 34.77], 9, expect.objectContaining({ animate: true }));
  });

  it('should render ATC Switch labels on waypoints and emit atcSwitchRequested when placing', () => {
    fixture.componentRef.setInput('waypoints', [
      { name: 'LLHZ', lat: 32.18, lon: 34.83, altFt: 800, atcSwitch: { label: 'Tel Aviv Control 121.400' } },
      { name: 'LLHA', lat: 32.81, lon: 35.04, altFt: 1000 },
    ]);
    fixture.componentRef.setInput('placingAtcSwitch', true);
    fixture.detectChanges();

    const atcLayerGroup = (component as any).atcSwitchLayerGroup as L.LayerGroup;
    const markers = atcLayerGroup.getLayers().filter((l) => l instanceof L.Marker) as L.Marker[];
    expect(markers.length).toBe(1);
    const html = (markers[0].options.icon as L.DivIcon).options.html as string;
    expect(html).toContain('Tel Aviv Control 121.400');
    expect(html).toContain('transform: rotate(');
    expect(html).toContain('atc-switch-rotate-handle');

    let requestedIdx = -1;
    component.atcSwitchRequested.subscribe((idx) => { requestedIdx = idx; });
    const wpMarker = (component as any).wpMarkers[1] as L.Marker;
    wpMarker.fire('click', { originalEvent: { stopPropagation: () => {} } });
    expect(requestedIdx).toBe(1);
  });

  it('should open Layers dropdown popup from top-right zoom panel and emit layer changes', () => {
    const layersBtn = fixture.nativeElement.querySelector('.layers-toggle-btn') as HTMLButtonElement | null;
    expect(layersBtn).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.layers-popup')).toBeNull();

    layersBtn!.click();
    fixture.detectChanges();
    const popup = fixture.nativeElement.querySelector('.layers-popup') as HTMLElement | null;
    expect(popup).toBeTruthy();

    let emittedBase = '';
    component.baseLayerChanged.subscribe((b) => { emittedBase = b; });
    const satRadio = popup!.querySelector('input[type="radio"][value="Google Satellite"]') as HTMLInputElement;
    satRadio.click();
    expect(emittedBase).toBe('Google Satellite');

    let emittedOverlay: { key: string; value: boolean } | null = null;
    component.overlayLayerChanged.subscribe((o) => { emittedOverlay = o; });
    const firstCheckbox = popup!.querySelector('input[type="checkbox"]') as HTMLInputElement;
    firstCheckbox.click();
    expect(emittedOverlay).toBeTruthy();
  });

  it('should place ATIS item anywhere on map directly as a rotatable and resizable 2-column ATIS table with connector line', () => {
    fixture.componentRef.setInput('placingAtcSwitch', true);
    fixture.componentRef.setInput('placingAtisMode', true);
    fixture.detectChanges();

    let addedPos: { lat: number; lon: number } | null = null;
    component.atisItemAdded.subscribe((p) => { addedPos = p; });
    const map = (component as any).map as L.Map;
    map.fire('click', { latlng: L.latLng(32.11, 34.81) });
    expect(addedPos).toEqual({ lat: 32.11, lon: 34.81 });

    fixture.componentRef.setInput('atisItems', [
      { label: 'LLBG ATIS Arr 132.50', lat: 32.11, lon: 34.81, width: 180, height: 240 },
    ]);
    fixture.detectChanges();

    const atisLayerGroup = (component as any).atisLayerGroup as L.LayerGroup;
    const markers = atisLayerGroup.getLayers().filter((l) => l instanceof L.Marker) as L.Marker[];
    const polylines = atisLayerGroup.getLayers().filter((l) => l instanceof L.Polyline) as L.Polyline[];
    expect(markers.length).toBe(1); // Directly places ATIS table (no separate ATIS label)
    expect(polylines.length).toBe(1); // Connector line to selected map point

    const tableHtml = (markers[0].options.icon as L.DivIcon).options.html as string;
    expect(tableHtml).toContain('LLBG ATIS Arr 132.50');
    expect(tableHtml).toContain('width: 180px; height: 240px;');
    expect(tableHtml).toContain('atis-table-rotate-handle');
    expect(tableHtml).toContain('atis-table-resize-handle');
    expect(tableHtml).toContain('atis-table-remove-btn');
    expect(tableHtml).not.toContain('atis-expand-btn');
    ['ATIS', 'RWY', 'WIND', 'VIS', 'SKY', 'TEMP', 'DEW', 'QNH', 'RADIO'].forEach((k) => {
      expect(tableHtml).toContain(`<td>${k}</td><td></td>`);
    });
  });
});
