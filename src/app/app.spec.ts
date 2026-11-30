import { ComponentFixture, TestBed } from '@angular/core/testing';
import { App } from './app';

describe('App Route Planner Drawer & Tabs', () => {
  let fixture: ComponentFixture<App>;
  let app: App;

  beforeEach(async () => {
    // In headless test environment, Cesium Viewer fails without WebGL.
    // Stub ngAfterViewInit so we can test DOM templates, drawer, and tab logic cleanly.
    vi.spyOn(App.prototype, 'ngAfterViewInit').mockImplementation(() => {});

    await TestBed.configureTestingModule({
      imports: [App],
    }).compileComponents();

    fixture = TestBed.createComponent(App);
    app = fixture.componentInstance;
    fixture.detectChanges();
  }, 30000);

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should render the collapsible drawer on the left with Plans, Route, Layers, Info, Settings tabs', () => {
    const el: HTMLElement = fixture.nativeElement;
    const drawer = el.querySelector('.drawer');
    expect(drawer).toBeTruthy();

    const tabs = el.querySelectorAll('.drawer-tabs .tab-btn');
    expect(tabs.length).toBe(5);
    expect(tabs[0].textContent?.trim()).toBe('Plans');
    expect(tabs[1].textContent?.trim()).toBe('Route');
    expect(tabs[2].textContent?.trim()).toBe('Radio');
    expect(tabs[3].textContent?.trim()).toBe('Info');
    expect(tabs[4].textContent?.trim()).toBe('Settings');
  });

  it('should switch between tabs and display corresponding contents', () => {
    const el: HTMLElement = fixture.nativeElement;

    // Default tab is Plans
    expect(el.querySelector('.wp-list')).toBeNull();
    const plansGroupTitles = Array.from(el.querySelectorAll('.group-title')).map(e => e.textContent?.trim());
    expect(plansGroupTitles).toContain('Pilot Account');
    // When logged out, Current Plan and User Plans should be hidden
    expect(plansGroupTitles).not.toContain('Current Plan');
    expect(plansGroupTitles).not.toContain('User Plans');

    // Switch to Route tab without active plan: displays no-plan state, not wp-list
    (app as any).activeTab.set('route');
    fixture.detectChanges();
    expect(el.querySelector('.no-plan-route-state')).toBeTruthy();
    expect(el.querySelector('.wp-list')).toBeNull();

    // With active plan, displays wp-list
    (app as any).currentLocalPlanName.set('Plan 1');
    fixture.detectChanges();
    expect(el.querySelector('.no-plan-route-state')).toBeNull();
    expect(el.querySelector('.wp-list')).toBeTruthy();

    // Switch to Radio tab
    (app as any).activeTab.set('radio');
    fixture.detectChanges();
    expect(el.querySelector('.wp-list')).toBeTruthy();
    const groupTitles = Array.from(el.querySelectorAll('.group-title')).map(e => e.textContent?.trim());
    expect(groupTitles).toContain('ATC Switch Labels');
    expect(groupTitles).toContain('ATC Radio Frequencies');

    // Switch to Info tab
    (app as any).activeTab.set('info');
    fixture.detectChanges();
    const infoDescriptors = Array.from(el.querySelectorAll('.descriptor-label')).map(e => e.textContent?.trim());
    expect(infoDescriptors).toContain('Speed');
    expect(infoDescriptors).toContain('Wind');
    expect(infoDescriptors).toContain('Mag Var');

    const infoSubLabels = Array.from(el.querySelectorAll('.sub-label')).map(e => e.textContent?.trim());
    expect(infoSubLabels).toContain('Cruise');
    expect(infoSubLabels).toContain('Climb');
    expect(infoSubLabels).toContain('Dir');
    expect(infoSubLabels).toContain('Speed');
    expect(infoSubLabels).toContain('Variation');

    expect(el.querySelector('#info-cruise')).toBeTruthy();
    expect(el.querySelector('#info-climb')).toBeTruthy();
    expect(el.querySelector('#info-wind-dir')).toBeTruthy();
    expect(el.querySelector('#info-wind-kt')).toBeTruthy();
    expect(el.querySelector('#info-mag-var')).toBeTruthy();
    expect((app as any).magVar()).toBe(5);

    // Switch to Settings tab
    (app as any).activeTab.set('settings');
    fixture.detectChanges();
    const settingsGroupTitles = Array.from(el.querySelectorAll('.group-title')).map(e => e.textContent?.trim());
    expect(settingsGroupTitles).toEqual(['Leg', 'Leg Info', 'Waypoint', 'Visual Check Point', 'Radio / ATC Switch', 'Simulator']);

    // Map click checkbox and Leg connector row should be removed from Settings
    expect(el.querySelector('#cfg-map-click')).toBeNull();

    // Check descriptors
    const descriptors = Array.from(el.querySelectorAll('.descriptor-label')).map(e => e.textContent?.trim());
    expect(descriptors).toContain('Leg');
    expect(descriptors).toContain('Midpoint line');
    expect(descriptors).toContain('10° drift line');
    expect(descriptors).toContain('Leg Info');
    expect(descriptors).not.toContain('Leg connector');

    // Check compact single-row controls exist for each descriptor row
    const compactRows = el.querySelectorAll('.compact-line-row');
    expect(compactRows.length).toBe(4); // Leg, Midpoint line, 10° drift line, Leg Info
    expect(el.querySelectorAll('.compact-text-row').length).toBe(4); // Leg Info, Waypoint, VCP, ATC Switch text rows

    const tickInput = el.querySelector('#cfg-leg-tick-interval') as HTMLInputElement | null;
    expect(tickInput).toBeTruthy();
    expect(tickInput?.value).toBe('1');

    compactRows.forEach(row => {
      expect(row.querySelector('input[type="color"]')).toBeTruthy();
      const styleSelect = row.querySelector('select.style-select') as HTMLSelectElement | null;
      expect(styleSelect).toBeTruthy();
      const optionTexts = Array.from(styleSelect!.options).map(opt => opt.textContent?.trim());
      expect(optionTexts).toEqual(['━━━━━━', '– – – –', '• • • •']);
      expect(row.querySelector('.width-input-group input[type="number"]')).toBeTruthy();
    });

    const textRows = el.querySelectorAll('.compact-text-row');
    textRows.forEach(row => {
      expect(row.querySelector('input[type="color"]')).toBeTruthy();
      const weightSelect = row.querySelector('select.text-weight-select') as HTMLSelectElement | null;
      expect(weightSelect).toBeTruthy();
      expect(Array.from(weightSelect!.options).map(opt => opt.value)).toEqual(['normal', 'semibold', 'bold']);
      expect(row.querySelector('.width-input-group input[type="number"]')).toBeTruthy();
    });

    const settingsLabels = Array.from(el.querySelectorAll('label')).map(e => e.textContent?.trim());
    expect(settingsLabels).toContain('Frame color');
    expect(settingsLabels).toContain('Opacity');

    // Verify opacity controls are in percentage (0-100) with '%' unit label
    const doghouseOpacityInput = el.querySelector('#cfg-doghouse-opacity') as HTMLInputElement;
    expect(doghouseOpacityInput).toBeTruthy();
    expect(doghouseOpacityInput.getAttribute('min')).toBe('0');
    expect(doghouseOpacityInput.getAttribute('max')).toBe('100');
    expect(doghouseOpacityInput.parentElement?.querySelector('.unit')?.textContent?.trim()).toBe('%');

    const wpOpacityInput = el.querySelector('#cfg-wp-opacity') as HTMLInputElement;
    expect(wpOpacityInput).toBeTruthy();
    expect(wpOpacityInput.getAttribute('min')).toBe('0');
    expect(wpOpacityInput.getAttribute('max')).toBe('100');
    expect(wpOpacityInput.parentElement?.querySelector('.unit')?.textContent?.trim()).toBe('%');
  });

  it('should display updated base map names and Waypoint Data Box overlay in top-right Layers popup', () => {
    const el: HTMLElement = fixture.nativeElement;
    const layersBtn = el.querySelector('.layers-toggle-btn') as HTMLButtonElement | null;
    expect(layersBtn).toBeTruthy();
    layersBtn!.click();
    fixture.detectChanges();

    const radioLabels = Array.from(el.querySelectorAll('.layers-popup input[type="radio"] + span')).map(e => e.textContent?.trim());
    expect(radioLabels).toEqual([
      'Google Terrain',
      'Google Satellite',
      'Google Hybrid',
      'Google Maps',
      'Azure Satellite',
      'Azure Hybrid',
      'Azure Road',
      'OpenStreetMap'
    ]);

    // Default for Israel CVFR Routes should be false
    expect((app as any).showIsraelCvfrRoutes()).toBe(false);

    // Default for Waypoint Data Box should be true
    expect((app as any).showWaypointDataBoxes()).toBe(true);

    // Overlays checkboxes
    const checkLabels = Array.from(el.querySelectorAll('.layers-popup input[type="checkbox"] + span')).map(e => e.textContent?.trim());
    expect(checkLabels).toContain('Israel CVFR Points');
    expect(checkLabels).toContain('Israel CVFR Routes');
    expect(checkLabels).toContain('Navigation Doghouses');
    expect(checkLabels).toContain('Waypoint Data Box');
  });

  it('should persist layer selection and overlays in localStorage', () => {
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');

    (app as any).setBaseLayer('Google Satellite');
    expect(setItemSpy).toHaveBeenCalledWith(
      'c172_layers',
      expect.stringContaining('"activeBaseLayer":"Google Satellite"')
    );
    expect(localStorage.getItem('c172_layers')).toContain('"activeBaseLayer":"Google Satellite"');

    (app as any).setOverlayLayer('showIsraelCvfrRoutes', true);
    expect(setItemSpy).toHaveBeenCalledWith(
      'c172_layers',
      expect.stringContaining('"showIsraelCvfrRoutes":true')
    );
    expect(localStorage.getItem('c172_layers')).toContain('"showIsraelCvfrRoutes":true');

    (app as any).setOverlayLayer('showWaypointDataBoxes', false);
    expect(setItemSpy).toHaveBeenCalledWith(
      'c172_layers',
      expect.stringContaining('"showWaypointDataBoxes":false')
    );
    expect(localStorage.getItem('c172_layers')).toContain('"showWaypointDataBoxes":false');
  });

  it('should have aligned Speed, Wind, and Mag Var rows with matching sub-labels and units in Info tab', () => {
    (app as any).activeTab.set('info');
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    const compactRows = el.querySelectorAll('.config-row.compact-line-row');
    expect(compactRows.length).toBe(3);

    // Speed row
    const speedRow = compactRows[0];
    expect(speedRow.querySelector('.descriptor-label')?.textContent?.trim()).toBe('Speed');
    const speedSubLabels = Array.from(speedRow.querySelectorAll('.sub-label')).map(e => e.textContent?.trim());
    expect(speedSubLabels).toEqual(['Cruise', 'Climb']);
    const speedUnits = Array.from(speedRow.querySelectorAll('.unit')).map(e => e.textContent?.trim());
    expect(speedUnits).toEqual(['kt', 'kt']);

    // Wind row
    const windRow = compactRows[1];
    expect(windRow.querySelector('.descriptor-label')?.textContent?.trim()).toBe('Wind');
    const windSubLabels = Array.from(windRow.querySelectorAll('.sub-label')).map(e => e.textContent?.trim());
    expect(windSubLabels).toEqual(['Dir', 'Speed']);
    const windUnits = Array.from(windRow.querySelectorAll('.unit')).map(e => e.textContent?.trim());
    expect(windUnits).toEqual(['°', 'kt']);

    // Mag Var row
    const magVarRow = compactRows[2];
    expect(magVarRow.querySelector('.descriptor-label')?.textContent?.trim()).toBe('Mag Var');
    const magVarSubLabels = Array.from(magVarRow.querySelectorAll('.sub-label')).map(e => e.textContent?.trim());
    expect(magVarSubLabels).toEqual(['Variation']);
    const magVarUnits = Array.from(magVarRow.querySelectorAll('.unit')).map(e => e.textContent?.trim());
    expect(magVarUnits).toEqual(['°']);
    const magVarInput = magVarRow.querySelector('input') as HTMLInputElement;
    expect(magVarInput.value).toBe('5');
  });

  it('should have configurable waypoint circle radius (default 30px) in Settings tab', () => {
    (app as any).activeTab.set('settings');
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    const radiusInput = el.querySelector('#cfg-wp-radius') as HTMLInputElement;
    expect(radiusInput).toBeTruthy();
    expect(radiusInput.value).toBe('30');
    expect(radiusInput.parentElement?.querySelector('.unit')?.textContent?.trim()).toBe('px');
  });

  it('should enforce read-only review mode and unlock upon forking', () => {
    (app as any).activePlan.set({
      id: 'shared-1',
      name: 'Shared Route',
      ownerUid: 'other',
      authorName: 'Other',
      isPublic: true,
      createdAt: '',
      updatedAt: '',
      waypoints: [
        { name: 'LLHZ', lat: 32.18, lon: 34.83, altFt: 800 },
        { name: 'LLHA', lat: 32.81, lon: 35.04, altFt: 1000 },
      ],
    });
    (app as any).waypoints.set([
      { name: 'LLHZ', lat: 32.18, lon: 34.83, altFt: 800 },
      { name: 'LLHA', lat: 32.81, lon: 35.04, altFt: 1000 },
    ]);
    (app as any).readOnly.set(true);
    (app as any).activeTab.set('route');
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    // Check read-only banner exists
    const banner = el.querySelector('.read-only-banner');
    expect(banner).toBeTruthy();
    expect(banner?.textContent).toContain('READ ONLY');
    expect(banner?.textContent).toContain('Duplicate to Edit');

    // Waypoint inputs should be disabled
    const firstWpName = el.querySelector('.wp-item input.name') as HTMLInputElement | null;
    expect(firstWpName?.disabled).toBe(true);
    const firstWpAlt = el.querySelector('.wp-item input.alt') as HTMLInputElement | null;
    expect(firstWpAlt?.disabled).toBe(true);

    // Fly route button must NOT be disabled (simulation allowed in review mode)
    const flyBtn = el.querySelector('.mode-bar button.primary') as HTMLButtonElement | null;
    expect(flyBtn?.disabled).toBe(false);

    // Call forkPlan() to unlock for local editing
    (app as any).forkPlan();
    fixture.detectChanges();

    expect((app as any).readOnly()).toBe(false);
    expect(el.querySelector('.read-only-banner')).toBeNull();
    const editableWpName = el.querySelector('.wp-item input.name') as HTMLInputElement | null;
    expect(editableWpName?.disabled).toBe(false);
  });

  it('should not contain airport dropdown or Default button in Route tab', () => {
    (app as any).currentLocalPlanName.set('Plan 1');
    (app as any).activeTab.set('route');
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('select[aria-label="Add airport"]')).toBeNull();
    const buttons = Array.from(el.querySelectorAll('button')).map(b => b.textContent?.trim());
    expect(buttons).not.toContain('Default');
  });

  it('should open New Plan modal and create plan from ICAO and CVFR codes', () => {
    // Authenticate user to show Current Plan section
    (app as any).auth.currentUser.set({ uid: 'pilot1', displayName: 'Test Pilot', email: 'pilot@example.com' });
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    (app as any).activeTab.set('plans');
    fixture.detectChanges();

    // Verify New Plan button exists in Plans tab
    const newPlanBtn = el.querySelector('.btn-new-plan') as HTMLButtonElement;
    expect(newPlanBtn).toBeTruthy();

    // Mock HTMLDialogElement methods
    const dlg = (app as any).newPlanDialog()?.nativeElement;
    if (dlg) {
      dlg.showModal = vi.fn();
      dlg.close = vi.fn();
    }

    // Open New Plan modal
    (app as any).openNewPlanModal();
    expect((app as any).newPlanNameInput()).toBe('Plan 1');
    expect((app as any).newPlanCodesInput()).toBe('');
    expect((app as any).newPlanError()).toBeNull();
    if (dlg) expect(dlg.showModal).toHaveBeenCalled();

    // Test with invalid code
    (app as any).newPlanCodesInput.set('LLHZ UNKNOWN_XYZ');
    (app as any).createPlanFromCodes();
    expect((app as any).newPlanError()).toContain('Unrecognized code(s): UNKNOWN_XYZ');

    // Test with valid codes: LLHZ (airport), HADRA (reporting point), LLHA (airport)
    (app as any).newPlanNameInput.set('Coastal Flight');
    (app as any).newPlanCodesInput.set('LLHZ HADRA LLHA');
    (app as any).createPlanFromCodes();

    expect((app as any).newPlanError()).toBeNull();
    expect((app as any).currentLocalPlanName()).toBe('Coastal Flight');
    expect((app as any).activeTab()).toBe('route');
    expect((app as any).waypoints().length).toBe(3);
    expect((app as any).waypoints()[0].name).toBe('LLHZ Herzliya');
    expect((app as any).waypoints()[1].name).toBe('HADRA');
    expect((app as any).waypoints()[2].name).toBe('LLHA Haifa');
    if (dlg) expect(dlg.close).toHaveBeenCalled();
  });

  it('should save and update doghouse and waypoint databox annotations', () => {
    (app as any).currentLocalPlanName.set('Test Plan');
    const wps = [
      { name: 'LLHZ', lat: 32.18, lon: 34.83, altFt: 800 },
      { name: 'LLHA', lat: 32.81, lon: 35.04, altFt: 1000 },
    ];
    (app as any).waypoints.set(wps);

    // Change doghouse position and rotation
    (app as any).onDoghouseChanged({
      legIndex: 0,
      lat: 32.5,
      lon: 34.95,
      rotation: 30,
    });

    expect((app as any).waypoints()[0].doghousePos).toEqual({ lat: 32.5, lon: 34.95 });
    expect((app as any).waypoints()[0].doghouseRotation).toBe(30);

    // Change databox position and rotation
    (app as any).onWpDataBoxChanged({
      wpIndex: 1,
      lat: 32.82,
      lon: 35.05,
      rotation: -15,
    });

    expect((app as any).waypoints()[1].dataBoxPos).toEqual({ lat: 32.82, lon: 35.05 });
    expect((app as any).waypoints()[1].dataBoxRotation).toBe(-15);

    // Verify snapshot captures these custom positions and rotations
    const snapshot = (app as any).takePlanSnapshot();
    expect(snapshot).toContain('"doghousePos":{"lat":32.5,"lon":34.95}');
    expect(snapshot).toContain('"doghouseRotation":30');
    expect(snapshot).toContain('"dataBoxPos":{"lat":32.82,"lon":35.05}');
    expect(snapshot).toContain('"dataBoxRotation":-15');

    // Verify loading a plan restores them
    const planToLoad = {
      id: 'plan-custom-annotations',
      name: 'Custom Layout Plan',
      authorName: 'Pilot',
      ownerUid: 'pilot1',
      createdAt: '2026-11-29T12:00:00Z',
      updatedAt: '2026-11-29T12:00:00Z',
      isPublic: true,
      speeds: { cruiseKt: 110, climbKt: 75 },
      wind: { dirDeg: 0, kt: 0 },
      waypoints: (app as any).waypoints(),
    };
    (app as any).applyPlan(planToLoad);
    expect((app as any).waypoints()[0].doghousePos).toEqual({ lat: 32.5, lon: 34.95 });
    expect((app as any).waypoints()[0].doghouseRotation).toBe(30);
    expect((app as any).waypoints()[1].dataBoxPos).toEqual({ lat: 32.82, lon: 35.05 });
    expect((app as any).waypoints()[1].dataBoxRotation).toBe(-15);
  });

  it('should only have one New Plan button in the Current Plan header and none in action buttons', () => {
    (app as any).auth.currentUser.set({ uid: 'pilot1', displayName: 'Test Pilot', email: 'pilot@example.com' });
    (app as any).currentLocalPlanName.set('Plan 1');
    (app as any).activeTab.set('plans');
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    // Current Plan row button exists
    const headerNewPlan = el.querySelector('.btn-new-plan');
    expect(headerNewPlan).toBeTruthy();

    // No duplicate button in action buttons
    const actionNewPlan = el.querySelector('.plan-action-btns .new-plan-btn');
    expect(actionNewPlan).toBeNull();
  });

  it('should handle authenticated state in Plans tab with Current Plan and User Plans', async () => {
    // Authenticate user
    (app as any).auth.currentUser.set({ uid: 'user123', displayName: 'Captain Aya', email: 'aya@example.com' });
    (app as any).activeTab.set('plans');
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    const titles = Array.from(el.querySelectorAll('.group-title')).map(e => e.textContent?.trim());
    expect(titles).toContain('Current Plan');
    expect(titles).toContain('User Plans');

    // Share Plan and Remove Plan buttons should not be in Current Plan section
    expect(el.querySelector('.plan-action-btns .btn-share-plan')).toBeNull();
    expect(el.querySelector('.plan-action-btns .btn-remove-plan')).toBeNull();

    // When an activePlan is loaded, primary button label is "Update Plan"
    (app as any).activePlan.set({ id: 'p1', name: 'Test', ownerUid: 'user123', waypoints: [] });
    fixture.detectChanges();
    expect(el.querySelector('.plan-action-btns button.primary')?.textContent?.trim()).toBe('Update Plan');
  });

  it('should confirm before loading a plan if current plan has unsaved changes', async () => {
    (app as any).auth.currentUser.set({ uid: 'user123', displayName: 'Captain Aya', email: 'aya@example.com' });
    const initialWps = [{ name: 'LLHZ', lat: 32.18, lon: 34.83, altFt: 800 }];
    (app as any).waypoints.set(initialWps);
    (app as any).planSnapshot = (app as any).takePlanSnapshot();

    const targetPlan = {
      id: 'plan-2',
      name: 'North Route',
      ownerUid: 'user123',
      authorName: 'Captain Aya',
      isPublic: true,
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
      waypoints: [{ name: 'LLHA', lat: 32.81, lon: 35.04, altFt: 1000 }],
    };

    // Case 1: No changes -> loads without prompt
    const confirmSpy = vi.spyOn(window, 'confirm');
    await (app as any).loadPlan(targetPlan);
    expect(confirmSpy).not.toHaveBeenCalled();
    expect((app as any).activePlan()?.id).toBe('plan-2');

    // Case 2: Make unsaved changes
    (app as any).waypoints.set([
      { name: 'LLHA', lat: 32.81, lon: 35.04, altFt: 1000 },
      { name: 'HADRA', lat: 32.44, lon: 34.91, altFt: 1200 },
    ]);
    expect((app as any).isCurrentPlanDirty()).toBe(true);

    const anotherPlan = {
      id: 'plan-3',
      name: 'South Route',
      ownerUid: 'user123',
      authorName: 'Captain Aya',
      isPublic: true,
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
      waypoints: [{ name: 'LLER', lat: 29.72, lon: 35.00, altFt: 500 }],
    };

    // User cancels confirmation -> load aborted
    confirmSpy.mockReturnValueOnce(false);
    await (app as any).loadPlan(anotherPlan);
    expect(confirmSpy).toHaveBeenCalled();
    expect((app as any).activePlan()?.id).toBe('plan-2');

    // User confirms -> load proceeds
    confirmSpy.mockReturnValueOnce(true);
    await (app as any).loadPlan(anotherPlan);
    expect((app as any).activePlan()?.id).toBe('plan-3');
    expect((app as any).waypoints().length).toBe(1);
    expect((app as any).waypoints()[0].name).toBe('LLER');
  });

  it('should remove current plan from screen and delete from store', async () => {
    (app as any).auth.currentUser.set({ uid: 'user123', displayName: 'Captain Aya', email: 'aya@example.com' });
    const deleteSpy = vi.spyOn((app as any).planService, 'deletePlan').mockResolvedValue(undefined);
    vi.spyOn((app as any), 'loadUserPlans').mockResolvedValue(undefined);
    vi.spyOn(window, 'confirm').mockReturnValue(true);

    const activePlanObj = {
      id: 'plan-to-remove',
      name: 'Plan To Remove',
      ownerUid: 'user123',
      authorName: 'Captain Aya',
      isPublic: true,
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
      waypoints: [{ name: 'LLHZ', lat: 32.18, lon: 34.83, altFt: 800 }],
    };

    (app as any).activePlan.set(activePlanObj);
    (app as any).waypoints.set(activePlanObj.waypoints);

    await (app as any).removeCurrentPlan();

    expect(deleteSpy).toHaveBeenCalledWith('plan-to-remove');
    expect((app as any).activePlan()).toBeNull();
    expect((app as any).waypoints().length).toBe(0);
    expect((app as any).currentLocalPlanName()).toBeNull();
  });

  it('should populate codes and default name when a template is selected and create route', () => {
    (app as any).auth.currentUser.set({ uid: 'user123', displayName: 'Captain Aya', email: 'aya@example.com' });
    const dlg = (app as any).newPlanDialog()?.nativeElement;
    if (dlg) {
      dlg.showModal = vi.fn();
      dlg.close = vi.fn();
    }
    (app as any).newPlanNameInput.set('Plan 1');
    (app as any).newPlanCodesInput.set('');

    // Select LLHZ to LLHA template
    (app as any).onTemplateSelected('LLHZ to LLHA');
    expect((app as any).selectedTemplate()).toBe('LLHZ to LLHA');
    expect((app as any).newPlanNameInput()).toBe('LLHZ to LLHA');
    expect((app as any).newPlanCodesInput()).toContain('BAZRA');
    expect((app as any).newPlanCodesInput()).toContain('LLHA');

    // Creating plan should resolve all 12 waypoints cleanly
    (app as any).createPlanFromCodes();
    expect((app as any).waypoints().length).toBe(12);
    expect((app as any).waypoints()[0].name).toBe('LLHZ Herzliya');
    expect((app as any).waypoints()[11].name).toBe('LLHA Haifa');
    expect((app as any).currentLocalPlanName()).toBe('LLHZ to LLHA');
  });

  it('should load shared plan from url in read-only mode', async () => {
    const sharedPlan = {
      id: 'shared-plan-999',
      name: 'Shared Scenic Tour',
      ownerUid: 'other-user',
      authorName: 'Other Pilot',
      isPublic: true,
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
      waypoints: [
        { name: 'LLHZ', lat: 32.18, lon: 34.83, altFt: 800 },
        { name: 'LLHA', lat: 32.81, lon: 35.04, altFt: 1000 },
      ],
    };

    vi.spyOn((app as any).planService, 'getPlan').mockResolvedValue(sharedPlan);

    await (app as any).loadPlanFromUrl('shared-plan-999');

    expect((app as any).activePlan()?.id).toBe('shared-plan-999');
    expect((app as any).readOnly()).toBe(true);
    expect((app as any).activeTab()).toBe('route');
    expect((app as any).waypoints().length).toBe(2);
  });

  it('should have no active plan on first visit and block adding waypoints or editing', () => {
    localStorage.clear();
    const el: HTMLElement = fixture.nativeElement;

    (app as any).auth.currentUser.set({ uid: 'user123', displayName: 'Captain Aya', email: 'aya@example.com' });
    (app as any).currentLocalPlanName.set(null);
    (app as any).activePlan.set(null);
    (app as any).waypoints.set([]);
    fixture.detectChanges();

    expect((app as any).hasActivePlan()).toBe(false);

    // In Plans tab: shows no-active-plan-state
    expect(el.querySelector('.no-active-plan-state')).toBeTruthy();
    expect(el.querySelector('.no-active-plan-title')?.textContent).toContain('No Active Plan');

    // In Route tab: shows no-plan-route-state and no wp-list
    (app as any).activeTab.set('route');
    fixture.detectChanges();
    expect(el.querySelector('.no-plan-route-state')).toBeTruthy();
    expect(el.querySelector('.wp-list')).toBeNull();

    // Trying to add waypoint via onWaypointAdded should be ignored
    (app as any).onWaypointAdded({ name: 'Test WP', lat: 32.1, lon: 34.8, altFt: 1000 });
    expect((app as any).waypoints().length).toBe(0);

    // Creating a plan activates it
    (app as any).onTemplateSelected('LLHZ to LLMG');
    (app as any).createPlanFromCodes();

    expect((app as any).hasActivePlan()).toBe(true);
    expect((app as any).currentLocalPlanName()).toBe('LLHZ to LLMG');
    expect((app as any).waypoints().length).toBeGreaterThan(0);

    fixture.detectChanges();
    expect(el.querySelector('.wp-list')).toBeTruthy();
    expect(el.querySelector('.no-plan-route-state')).toBeNull();
  });

  it('should place Map Draw/Pan, Undo, Clear, Fly route in top bar and profile/approach in sticky footer', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    const el = fixture.nativeElement as HTMLElement;

    (app as any).onTemplateSelected('LLHZ to LLMG');
    (app as any).createPlanFromCodes();
    (app as any).activeTab.set('route');
    fixture.detectChanges();

    const topBar = el.querySelector('.route-top-bar .mode-bar');
    expect(topBar).toBeTruthy();

    const toggleBtn = topBar?.querySelector('button.chip') as HTMLButtonElement | null;
    expect(toggleBtn?.textContent?.trim()).toBe('Map Draw');
    expect(toggleBtn?.classList.contains('on')).toBe(true);

    toggleBtn?.click();
    fixture.detectChanges();
    expect(toggleBtn?.textContent?.trim()).toBe('Map Pan');
    expect(toggleBtn?.classList.contains('pan-on')).toBe(true);

    toggleBtn?.click();
    fixture.detectChanges();
    expect(toggleBtn?.textContent?.trim()).toBe('Map Fixed');
    expect(toggleBtn?.classList.contains('on')).toBe(false);
    expect(toggleBtn?.classList.contains('pan-on')).toBe(false);

    const topBtnTexts = Array.from(topBar?.querySelectorAll('button') ?? []).map((b) => b.textContent?.trim());
    expect(topBtnTexts).toContain('+ Check Point');
    expect(topBtnTexts.some((t) => t?.includes('Fly route'))).toBe(true);

    const scrollable = el.querySelector('.route-scrollable');
    const footer = el.querySelector('.route-footer');
    expect(scrollable).toBeTruthy();
    expect(footer).toBeTruthy();

    const footerBtnTexts = Array.from(footer?.querySelectorAll('button') ?? []).map((b) => b.textContent?.trim());
    expect(footerBtnTexts).toContain('Undo');
    expect(footerBtnTexts).toContain('Clear');

    expect(scrollable?.querySelector('.profile')).toBeNull();
    expect(scrollable?.querySelector('.approach-badge')).toBeNull();
    expect(footer?.querySelector('.profile')).toBeTruthy();
  });

  it('should render Export and Import buttons in Settings tab and import valid JSON settings', async () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    const el = fixture.nativeElement as HTMLElement;

    (app as any).activeTab.set('settings');
    fixture.detectChanges();

    const ioActions = el.querySelector('.settings-io-actions');
    expect(ioActions).toBeTruthy();
    expect(ioActions?.querySelector('button')?.textContent?.trim()).toBe('Export');
    expect(ioActions?.querySelector('label.btn')?.textContent?.trim()).toContain('Import');

    const mockFile = {
      name: 'custom-settings.json',
      text: async () => JSON.stringify({ legTickIntervalMin: 2.5, waypointCircleRadius: 42 }),
    } as unknown as File;
    const mockInput = { files: [mockFile], value: 'custom-settings.json' } as unknown as HTMLInputElement;

    await (app as any).importSettings(mockInput);
    expect((app as any).plannerSettings().legTickIntervalMin).toBe(2.5);
    expect((app as any).plannerSettings().waypointCircleRadius).toBe(42);
  });

  it('should separate Route tab into Waypoints, Legs, and Visual Check Points sub-tabs', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    const el = fixture.nativeElement as HTMLElement;

    (app as any).onTemplateSelected('LLHZ to LLMG');
    (app as any).createPlanFromCodes();
    (app as any).activeTab.set('route');
    fixture.detectChanges();

    const subtabBtns = Array.from(el.querySelectorAll('.route-subtabs .subtab-btn'));
    expect(subtabBtns.length).toBe(3);
    expect(subtabBtns[0].textContent).toContain('Waypoints');
    expect(subtabBtns[1].textContent).toContain('Legs');
    expect(subtabBtns[2].textContent).toContain('Visual Check Points');

    // Default sub-tab is Waypoints (no leg cards rendered)
    expect(el.querySelectorAll('.wp-list .wp-item').length).toBe((app as any).waypoints().length);
    expect(el.querySelectorAll('.legs-list .leg-card').length).toBe(0);

    // Switch to Legs sub-tab
    (subtabBtns[1] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.querySelectorAll('.legs-list .leg-card').length).toBe((app as any).legs().length);
    expect(el.querySelector('.wp-list')).toBeNull();

    // Leg altitude starts from leg starting endpoint and is editable in Legs list
    const legAltInput = el.querySelector('.legs-list .leg-alt-edit input.alt') as HTMLInputElement | null;
    expect(legAltInput).toBeTruthy();
    expect(Number(legAltInput?.value)).toBe((app as any).waypoints()[0].altFt);
    (app as any).editLegAlt(0, '2500');
    expect((app as any).legs()[0].altFt).toBe(2500);
    expect((app as any).waypoints()[0].legAltFt).toBe(2500);

    // Switch to Visual Check Points sub-tab (separate from waypoints)
    (subtabBtns[2] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.querySelectorAll('.vcp-list .wp-item').length).toBe(0);

    // Pinning a check point adds it to visualCheckPoints and VCP list with automatic MM:SS ETE
    (app as any).togglePlacingCheckPoint();
    expect((app as any).placingCheckPoint()).toBe(true);
    (app as any).onCheckPointAdded({ name: 'VCP 1', lat: 32.4, lon: 34.9 });
    fixture.detectChanges();
    expect((app as any).placingCheckPoint()).toBe(false);
    expect(el.querySelectorAll('.vcp-list .wp-item').length).toBe(1);
    expect((app as any).visualCheckPoints()[0].eta).toMatch(/^\d{2}:\d{2}$/);

    // Moving VCP recalculates its automatic ETE
    const initialEta = (app as any).visualCheckPoints()[0].eta;
    (app as any).onCheckPointMoved({ index: 0, lat: 32.22, lon: 34.85 });
    expect((app as any).visualCheckPoints()[0].eta).toMatch(/^\d{2}:\d{2}$/);
    expect((app as any).visualCheckPoints()[0].eta).not.toBe(initialEta);

    // Edit VCP ETA (MM:SS) manually
    (app as any).editCheckPoint(0, 'eta', '02:30');
    expect((app as any).visualCheckPoints()[0].eta).toBe('02:30');

    // Moving VCP or rotating its label updates visualCheckPoints and marks plan dirty
    (app as any).onCheckPointMoved({ index: 0, lat: 32.42, lon: 34.92 });
    (app as any).onCheckPointLabelChanged({ index: 0, lat: 32.43, lon: 34.93, rotation: 35 });
    expect((app as any).visualCheckPoints()[0].lat).toBe(32.42);
    expect((app as any).visualCheckPoints()[0].labelPos).toEqual({ lat: 32.43, lon: 34.93 });
    expect((app as any).visualCheckPoints()[0].labelRotation).toBe(35);
    expect((app as any).isCurrentPlanDirty()).toBe(true);

    // Top-right Layers popup includes Visual Checkpoints overlay toggle
    const layersBtn = el.querySelector('.layers-toggle-btn') as HTMLButtonElement | null;
    layersBtn?.click();
    fixture.detectChanges();
    const layerLabels = Array.from(el.querySelectorAll('.layers-popup input[type="checkbox"] + span')).map((s) => s.textContent?.trim());
    expect(layerLabels).toContain('Visual Checkpoints');
  });

  it('should show simulator VCP 2 minutes before arrival with framed label and downward arrow SVG', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;

    const vcp = { name: 'Water Tower', lat: 32.22, lon: 34.83, eta: '02:00' };
    // At 100 kt (~51.4 m/s), 1 minute (~3086m) south of VCP heading North -> visible (< 120s)
    const stateNear = { lat: 32.192, lon: 34.83, altFt: 1500, heading: 0, gsKt: 100, pitch: 0, roll: 0, t: 60, next: 1, legEtaSec: 0 };
    expect((app as any).shouldShowVcpInFlight(stateNear, vcp)).toBe(true);

    // Far away (> 2 minutes) -> hidden
    const stateFar = { ...stateNear, lat: 32.05 };
    expect((app as any).shouldShowVcpInFlight(stateFar, vcp)).toBe(false);

    // Passed (heading North, aircraft is north of VCP) -> hidden
    const statePassed = { ...stateNear, lat: 32.24 };
    expect((app as any).shouldShowVcpInFlight(statePassed, vcp)).toBe(false);

    const svgUrl = decodeURIComponent((app as any).buildVcpBillboardSvg(vcp));
    expect(svgUrl).toContain('<rect');
    expect(svgUrl).toContain('Water Tower (02:00)');
    expect(svgUrl).toContain('<polygon');
  });

  it('should toggle simulator windowView between sim and map and default Simulator settings to Azure Maps / OpenStreetMap', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;

    expect((app as any).plannerSettings().simulatorView).toBe('azure');
    expect((app as any).plannerSettings().simulatorMap).toBe('OpenStreetMap');

    expect((app as any).windowView()).toBe('sim');
    (app as any).toggleWindowView();
    expect((app as any).windowView()).toBe('map');
    (app as any).toggleWindowView();
    expect((app as any).windowView()).toBe('sim');
  });

  it('should not trap focus in simulator upper controls so ArrowDown works', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    const el = fixture.nativeElement as HTMLElement;

    (app as any).mode.set('fly');
    fixture.detectChanges();

    const rangeInput = el.querySelector('.controls input[type="range"]') as HTMLInputElement;
    expect(rangeInput).toBeTruthy();

    // Even if range input is the event target, ArrowDown triggers low cockpit view
    const keyEvent = new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true });
    Object.defineProperty(keyEvent, 'target', { value: rangeInput });
    (app as any).onKey(keyEvent);
    expect((app as any).view()).toBe('low');
  });

  it('should focus the map when clicking a waypoint or visual check point number link', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    const el = fixture.nativeElement as HTMLElement;
    (app as any).onTemplateSelected('LLHZ to LLMG');
    (app as any).createPlanFromCodes();
    (app as any).activeTab.set('route');
    (app as any).routeSubTab.set('waypoints');
    (app as any).waypoints.set([
      { name: 'LLBG', lat: 32.0114, lon: 34.8867, altFt: 1500 },
    ]);
    (app as any).visualCheckPoints.set([
      { name: 'Bridge', lat: 32.15, lon: 34.92, eta: '03:15' },
    ]);
    fixture.detectChanges();

    const plannerMap = (app as any).plannerMap();
    const focusSpy = vi.spyOn(plannerMap, 'focusPoint');

    const wpLink = el.querySelector('.wp-list:not(.vcp-list) button.idx-link') as HTMLButtonElement | null;
    expect(wpLink).toBeTruthy();
    wpLink!.click();
    expect(focusSpy).toHaveBeenCalledWith(32.0114, 34.8867);

    (app as any).routeSubTab.set('vcp');
    fixture.detectChanges();
    const vcpLink = el.querySelector('.vcp-list button.idx-link') as HTMLButtonElement | null;
    expect(vcpLink).toBeTruthy();
    vcpLink!.click();
    expect(focusSpy).toHaveBeenCalledWith(32.15, 34.92);
  });

  it('should not load waypoints, visualCheckPoints, or active plan from localStorage session', () => {
    localStorage.setItem('c172_route_v1', JSON.stringify([{ name: 'STALE', lat: 32, lon: 34, altFt: 1000 }]));
    localStorage.setItem('c172_vcp_v1', JSON.stringify([{ name: 'STALE VCP', lat: 32.1, lon: 34.9 }]));
    localStorage.setItem('c172_plan_name_v1', 'Stale Plan');

    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;

    expect((app as any).waypoints()).toEqual([]);
    expect((app as any).visualCheckPoints()).toEqual([]);
    expect((app as any).currentLocalPlanName()).toBeNull();
    expect((app as any).hasActivePlan()).toBe(false);
  });

  it('should reorder visual check points using up and down arrow buttons in Route tab', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    const el = fixture.nativeElement as HTMLElement;

    (app as any).onTemplateSelected('LLHZ to LLMG');
    (app as any).createPlanFromCodes();
    (app as any).activeTab.set('route');
    (app as any).routeSubTab.set('vcp');
    (app as any).visualCheckPoints.set([
      { name: 'VCP A', lat: 32.1, lon: 34.8, eta: '01:00' },
      { name: 'VCP B', lat: 32.2, lon: 34.9, eta: '02:00' },
    ]);
    fixture.detectChanges();

    const moveDownFirst = el.querySelector('button[aria-label="Move visual check point 1 down"]') as HTMLButtonElement | null;
    const moveUpFirst = el.querySelector('button[aria-label="Move visual check point 1 up"]') as HTMLButtonElement | null;
    expect(moveUpFirst?.disabled).toBe(true);
    expect(moveDownFirst?.disabled).toBe(false);

    moveDownFirst!.click();
    fixture.detectChanges();
    expect((app as any).visualCheckPoints().map((v: any) => v.name)).toEqual(['VCP B', 'VCP A']);

    const moveUpSecond = el.querySelector('button[aria-label="Move visual check point 2 up"]') as HTMLButtonElement | null;
    moveUpSecond!.click();
    fixture.detectChanges();
    expect((app as any).visualCheckPoints().map((v: any) => v.name)).toEqual(['VCP A', 'VCP B']);
  });

  it('should render Radio tab with + ATC Switch placement and AIP/NOTAM frequency table', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    const el = fixture.nativeElement as HTMLElement;

    (app as any).onTemplateSelected('LLHZ to LLMG');
    (app as any).createPlanFromCodes();
    (app as any).activeTab.set('radio');
    fixture.detectChanges();

    const atcBtn = Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.includes('+ ATC Switch')) as HTMLButtonElement | undefined;
    expect(atcBtn).toBeTruthy();
    atcBtn!.click();
    expect((app as any).placingAtcSwitch()).toBe(true);

    (app as any).onAtcSwitchRequested(0);
    fixture.detectChanges();
    expect((app as any).placingAtcSwitch()).toBe(false);
    expect((app as any).waypoints()[0].atcSwitch?.label).toContain('114.30');

    // Table shows AIP, NOTAM, and color-coded Svc badges
    expect(el.querySelectorAll('.radio-freq-table tbody tr').length).toBeGreaterThan(50);
    expect(el.querySelectorAll('.source-badge.aip').length).toBeGreaterThan(50);
    expect(el.querySelectorAll('.source-badge.svc-twr').length).toBeGreaterThan(0);
    expect(el.querySelectorAll('.source-badge.svc-vor').length).toBeGreaterThan(0);

    (app as any).notamPasteText.set('A1001/26 LLAR TWR FREQ 120.75 CHANGED TO 126.100');
    (app as any).applyPastedNotams();
    fixture.detectChanges();
    expect(el.querySelectorAll('.source-badge.notam').length).toBeGreaterThanOrEqual(1);
    expect(el.querySelector('.radio-freq-table')?.textContent).toContain('126.100');
  });
});
