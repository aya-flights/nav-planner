import {
  AfterViewInit, Component, ElementRef, OnChanges, OnDestroy, SimpleChanges,
  input, output, signal, viewChild
} from '@angular/core';
import * as L from 'leaflet';
import { AtisSwitchItem, isAirportWaypoint, VisualCheckPoint, Waypoint } from './route';
import { bearing, describeLegs, LegSummary } from './flight';
import { CvfrReportingPoint, CvfrRoute, ISRAEL_CVFR_POINTS, ISRAEL_CVFR_ROUTES } from './cvfr-points';
import { DashStyle, DEFAULT_PLANNER_SETTINGS, PlannerSettings } from './planner-settings';
import { environment } from '../environments/environment';

export interface RouteEditEvent {
  type: 'add' | 'drag' | 'remove';
  index?: number;
  waypoint?: Waypoint;
  waypoints?: Waypoint[];
}

export type PrintPreset = 'a4-landscape' | 'a4-portrait' | 'a3-landscape' | 'a3-portrait' | 'custom';

@Component({
  selector: 'app-planner-map',
  standalone: true,
  template: `
    <div class="print-clip-wrapper" [class.printing-now]="printingNow()"
      [style.--print-left.px]="printFrame().left"
      [style.--print-top.px]="printFrame().top"
      [style.--print-width.px]="printFrame().width"
      [style.--print-height.px]="printFrame().height"
      [style.--map-screen-w.px]="printMapWidth()"
      [style.--map-screen-h.px]="printMapHeight()"
      [style.--print-scale]="printScale()">
      <div #mapContainer class="planner-map-container"></div>
      <div class="print-nm-scale-bar" aria-hidden="true">
        <div class="print-nm-scale-ticks">
          <span>0</span>
          <span>{{ printScaleBarNm() }} NM</span>
        </div>
        <div class="print-nm-scale-graphic" [style.width.px]="printScaleBarPx()">
          @for (seg of printScaleBarSegments(); track seg) {
            <span [class.seg-black]="seg % 2 === 0" [class.seg-white]="seg % 2 === 1"></span>
          }
        </div>
      </div>
    </div>
    <div class="map-zoom-alt-badge" [class.no-zoom-ctrl]="mapFixed()" aria-live="polite" (mousedown)="$event.stopPropagation()" (click)="$event.stopPropagation()">
      <span>Zoom: {{ zoomLevel() }} · Alt: {{ viewAltFt().toLocaleString() }} ft AGL</span>
      <button type="button" class="zoom-lock-btn" [class.locked]="zoomFixedByBadge()" (click)="toggleZoomFix($event)" [title]="zoomFixedByBadge() ? 'Release mouse zoom' : 'Fix zoom (allow only +/- buttons)'">
        @if (zoomFixedByBadge()) {
          <svg class="btn-icon" viewBox="0 0 16 16" width="13" height="13" fill="currentColor" aria-hidden="true">
            <path d="M11 1a2 2 0 0 0-2 2v4a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h5V3a3 3 0 0 1 6 0v4a.5.5 0 0 1-1 0V3a2 2 0 0 0-2-2z"/>
          </svg>
        } @else {
          <svg class="btn-icon" viewBox="0 0 16 16" width="13" height="13" fill="currentColor" aria-hidden="true">
            <path d="M8 1a2 2 0 0 1 2 2v4H6V3a2 2 0 0 1 2-2zm3 6V3a3 3 0 0 0-6 0v4a2 2 0 0 0-2 2v5a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2z"/>
          </svg>
        }
        <span>{{ zoomFixedByBadge() ? 'Release Zoom' : 'Freez Zoom' }}</span>
      </button>
      <button type="button" class="zoom-lock-btn layers-toggle-btn" (click)="toggleLayersMenu($event)" [attr.aria-expanded]="layersMenuOpen()" title="Map Base Layers & Overlays">
        <svg class="btn-icon" viewBox="0 0 16 16" width="13" height="13" fill="currentColor" aria-hidden="true">
          <path d="M8.235 1.559a.5.5 0 0 0-.47 0l-7.5 4a.5.5 0 0 0 0 .882L3.188 8 .264 9.559a.5.5 0 0 0 0 .882l7.5 4a.5.5 0 0 0 .47 0l7.5-4a.5.5 0 0 0 0-.882L12.813 8l2.922-1.559a.5.5 0 0 0 0-.882l-7.5-4zm3.515 7.008L14.438 10 8 13.433 1.562 10 4.25 8.567l3.515 1.874a.5.5 0 0 0 .47 0l3.515-1.874zM8 9.433 1.562 6 8 2.567 14.438 6 8 9.433z"/>
        </svg>
        <span>Layers</span>
      </button>
      @if (layersMenuOpen()) {
        <div class="layers-popup" role="dialog" aria-label="Map Layers">
          <div class="layers-popup-group">
            <div class="layers-popup-title">Base Maps</div>
            <div class="layers-popup-options">
              @for (opt of baseLayerOptions(); track opt) {
                <label class="layers-popup-option">
                  <input type="radio" name="mapBaseLayer" [value]="opt" [checked]="activeBaseLayer() === opt" (change)="baseLayerChanged.emit(opt)" />
                  <span>{{ opt }}</span>
                </label>
              }
            </div>
          </div>
          <div class="layers-popup-group">
            <div class="layers-popup-title">Overlays</div>
            <div class="layers-popup-options">
              <label class="layers-popup-option">
                <input type="checkbox" [checked]="showIsraelCvfrPoints()" (change)="overlayLayerChanged.emit({ key: 'showIsraelCvfrPoints', value: $any($event.target).checked })" />
                <span>Israel CVFR Points</span>
              </label>
              <label class="layers-popup-option">
                <input type="checkbox" [checked]="showIsraelCvfrRoutes()" (change)="overlayLayerChanged.emit({ key: 'showIsraelCvfrRoutes', value: $any($event.target).checked })" />
                <span>Israel CVFR Routes</span>
              </label>
              <label class="layers-popup-option">
                <input type="checkbox" [checked]="showNavDoghouses()" (change)="overlayLayerChanged.emit({ key: 'showNavDoghouses', value: $any($event.target).checked })" />
                <span>Navigation Doghouses</span>
              </label>
              <label class="layers-popup-option">
                <input type="checkbox" [checked]="showWaypointDataBoxes()" (change)="overlayLayerChanged.emit({ key: 'showWaypointDataBoxes', value: $any($event.target).checked })" />
                <span>Waypoint Data Box</span>
              </label>
              <label class="layers-popup-option">
                <input type="checkbox" [checked]="showVisualCheckPoints()" (change)="overlayLayerChanged.emit({ key: 'showVisualCheckPoints', value: $any($event.target).checked })" />
                <span>Visual Checkpoints</span>
              </label>
            </div>
          </div>
        </div>
      }
    </div>

    @if (printMode()) {
      <div class="print-toolbar" (mousedown)="$event.stopPropagation()" (click)="$event.stopPropagation()">
        <span class="print-toolbar-title">Print Area</span>
        <select [value]="printPreset()" (change)="setPrintPreset($any($event.target).value)" aria-label="Paper size or custom area">
          <option value="a4-portrait">A4 Portrait</option>
          <option value="a4-landscape">A4 Landscape</option>
          <option value="a3-portrait">A3 Portrait</option>
          <option value="a3-landscape">A3 Landscape</option>
          <option value="custom">Custom Area</option>
        </select>
        <button type="button" class="print-go-btn" (click)="executePrint()">🖨 Print</button>
        <button type="button" class="print-cancel-btn" (click)="closePrintMode()">Cancel</button>
      </div>

      @if (printPreset() === 'custom') {
        <div class="print-custom-backdrop" (mousedown)="startCustomPrintDraw($event)"></div>
      }

      <div class="print-frame-box"
        [style.left.px]="printFrame().left"
        [style.top.px]="printFrame().top"
        [style.width.px]="printFrame().width"
        [style.height.px]="printFrame().height"
        (mousedown)="startMovePrintFrame($event)">
        <span class="print-frame-label">{{ printPresetLabel() }} · Drag to move</span>
        <span class="print-frame-resize" title="Drag to resize print area" (mousedown)="startResizePrintFrame($event)"></span>
      </div>
    }
  `,
  styles: [`
    :host {
      display: block;
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      z-index: 1;
      background: #1a1a1a;
    }
    .print-clip-wrapper {
      width: 100%;
      height: 100%;
    }
    .planner-map-container {
      width: 100%;
      height: 100%;
    }
    .print-nm-scale-bar {
      display: none;
    }
    @media print {
      .print-clip-wrapper.printing-now {
        position: fixed !important;
        top: 0 !important;
        left: 0 !important;
        width: var(--print-width) !important;
        height: var(--print-height) !important;
        overflow: hidden !important;
        zoom: var(--print-scale, 1);
      }
      .print-clip-wrapper.printing-now .planner-map-container {
        position: absolute !important;
        top: calc(-1 * var(--print-top)) !important;
        left: calc(-1 * var(--print-left)) !important;
        width: var(--map-screen-w) !important;
        height: var(--map-screen-h) !important;
      }
      :host ::ng-deep .wp-planner-marker,
      :host ::ng-deep .leaflet-div-icon {
        background: transparent !important;
        border: none !important;
        box-shadow: none !important;
      }
      :host ::ng-deep .wp-planner-circle,
      :host ::ng-deep .vcp-circle,
      :host ::ng-deep .vcp-planner-circle {
        background: transparent !important;
        box-shadow: none !important;
        filter: none !important;
      }
      :host ::ng-deep .vcp-planner-marker {
        background: transparent !important;
        border: none !important;
        box-shadow: none !important;
      }
      :host ::ng-deep .nav-doghouse-container,
      :host ::ng-deep .wp-databox-container,
      :host ::ng-deep .vcp-label-container,
      :host ::ng-deep .atc-switch-card,
      :host ::ng-deep .atis-table-card {
        filter: none !important;
        box-shadow: none !important;
      }
      :host ::ng-deep .nav-doghouse-rotate-handle,
      :host ::ng-deep .wp-databox-rotate-handle,
      :host ::ng-deep .vcp-label-rotate-handle,
      :host ::ng-deep .vcp-circle-resize-handle,
      :host ::ng-deep .atc-switch-rotate-handle,
      :host ::ng-deep .atis-table-rotate-handle,
      :host ::ng-deep .atis-table-resize-handle,
      :host ::ng-deep .atis-table-remove-btn {
        display: none !important;
      }
      .print-clip-wrapper.printing-now .print-nm-scale-bar {
        display: flex !important;
        flex-direction: column;
        gap: 2px;
        position: absolute;
        bottom: 8px;
        left: 8px;
        z-index: 900;
        background: rgba(255, 255, 255, 0.92);
        border: 1.5px solid #000000;
        border-radius: 3px;
        padding: 4px 7px;
        color: #000000;
        font-family: system-ui, -apple-system, sans-serif;
        font-size: 10px;
        font-weight: 700;
        line-height: 1;
      }
      .print-nm-scale-ticks {
        display: flex;
        justify-content: space-between;
        gap: 8px;
      }
      .print-nm-scale-graphic {
        display: flex;
        height: 6px;
        border: 1px solid #000000;
        box-sizing: border-box;
      }
      .print-nm-scale-graphic span {
        flex: 1;
        height: 100%;
        border-right: 1px solid #000000;
        box-sizing: border-box;
      }
      .print-nm-scale-graphic span:last-child {
        border-right: none;
      }
      .print-nm-scale-graphic .seg-black {
        background: #000000;
      }
      .print-nm-scale-graphic .seg-white {
        background: #ffffff;
      }
    }
    .print-toolbar {
      position: absolute;
      top: 12px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 650;
      display: flex;
      align-items: center;
      gap: 8px;
      background: #1c1f24;
      color: #ffffff;
      border: 1px solid #444;
      border-radius: 8px;
      padding: 6px 10px;
      font-size: 12.5px;
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.5);
    }
    .print-toolbar-title {
      font-weight: 600;
      color: #38bdf8;
    }
    .print-toolbar select,
    .print-toolbar button {
      background: #2b2e34;
      color: #ffffff;
      border: 1px solid #555;
      border-radius: 4px;
      padding: 4px 8px;
      font-size: 12px;
      cursor: pointer;
    }
    .print-toolbar .print-go-btn {
      background: #2a6fdb;
      border-color: #2a6fdb;
      font-weight: 600;
    }
    .print-custom-backdrop {
      position: absolute;
      inset: 0;
      z-index: 610;
      cursor: crosshair;
    }
    .print-frame-box {
      position: absolute;
      z-index: 620;
      border: 2px dashed #38bdf8;
      box-shadow: 0 0 0 9999px rgba(0, 0, 0, 0.42);
      cursor: move;
      box-sizing: border-box;
    }
    .print-frame-label {
      position: absolute;
      top: 4px;
      left: 6px;
      background: rgba(28, 31, 36, 0.88);
      color: #ffffff;
      font-size: 11px;
      padding: 2px 6px;
      border-radius: 4px;
      pointer-events: none;
    }
    .print-frame-resize {
      position: absolute;
      right: -6px;
      bottom: -6px;
      width: 12px;
      height: 12px;
      border-radius: 50%;
      background: #38bdf8;
      border: 2px solid #ffffff;
      cursor: nwse-resize;
    }
    .map-zoom-alt-badge {
      position: absolute;
      top: 10px;
      right: 52px;
      z-index: 500;
      background: #1c1f24;
      color: #ffffff;
      border: 1px solid #444;
      border-radius: 6px;
      padding: 5px 10px;
      font-size: 13.5px;
      font-weight: 500;
      font-variant-numeric: tabular-nums;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.45);
      display: inline-flex;
      align-items: center;
      gap: 8px;
      pointer-events: auto;
    }
    .map-zoom-alt-badge.no-zoom-ctrl {
      right: 10px;
    }
    .layers-popup {
      position: absolute;
      top: calc(100% + 6px);
      right: 0;
      width: 220px;
      background: #1c1f24;
      color: #eee;
      border: 1px solid #444;
      border-radius: 8px;
      padding: 10px 12px;
      box-shadow: 0 6px 20px rgba(0, 0, 0, 0.55);
      display: flex;
      flex-direction: column;
      gap: 14px;
      z-index: 600;
      font-size: 12.5px;
      font-weight: 400;
    }
    .layers-popup-group {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .layers-popup-title {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #38bdf8;
      margin-bottom: 4px;
    }
    .layers-popup-options {
      display: flex;
      flex-direction: column;
      gap: 9px;
    }
    .layers-popup-option {
      display: flex;
      align-items: center;
      gap: 7px;
      cursor: pointer;
      color: #e2e8f0;
    }
    .layers-popup-option input {
      margin: 0;
      accent-color: #2a6fdb;
      cursor: pointer;
    }
    .zoom-lock-btn {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      background: #2a6fdb;
      color: #ffffff;
      border: 1px solid #2a6fdb;
      border-radius: 4px;
      padding: 4px 10px;
      min-height: 26px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      box-sizing: border-box;
    }
    .zoom-lock-btn.locked {
      background: #15803d;
      border-color: #16a34a;
      color: #ffffff;
    }
    .zoom-lock-btn .btn-icon {
      flex-shrink: 0;
    }
    :host ::ng-deep .leaflet-control-layers {
      background: rgba(20, 24, 30, 0.92) !important;
      color: #eee !important;
      border: 1px solid #444 !important;
      border-radius: 8px !important;
      padding: 8px 12px !important;
      box-shadow: 0 4px 12px rgba(0,0,0,0.5) !important;
      font-family: system-ui, sans-serif !important;
      font-size: 13px !important;
    }
    :host ::ng-deep .leaflet-control-layers-base label,
    :host ::ng-deep .leaflet-control-layers-overlays label {
      display: flex;
      align-items: center;
      gap: 6px;
      margin: 4px 0;
      cursor: pointer;
    }
    :host ::ng-deep .leaflet-control-layers-separator {
      border-top: 1px solid #444 !important;
      margin: 6px 0 !important;
    }
    :host ::ng-deep .wp-planner-marker {
      background: transparent;
      border: none;
      cursor: grab;
    }
    :host ::ng-deep .wp-planner-marker:active {
      cursor: grabbing;
    }
    :host ::ng-deep .atc-switch-icon {
      background: transparent;
      border: none;
      cursor: grab;
    }
    :host ::ng-deep .atc-switch-icon:active {
      cursor: grabbing;
    }
    :host ::ng-deep .atc-switch-wrapper {
      position: relative;
      display: inline-block;
    }
    :host ::ng-deep .atc-switch-card {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      background: #fef9c3;
      color: #000000;
      border: 1.5px solid #7c3aed;
      border-radius: 4px;
      padding: 1px 4px;
      font-family: system-ui, -apple-system, sans-serif;
      font-size: 6px;
      font-weight: 700;
      white-space: nowrap;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.3);
    }
    :host ::ng-deep .atc-switch-tag {
      background: #7c3aed;
      color: #ffffff;
      border-radius: 2px;
      padding: 0 3px;
      font-size: 5px;
      font-weight: 800;
      letter-spacing: 0.03em;
    }
    :host ::ng-deep .atis-table-icon {
      background: transparent;
      border: none;
      cursor: grab;
    }
    :host ::ng-deep .atis-table-icon:active {
      cursor: grabbing;
    }
    :host ::ng-deep .atis-table-wrapper {
      position: relative;
      display: inline-block;
    }
    :host ::ng-deep .atis-table-card {
      display: flex;
      flex-direction: column;
      box-sizing: border-box;
      background: #ffffff;
      color: #000000;
      border: 1.5px solid #000000;
      border-radius: 4px;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.35);
      font-family: system-ui, -apple-system, sans-serif;
      font-size: 10px;
      overflow: hidden;
    }
    :host ::ng-deep .atis-table-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-shrink: 0;
      gap: 6px;
      background: #fef9c3;
      border-bottom: 1.5px solid #000000;
      padding: 2px 5px;
      font-weight: 700;
      font-size: inherit;
    }
    :host ::ng-deep .atis-table-head span {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    :host ::ng-deep .atis-table-remove-btn {
      background: transparent;
      border: none;
      color: #b91c1c;
      font-size: 11px;
      font-weight: 700;
      line-height: 1;
      padding: 0 2px;
      cursor: pointer;
      pointer-events: all;
      flex-shrink: 0;
    }
    :host ::ng-deep .atis-table {
      width: 100%;
      flex: 1;
      height: 100%;
      table-layout: fixed;
      border-collapse: collapse;
    }
    :host ::ng-deep .atis-table td {
      border-top: 1px solid #475569;
      padding: 1px 4px;
      color: #000000;
    }
    :host ::ng-deep .atis-table td:first-child {
      font-weight: 700;
      border-right: 1px solid #475569;
      width: 38%;
      background: #f8fafc;
      white-space: nowrap;
      overflow: hidden;
    }
    :host ::ng-deep .atis-table td:last-child {
      width: 62%;
    }
    :host ::ng-deep .atis-table tr:first-child td {
      border-top: none;
    }
    :host ::ng-deep .wp-planner-circle {
      width: 20px;
      height: 20px;
      border-radius: 50%;
      background: transparent;
      border: 2px solid #2563eb; /* Blue border */
      box-sizing: border-box;
      box-shadow: 0 0 3px rgba(0,0,0,0.5);
      pointer-events: auto;
    }
    :host ::ng-deep .wp-planner-tooltip {
      background: rgba(15, 20, 26, 0.92);
      color: #fff;
      border: 1px solid #3b82f6;
      border-radius: 4px;
      padding: 3px 7px;
      font-size: 12px;
      font-weight: 600;
      box-shadow: 0 3px 8px rgba(0,0,0,0.5);
    }
    :host ::ng-deep .cvfr-marker-icon {
      background: transparent;
      border: none;
      cursor: pointer;
    }
    :host ::ng-deep .cvfr-symbol-wrapper {
      position: relative;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: flex-start;
      filter: drop-shadow(0 1px 2px rgba(0,0,0,0.3));
      transition: transform 0.15s ease;
      user-select: none;
    }
    :host ::ng-deep .cvfr-symbol-wrapper:hover {
      transform: scale(1.3);
      z-index: 999;
    }
    :host ::ng-deep .cvfr-point-label {
      font-size: 9px;
      line-height: 10px;
      color: #000000;
      font-weight: 700;
      text-align: center;
      white-space: nowrap;
      margin-top: 1px;
      text-shadow:
        0.5px 0.5px 0 #fff,
        -0.5px -0.5px 0 #fff,
        0.5px -0.5px 0 #fff,
        -0.5px 0.5px 0 #fff,
        0px 0.5px 0 #fff,
        0px -0.5px 0 #fff;
      pointer-events: none;
    }
    :host ::ng-deep .cvfr-tooltip {
      background: rgba(18, 22, 28, 0.95);
      color: #f1f5f9;
      border: 1px solid #64748b;
      border-radius: 5px;
      padding: 4px 8px;
      font-family: system-ui, sans-serif;
      box-shadow: 0 4px 10px rgba(0,0,0,0.5);
    }
    :host ::ng-deep .cvfr-route-arrow {
      background: transparent;
      border: none;
    }
    :host ::ng-deep .cvfr-tooltip .tt-title {
      font-weight: 700;
      font-size: 13px;
      color: #38bdf8;
      display: flex;
      align-items: center;
      gap: 5px;
    }
    :host ::ng-deep .cvfr-tooltip .tt-heb {
      color: #94a3b8;
      font-size: 11px;
    }
    :host ::ng-deep .cvfr-tooltip .tt-badge {
      font-size: 10px;
      padding: 1px 4px;
      border-radius: 3px;
      font-weight: 600;
      text-transform: uppercase;
    }
    :host ::ng-deep .cvfr-tooltip .tt-badge.mandatory {
      background: #000;
      color: #fff;
      border: 1px solid #555;
    }
    :host ::ng-deep .cvfr-tooltip .tt-badge.optional {
      background: #334155;
      color: #e2e8f0;
    }
    :host ::ng-deep .cvfr-tooltip .tt-atc {
      color: #c084fc;
      font-size: 11px;
      font-weight: 600;
      margin-top: 2px;
    }
    :host ::ng-deep .cvfr-tooltip .tt-alt {
      color: #f59e0b;
      font-size: 11px;
      font-weight: 600;
    }
    :host ::ng-deep .nav-doghouse-icon {
      background: transparent;
      border: none;
      cursor: grab;
    }
    :host ::ng-deep .nav-doghouse-icon:active {
      cursor: grabbing;
    }
    :host ::ng-deep .nav-doghouse-container {
      filter: drop-shadow(0 2px 5px rgba(0, 0, 0, 0.45));
      transition: filter 0.15s ease-out;
      transform-origin: center center;
    }
    :host ::ng-deep .nav-doghouse-container:hover {
      filter: drop-shadow(0 4px 10px rgba(0, 0, 0, 0.65));
      z-index: 1000;
    }
    :host ::ng-deep .nav-doghouse-rotate-handle {
      cursor: grab;
      transition: fill 0.15s ease, transform 0.15s ease;
      transform-origin: 48.5px 68.5px;
    }
    :host ::ng-deep .nav-doghouse-rotate-handle:hover {
      fill: #ea580c;
      transform: scale(1.3);
    }
    :host ::ng-deep .nav-doghouse-rotate-handle:active {
      cursor: grabbing;
    }
    :host ::ng-deep .wp-databox-icon {
      background: transparent;
      border: none;
      cursor: grab;
      overflow: visible;
    }
    :host ::ng-deep .wp-databox-icon:active {
      cursor: grabbing;
    }
    :host ::ng-deep .wp-databox-wrapper {
      position: absolute;
      left: 0;
      top: 0;
      transform: translate(-50%, -50%);
      pointer-events: none;
    }
    :host ::ng-deep .wp-databox-container {
      display: inline-flex;
      transform-origin: center center;
      filter: drop-shadow(0 2px 5px rgba(0, 0, 0, 0.45));
      transition: filter 0.15s ease-out;
      pointer-events: auto;
    }
    :host ::ng-deep .wp-databox-container:hover {
      filter: drop-shadow(0 4px 10px rgba(0, 0, 0, 0.65));
      z-index: 1000;
    }
    :host ::ng-deep .wp-databox-rotate-handle,
    :host ::ng-deep .atc-switch-rotate-handle,
    :host ::ng-deep .atis-table-rotate-handle {
      position: absolute;
      bottom: -3px;
      right: -3px;
      width: 9px;
      height: 9px;
      border-radius: 50%;
      background: #f97316;
      border: 1.5px solid #ffffff;
      box-sizing: border-box;
      cursor: grab;
      flex-shrink: 0;
      transition: transform 0.15s ease, background 0.15s ease;
      pointer-events: all;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.4);
      z-index: 10;
    }
    :host ::ng-deep .atis-table-rotate-handle {
      left: -4px;
      right: auto;
      bottom: -4px;
    }
    :host ::ng-deep .atis-table-resize-handle {
      position: absolute;
      bottom: -4px;
      right: -4px;
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: #2563eb;
      border: 1.5px solid #ffffff;
      box-sizing: border-box;
      cursor: nwse-resize;
      pointer-events: all;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.45);
      z-index: 12;
      transition: transform 0.15s ease, background 0.15s ease;
    }
    :host ::ng-deep .atis-table-resize-handle:hover {
      background: #1d4ed8;
      transform: scale(1.25);
    }
    :host ::ng-deep .wp-databox-rotate-handle:hover,
    :host ::ng-deep .atc-switch-rotate-handle:hover,
    :host ::ng-deep .atis-table-rotate-handle:hover {
      background: #ea580c;
      transform: scale(1.35);
    }
    :host ::ng-deep .wp-databox-rotate-handle:active,
    :host ::ng-deep .atc-switch-rotate-handle:active,
    :host ::ng-deep .atis-table-rotate-handle:active {
      cursor: grabbing;
    }
    :host ::ng-deep .leg-minute-tick {
      background: transparent !important;
      border: none !important;
    }
    :host ::ng-deep .leg-tick-label {
      display: inline-block;
      transform: translate(-50%, -50%);
      font-size: 10px;
      font-weight: 700;
      font-family: system-ui, -apple-system, sans-serif;
      line-height: 1;
      white-space: nowrap;
      pointer-events: none;
      text-shadow: -1px -1px 0 #fff, 1px -1px 0 #fff, -1px 1px 0 #fff, 1px 1px 0 #fff;
    }
    :host ::ng-deep .leaflet-container.vcp-placing-cursor {
      cursor: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='10' fill='none' stroke='%23f97316' stroke-width='2'/%3E%3Ccircle cx='16' cy='16' r='3' fill='%23f97316'/%3E%3Cline x1='16' y1='1' x2='16' y2='8' stroke='%23f97316' stroke-width='2'/%3E%3Cline x1='16' y1='24' x2='16' y2='31' stroke='%23f97316' stroke-width='2'/%3E%3Cline x1='1' y1='16' x2='8' y2='16' stroke='%23f97316' stroke-width='2'/%3E%3Cline x1='24' y1='16' x2='31' y2='16' stroke='%23f97316' stroke-width='2'/%3E%3C/svg%3E") 16 16, crosshair !important;
    }
    :host ::ng-deep .vcp-planner-marker {
      background: transparent;
      border: none;
    }
    :host ::ng-deep .vcp-planner-circle {
      border-radius: 50%;
      box-sizing: border-box;
      pointer-events: auto;
      cursor: grab;
      box-shadow: 0 1px 4px rgba(0, 0, 0, 0.45);
    }
    :host ::ng-deep .vcp-planner-circle:active {
      cursor: grabbing;
    }
    :host ::ng-deep .vcp-circle-resize-handle {
      position: absolute;
      bottom: -4px;
      right: -4px;
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: #f97316;
      border: 1.5px solid #ffffff;
      box-sizing: border-box;
      cursor: nwse-resize;
      pointer-events: all;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.5);
      z-index: 12;
    }
    :host ::ng-deep .vcp-circle-resize-handle:hover {
      transform: scale(1.25);
      background: #ea580c;
    }
    :host ::ng-deep .vcp-label-icon {
      background: transparent;
      border: none;
    }
    :host ::ng-deep .vcp-label-wrapper {
      position: relative;
      display: inline-block;
      transform: translate(-50%, -50%);
    }
    :host ::ng-deep .vcp-label-container {
      transform-origin: center center;
    }
    :host ::ng-deep .vcp-label-rotate-handle {
      position: absolute;
      bottom: -3px;
      right: -3px;
      width: 9px;
      height: 9px;
      border-radius: 50%;
      background: #f97316;
      border: 1.5px solid #ffffff;
      box-sizing: border-box;
      cursor: grab;
      pointer-events: all;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.4);
      z-index: 10;
    }
  `],
})
export class PlannerMap implements AfterViewInit, OnDestroy, OnChanges {
  readonly waypoints = input<Waypoint[]>([]);
  readonly visualCheckPoints = input<VisualCheckPoint[]>([]);
  readonly atisItems = input<AtisSwitchItem[]>([]);
  readonly legs = input<LegSummary[]>([]);
  readonly showDoghouses = input(true);
  readonly mapClickAdd = input(true);
  readonly mapFixed = input(false);
  readonly placingCheckPoint = input(false);
  readonly placingAtcSwitch = input(false);
  readonly placingAtisMode = input(false);
  readonly printMode = input(false);
  readonly showCvfrPoints = input(true);
  readonly showCvfrRoutes = input(true);
  readonly settings = input<PlannerSettings>(DEFAULT_PLANNER_SETTINGS);
  readonly readOnly = input<boolean>(false);
  readonly hasActivePlan = input<boolean>(true);

  // Active layer selection inputs from parent drawer Layers tab
  readonly baseLayerOptions = input<string[]>(['Google Terrain', 'Google Satellite', 'Google Hybrid', 'Google Streets', 'Azure Road', 'OpenStreetMap']);
  readonly activeBaseLayer = input<string>('Google Terrain');
  readonly showIsraelCvfrPoints = input<boolean>(true);
  readonly showIsraelCvfrRoutes = input<boolean>(false);
  readonly showNavDoghouses = input<boolean>(true);
  readonly showWaypointDataBoxes = input<boolean>(true);
  readonly showVisualCheckPoints = input<boolean>(true);

  readonly waypointAdded = output<Waypoint>();
  readonly waypointMoved = output<{ index: number; lat: number; lon: number }>();
  readonly waypointRemoved = output<number>();
  readonly vcpCircleRadiusChanged = output<number>();
  readonly checkPointAdded = output<VisualCheckPoint>();
  readonly checkPointMoved = output<{ index: number; lat: number; lon: number }>();
  readonly checkPointLabelChanged = output<{ index: number; lat: number; lon: number; rotation: number }>();
  readonly doghouseChanged = output<{ legIndex: number; lat: number; lon: number; rotation: number }>();
  readonly wpDataBoxChanged = output<{ wpIndex: number; lat: number; lon: number; rotation: number }>();
  readonly atcSwitchRequested = output<number>();
  readonly atcSwitchChanged = output<{ wpIndex: number; lat: number; lon: number; rotation: number }>();
  readonly atisItemAdded = output<{ lat: number; lon: number }>();
  readonly atisItemChanged = output<{
    index: number;
    pos?: { lat: number; lon: number };
    rotation?: number;
    width?: number;
    height?: number;
  }>();
  readonly atisItemRemoved = output<number>();
  readonly baseLayerChanged = output<string>();
  readonly overlayLayerChanged = output<{ key: 'showIsraelCvfrPoints' | 'showIsraelCvfrRoutes' | 'showNavDoghouses' | 'showWaypointDataBoxes' | 'showVisualCheckPoints'; value: boolean }>();
  readonly printModeClosed = output<void>();

  protected readonly zoomLevel = signal(10);
  protected readonly viewAltFt = signal(0);
  protected readonly zoomFixedByBadge = signal(false);
  protected readonly layersMenuOpen = signal(false);
  protected readonly printPreset = signal<PrintPreset>('a4-landscape');
  protected readonly printFrame = signal<{ left: number; top: number; width: number; height: number }>({
    left: 120,
    top: 80,
    width: 640,
    height: 452,
  });
  protected readonly printingNow = signal(false);
  protected readonly printScale = signal(1);
  protected readonly printMapWidth = signal(1000);
  protected readonly printMapHeight = signal(700);
  protected readonly printScaleBarNm = signal(5);
  protected readonly printScaleBarPx = signal(100);
  protected readonly printScaleBarSegments = signal<number[]>([0, 1, 2, 3, 4]);

  protected printPresetLabel(): string {
    switch (this.printPreset()) {
      case 'a4-landscape': return 'A4 Landscape';
      case 'a4-portrait': return 'A4 Portrait';
      case 'a3-landscape': return 'A3 Landscape';
      case 'a3-portrait': return 'A3 Portrait';
      default: return 'Custom Area';
    }
  }

  protected setPrintPreset(preset: PrintPreset): void {
    this.printPreset.set(preset);
    this.resetPrintFrameForPreset(preset);
  }

  protected closePrintMode(): void {
    this.printModeClosed.emit();
  }

  private resetPrintFrameForPreset(preset: PrintPreset): void {
    const hostEl = this.mapContainer()?.nativeElement;
    const vw = hostEl?.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 1000);
    const vh = hostEl?.clientHeight || (typeof window !== 'undefined' ? window.innerHeight : 700);
    const maxW = Math.max(200, vw * 0.65);
    const maxH = Math.max(160, vh * 0.68);
    let aspect = 297 / 210;
    if (preset === 'a4-portrait' || preset === 'a3-portrait') aspect = 210 / 297;
    if (preset === 'custom') aspect = 4 / 3;

    let width = maxW;
    let height = width / aspect;
    if (height > maxH) {
      height = maxH;
      width = height * aspect;
    }
    this.printFrame.set({
      left: Math.round((vw - width) / 2),
      top: Math.round((vh - height) / 2),
      width: Math.round(width),
      height: Math.round(height),
    });
  }

  protected startMovePrintFrame(e: MouseEvent): void {
    if ((e.target as HTMLElement)?.classList.contains('print-frame-resize')) return;
    e.stopPropagation();
    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    const orig = this.printFrame();

    const onMove = (ev: MouseEvent) => {
      this.printFrame.set({
        ...orig,
        left: Math.max(0, Math.round(orig.left + (ev.clientX - startX))),
        top: Math.max(0, Math.round(orig.top + (ev.clientY - startY))),
      });
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }

  protected startResizePrintFrame(e: MouseEvent): void {
    e.stopPropagation();
    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    const orig = this.printFrame();
    const preset = this.printPreset();
    const lockedAspect = preset === 'custom'
      ? null
      : (preset === 'a4-portrait' || preset === 'a3-portrait' ? 210 / 297 : 297 / 210);

    const onMove = (ev: MouseEvent) => {
      let width = Math.max(120, Math.round(orig.width + (ev.clientX - startX)));
      let height = lockedAspect
        ? Math.max(120, Math.round(width / lockedAspect))
        : Math.max(100, Math.round(orig.height + (ev.clientY - startY)));
      this.printFrame.set({ ...orig, width, height });
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }

  protected startCustomPrintDraw(e: MouseEvent): void {
    e.stopPropagation();
    e.preventDefault();
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const startX = e.clientX - rect.left;
    const startY = e.clientY - rect.top;

    const onMove = (ev: MouseEvent) => {
      const curX = ev.clientX - rect.left;
      const curY = ev.clientY - rect.top;
      this.printFrame.set({
        left: Math.round(Math.min(startX, curX)),
        top: Math.round(Math.min(startY, curY)),
        width: Math.max(40, Math.round(Math.abs(curX - startX))),
        height: Math.max(40, Math.round(Math.abs(curY - startY))),
      });
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }

  protected executePrint(): void {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const preset = this.printPreset();
    const frame = this.printFrame();
    const isPortrait = preset === 'a4-portrait' || preset === 'a3-portrait' || (preset === 'custom' && frame.height > frame.width);
    const paper = preset.startsWith('a3') ? 'A3' : 'A4';
    const orientation = isPortrait ? 'portrait' : 'landscape';

    const hostEl = this.mapContainer()?.nativeElement;
    const mapW = hostEl?.clientWidth || window.innerWidth || 1000;
    const mapH = hostEl?.clientHeight || window.innerHeight || 700;
    this.printMapWidth.set(mapW);
    this.printMapHeight.set(mapH);
    this.updateZoomAltBadge();

    // Full printable pixel dimensions at 96 DPI (margin: 0)
    const targetW = paper === 'A3' ? (isPortrait ? 1123 : 1587) : (isPortrait ? 794 : 1123);
    const targetH = paper === 'A3' ? (isPortrait ? 1587 : 1123) : (isPortrait ? 1123 : 794);
    const scale = Math.min(targetW / Math.max(1, frame.width), targetH / Math.max(1, frame.height));
    this.printScale.set(Number(scale.toFixed(4)));
    this.printingNow.set(true);

    let styleEl = document.getElementById('dynamic-print-page-style') as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'dynamic-print-page-style';
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = `@page { size: ${paper} ${orientation}; margin: 0; }`;

    const cleanup = () => {
      this.printingNow.set(false);
      styleEl?.remove();
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    setTimeout(() => {
      window.print();
      setTimeout(cleanup, 1000);
    }, 80);
  }

  protected toggleZoomFix(e: Event): void {
    e.stopPropagation();
    this.zoomFixedByBadge.update((v) => !v);
    this.updateMapZoomLock();
  }

  protected toggleLayersMenu(e: Event): void {
    e.stopPropagation();
    this.layersMenuOpen.update((v) => !v);
  }

  private readonly mapContainer = viewChild.required<ElementRef<HTMLDivElement>>('mapContainer');
  private map?: L.Map;
  private zoomControl?: L.Control.Zoom;
  private panZoomCooldownTimer?: ReturnType<typeof setTimeout>;
  private routeLine?: L.Polyline;
  private wpMarkers: L.Marker[] = [];
  private vcpLayerGroup = L.layerGroup();
  private wpDataBoxLayerGroup = L.layerGroup();
  private atcSwitchLayerGroup = L.layerGroup();
  private atisLayerGroup = L.layerGroup();
  private legTicksLayerGroup = L.layerGroup();
  private legGuidesLayerGroup = L.layerGroup();
  private wpDataBoxPositions = new Map<string, L.LatLng>();
  private wpDataBoxOffsets = new Map<string, { x: number; y: number }>();
  private wpDataBoxRotations = new Map<string, number>();
  private atcSwitchRotations = new Map<number, number>();
  private atisRotations = new Map<number, number>();
  private wpDataBoxEntries: Array<{
    wpIndex: number;
    wpKey: string;
    wp: Waypoint;
    marker: L.Marker;
    leaderLine: L.Polyline;
  }> = [];
  private cvfrLayerGroup = L.layerGroup();
  private cvfrRoutesLayerGroup = L.layerGroup();
  private doghouseLayerGroup = L.layerGroup();
  private baseLayersMap: Record<string, L.Layer> = {};
  private currentBaseLayer?: L.Layer;
  private doghousePositions = new Map<string, L.LatLng>();
  private doghouseOffsets = new Map<string, { x: number; y: number }>();
  private doghouseRotations = new Map<string, number>();
  private doghouseEntries: Array<{
    legKey: string;
    anchor: L.LatLng;
    p1: Waypoint;
    p2: Waypoint;
    marker: L.Marker;
    leaderLine: L.Polyline;
  }> = [];
  private vcpLabelOffsets = new Map<number, { x: number; y: number }>();
  private vcpLabelRotations = new Map<number, number>();
  private vcpEntries: Array<{
    index: number;
    marker: L.Marker;
    labelMarker: L.Marker;
    leaderLine: L.Polyline;
    radius: number;
  }> = [];

  ngAfterViewInit(): void {
    this.initMap();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (!this.map) return;
    if (changes['waypoints']) {
      this.syncAnnotationsFromWaypoints();
    }
    if (changes['waypoints'] || changes['legs'] || changes['settings'] || changes['readOnly']) {
      this.updateVisuals();
    }
    if (changes['visualCheckPoints']) {
      this.vcpLabelOffsets.clear();
      this.vcpLabelRotations.clear();
    }
    if (changes['visualCheckPoints'] || changes['settings'] || changes['readOnly'] || changes['hasActivePlan']) {
      this.renderVisualCheckPoints();
    }
    if (changes['atisItems'] || changes['readOnly'] || changes['hasActivePlan']) {
      this.renderAtisItems();
    }
    if (changes['placingCheckPoint']) {
      this.updatePlacingCursor();
    }
    if (changes['mapFixed']) {
      this.updateMapZoomLock();
    }
    if (changes['printMode'] && this.printMode()) {
      this.resetPrintFrameForPreset(this.printPreset());
    }
    if (changes['activeBaseLayer']) {
      this.updateActiveBaseLayer();
    }
    if (changes['showIsraelCvfrPoints']) {
      this.toggleOverlayLayer(this.cvfrLayerGroup, this.showIsraelCvfrPoints());
    }
    if (changes['showIsraelCvfrRoutes']) {
      this.toggleOverlayLayer(this.cvfrRoutesLayerGroup, this.showIsraelCvfrRoutes());
    }
    if (changes['showNavDoghouses']) {
      this.toggleOverlayLayer(this.doghouseLayerGroup, this.showNavDoghouses());
    }
    if (changes['showWaypointDataBoxes']) {
      this.toggleOverlayLayer(this.wpDataBoxLayerGroup, this.showWaypointDataBoxes());
    }
    if (changes['showVisualCheckPoints']) {
      this.toggleOverlayLayer(this.vcpLayerGroup, this.showVisualCheckPoints());
    }
  }

  private toggleOverlayLayer(layer: L.LayerGroup, show: boolean): void {
    if (!this.map) return;
    if (show && !this.map.hasLayer(layer)) {
      this.map.addLayer(layer);
    } else if (!show && this.map.hasLayer(layer)) {
      this.map.removeLayer(layer);
    }
  }

  private updateActiveBaseLayer(): void {
    if (!this.map) return;
    const requested = this.activeBaseLayer();
    const newLayer = this.baseLayersMap[requested];
    if (newLayer && newLayer !== this.currentBaseLayer) {
      if (this.currentBaseLayer && this.map.hasLayer(this.currentBaseLayer)) {
        this.map.removeLayer(this.currentBaseLayer);
      }
      this.currentBaseLayer = newLayer;
      this.map.addLayer(newLayer);
    }
  }

  ngOnDestroy(): void {
    if (this.panZoomCooldownTimer) {
      clearTimeout(this.panZoomCooldownTimer);
      this.panZoomCooldownTimer = undefined;
    }
    if (this.map) {
      this.map.remove();
      this.map = undefined;
    }
  }

  private initMap(): void {
    const el = this.mapContainer().nativeElement;
    const wps = this.waypoints();
    const initialLat = wps[0]?.lat ?? 32.18;
    const initialLon = wps[0]?.lon ?? 34.83;

    // 1. Define requested Base Layers:
    // OpenStreetMap
    const osmLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    });

    // Google Maps Standard (Roadmap)
    const googleRoadmap = L.tileLayer('https://mt{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}', {
      subdomains: ['0', '1', '2', '3'],
      maxZoom: 20,
      attribution: '&copy; Google Maps',
    });

    // Google Terrain with labels (lyrs=p: terrain + roads/labels)
    const googleTerrainWithLabels = L.tileLayer('https://mt{s}.google.com/vt/lyrs=p&x={x}&y={y}&z={z}', {
      subdomains: ['0', '1', '2', '3'],
      maxZoom: 20,
      attribution: '&copy; Google Maps',
    });

    // Google Satellite without labels (lyrs=s: pure satellite imagery)
    const googleSatelliteNoLabels = L.tileLayer('https://mt{s}.google.com/vt/lyrs=s&x={x}&y={y}&z={z}', {
      subdomains: ['0', '1', '2', '3'],
      maxZoom: 20,
      attribution: '&copy; Google Maps',
    });

    // Google Satellite (Hybrid / Roads)
    const googleHybrid = L.tileLayer('https://mt{s}.google.com/vt/lyrs=y&x={x}&y={y}&z={z}', {
      subdomains: ['0', '1', '2', '3'],
      maxZoom: 20,
      attribution: '&copy; Google Maps',
    });

    const azureKey = (environment as any).azureMapsKey || '';
    const azureTileUrl = (tilesetId: string) =>
      `https://atlas.microsoft.com/map/tile?api-version=2024-04-01&tilesetId=${tilesetId}&zoom={z}&x={x}&y={y}&subscription-key=${azureKey}`;

    const azureSatellite = L.tileLayer(azureTileUrl('microsoft.imagery'), {
      maxZoom: 19,
      attribution: '&copy; Microsoft Azure Maps',
    });
    const azureRoad = L.tileLayer(azureTileUrl('microsoft.base.road'), {
      maxZoom: 19,
      attribution: '&copy; Microsoft Azure Maps',
    });
    const azureHybrid = L.layerGroup([
      L.tileLayer(azureTileUrl('microsoft.imagery'), {
        maxZoom: 19,
        attribution: '&copy; Microsoft Azure Maps',
      }),
      L.tileLayer(azureTileUrl('microsoft.base.hybrid.road'), {
        maxZoom: 19,
        attribution: '&copy; Microsoft Azure Maps',
      }),
    ]);

    this.baseLayersMap = {
      'Google Terrain': googleTerrainWithLabels,
      'Google Satellite': googleSatelliteNoLabels,
      'Google Maps': googleRoadmap,
      'Google Hybrid': googleHybrid,
      'Azure Satellite': azureSatellite,
      'Azure Hybrid': azureHybrid,
      'Azure Road': azureRoad,
      'OpenStreetMap': osmLayer,
    };

    const initialBase = this.baseLayersMap[this.activeBaseLayer()] || googleTerrainWithLabels;
    this.currentBaseLayer = initialBase;

    const initialLayers: L.Layer[] = [initialBase];
    if (this.showIsraelCvfrPoints()) initialLayers.push(this.cvfrLayerGroup);
    if (this.showIsraelCvfrRoutes()) initialLayers.push(this.cvfrRoutesLayerGroup);
    if (this.showNavDoghouses()) initialLayers.push(this.doghouseLayerGroup);
    if (this.showWaypointDataBoxes()) initialLayers.push(this.wpDataBoxLayerGroup);
    initialLayers.push(this.legTicksLayerGroup);
    initialLayers.push(this.legGuidesLayerGroup);
    initialLayers.push(this.atcSwitchLayerGroup);
    initialLayers.push(this.atisLayerGroup);
    if (this.showVisualCheckPoints()) initialLayers.push(this.vcpLayerGroup);

    this.map = L.map(el, {
      center: [initialLat, initialLon],
      zoom: 10,
      layers: initialLayers,
      zoomControl: false,
      zoomSnap: 0.25,
      zoomDelta: 0.25,
      wheelPxPerZoomLevel: 240,
      wheelDebounceTime: 120,
    });

    // Prevent trackpad/mouse inertia after panning from accidentally changing zoom
    this.map.on('dragstart', () => {
      if (this.panZoomCooldownTimer) {
        clearTimeout(this.panZoomCooldownTimer);
        this.panZoomCooldownTimer = undefined;
      }
      this.map?.scrollWheelZoom.disable();
    });
    this.map.on('dragend', () => {
      if (this.panZoomCooldownTimer) {
        clearTimeout(this.panZoomCooldownTimer);
      }
      this.panZoomCooldownTimer = setTimeout(() => {
        this.panZoomCooldownTimer = undefined;
        this.updateMapZoomLock();
      }, 400);
    });

    // Position controls nicely
    this.zoomControl = L.control.zoom({ position: 'topright' }).addTo(this.map);
    this.updateMapZoomLock();

    // Keep all annotation offsets (waypoint databoxes, doghouses, VCP labels) at a fixed pixel distance across zoom levels
    this.map.on('zoomend', () => {
      if (!this.map) return;
      const currentWps = this.waypoints();

      this.wpDataBoxEntries.forEach((entry) => {
        const anchor = L.latLng(entry.wp.lat, entry.wp.lon);
        const offset = this.wpDataBoxOffsets.get(entry.wpKey);
        const newPos = offset
          ? this.offsetToLatLng(anchor, offset)
          : this.getWpDataBoxDefaultPos(entry.wpIndex, currentWps);
        if (offset) {
          this.wpDataBoxPositions.set(entry.wpKey, newPos);
        }
        entry.marker.setLatLng(newPos);
        entry.leaderLine.setLatLngs([anchor, newPos]);
      });

      this.doghouseEntries.forEach((entry) => {
        const offset = this.doghouseOffsets.get(entry.legKey);
        const newPos = offset
          ? this.offsetToLatLng(entry.anchor, offset)
          : this.getDoghouseDefaultPos(entry.p1, entry.p2);
        if (offset) {
          this.doghousePositions.set(entry.legKey, newPos);
        }
        entry.marker.setLatLng(newPos);
        entry.leaderLine.setLatLngs([entry.anchor, newPos]);
      });

      this.vcpEntries.forEach((entry) => {
        const anchor = entry.marker.getLatLng();
        const offset = this.vcpLabelOffsets.get(entry.index) ?? { x: entry.radius + 42, y: -16 };
        const newPos = this.offsetToLatLng(anchor, offset);
        entry.labelMarker.setLatLng(newPos);
        entry.leaderLine.setLatLngs([anchor, newPos]);
      });

      this.renderLegTicks();
      this.renderLegGuides();
      this.updateZoomAltBadge();
    });
    this.map.on('moveend resize', () => this.updateZoomAltBadge());
    this.updateZoomAltBadge();

    // Build the CVFR points and routes layers
    this.buildCvfrPointsLayer();
    this.buildCvfrRoutesLayer();
    this.syncAnnotationsFromWaypoints();
    this.renderVisualCheckPoints();
    this.renderAtisItems();
    this.updatePlacingCursor();

    // Map click to add visual check point, ATIS switch, or waypoint
    this.map.on('click', (e: L.LeafletMouseEvent) => {
      this.layersMenuOpen.set(false);
      if (this.readOnly() || !this.hasActivePlan()) return;
      const lat = Number(e.latlng.lat.toFixed(5));
      const lon = Number(e.latlng.lng.toFixed(5));
      if (this.placingAtcSwitch() && this.placingAtisMode()) {
        this.atisItemAdded.emit({ lat, lon });
        return;
      }
      if (this.placingCheckPoint()) {
        const currentVcp = this.visualCheckPoints();
        this.checkPointAdded.emit({
          name: `VCP ${currentVcp.length + 1}`,
          lat,
          lon,
        });
        return;
      }
      if (!this.mapClickAdd()) return;
      const current = this.waypoints();
      const altFt = current.at(-1)?.altFt ?? 1500;
      const wp: Waypoint = {
        name: `WP${current.length + 1}`,
        lat,
        lon,
        altFt,
      };
      this.waypointAdded.emit(wp);
    });

    // Context menu / right click on map to remove last waypoint
    this.map.on('contextmenu', () => {
      if (this.readOnly() || !this.hasActivePlan()) return;
      const current = this.waypoints();
      if (current.length > 0) {
        this.waypointRemoved.emit(current.length - 1);
      }
    });

    this.updateVisuals();

    // Fit route bounds if waypoints exist
    if (wps.length >= 2) {
      const bounds = L.latLngBounds(wps.map(w => [w.lat, w.lon]));
      this.map.fitBounds(bounds, { padding: [50, 50], maxZoom: 12 });
    }

    setTimeout(() => {
      this.map?.invalidateSize();
    }, 100);
  }

  /**
   * Builds Israel AIP CVFR reporting points using the official symbology:
   * - Mandatory reporting point: Filled black triangle (▲)
   * - Optional reporting point: Outlined triangle (△ with transparent/white interior)
   * - ATC boundary change: Purple circle inside the triangle (🟣)
   */
  private buildCvfrPointsLayer(): void {
    this.cvfrLayerGroup.clearLayers();

    for (const pt of ISRAEL_CVFR_POINTS) {
      let svgHtml = '';
      const isAirportOrField = pt.type === 'airfield' || pt.type === 'airport';

      if (isAirportOrField) {
        // Standard airfield symbol: circle with horizontal lines on the sides (50% larger)
        // 24x18 SVG, centered at (12, 9)
        // Circle radius 8.25 (~8.2), horizontal wings/lines extending outwards on left and right
        svgHtml = `
          <svg width="24" height="18" viewBox="0 0 24 18" style="overflow: visible; display: block;">
            <!-- Horizontal wing lines on sides -->
            <line x1="0.5" y1="9" x2="3.75" y2="9" stroke="#000000" stroke-width="2.2" stroke-linecap="round"/>
            <line x1="20.25" y1="9" x2="23.5" y2="9" stroke="#000000" stroke-width="2.2" stroke-linecap="round"/>
            <!-- Empty circle: white/transparent fill, crisp black border -->
            <circle cx="12" cy="9" r="8.25" fill="#ffffff" fill-opacity="0.9" stroke="#000000" stroke-width="2"/>
          </svg>
        `;
      } else if (pt.mandatory) {
        // Filled black triangle (75% size)
        svgHtml = `
          <svg width="18" height="18" viewBox="0 0 18 18" style="overflow: visible; display: block;">
            <polygon points="9,2.25 16.5,15.75 1.5,15.75" fill="#000000" stroke="#ffffff" stroke-width="1.1" stroke-linejoin="round"/>
            ${pt.atcChange ? '<circle cx="9" cy="11.25" r="3.15" fill="#a855f7" stroke="#ffffff" stroke-width="0.9"/>' : ''}
          </svg>
        `;
      } else {
        // Outlined triangle with white/semi-trans fill (75% size)
        svgHtml = `
          <svg width="18" height="18" viewBox="0 0 18 18" style="overflow: visible; display: block;">
            <polygon points="9,2.25 16.5,15.75 1.5,15.75" fill="#ffffff" fill-opacity="0.85" stroke="#000000" stroke-width="1.8" stroke-linejoin="round"/>
            ${pt.atcChange ? '<circle cx="9" cy="11.25" r="3.15" fill="#a855f7" stroke="#000000" stroke-width="0.8"/>' : ''}
          </svg>
        `;
      }

      // Point label: Hebrew name (or ID if Hebrew name is missing)
      const labelText = pt.name || pt.id;

      const icon = L.divIcon({
        className: 'cvfr-marker-icon',
        html: `
          <div class="cvfr-symbol-wrapper" title="${pt.name} (${pt.id})">
            ${svgHtml}
            <span class="cvfr-point-label">${labelText}</span>
          </div>
        `,
        iconSize: [50, 30],
        iconAnchor: [25, isAirportOrField ? 9 : 11], // 9 for circle center, 11 for triangle centroid
      });

      const marker = L.marker([pt.lat, pt.lon], {
        icon,
        zIndexOffset: 100, // keep CVFR points prominent
      });

      // Tooltip content
      const badgeText = pt.mandatory ? 'Mandatory' : 'Optional';
      const badgeClass = pt.mandatory ? 'tt-badge mandatory' : 'tt-badge optional';
      const atcBadge = pt.atcChange ? '<div class="tt-atc">🟣 ATC Frequency Change</div>' : '';
      const altText = pt.altLimits ? `<div class="tt-alt">Alt: ${pt.altLimits}</div>` : '';
      const descText = pt.description ? `<div style="font-size: 11px; color: #cbd5e1; margin-top: 2px;">${pt.description}</div>` : '';

      marker.bindTooltip(`
        <div class="cvfr-tooltip">
          <div class="tt-title">
            <span>${pt.id}</span>
            <span class="${badgeClass}">${badgeText}</span>
          </div>
          <div class="tt-heb">${pt.name}</div>
          ${altText}
          ${descText}
          ${atcBadge}
          <div style="font-size: 10px; color: #94a3b8; margin-top: 3px;">Click to add to route</div>
        </div>
      `, {
        direction: 'top',
        offset: [0, -10],
      });

      // Click CVFR point: Add or snap to route (or place ATIS if in ATIS mode)
      marker.on('click', (e: L.LeafletMouseEvent) => {
        L.DomEvent.stopPropagation(e);
        if (this.readOnly() || !this.hasActivePlan()) return;
        if (this.placingAtcSwitch() && this.placingAtisMode()) {
          this.atisItemAdded.emit({ lat: pt.lat, lon: pt.lon });
          return;
        }
        const current = this.waypoints();
        // Parse altitude restriction if available
        let altFt = current.at(-1)?.altFt ?? 1500;
        if (pt.altLimits) {
          const match = pt.altLimits.match(/(\d+)/);
          if (match) {
            altFt = parseInt(match[1], 10);
          }
        }
        const wp: Waypoint = {
          name: pt.id,
          lat: pt.lat,
          lon: pt.lon,
          altFt,
        };
        this.waypointAdded.emit(wp);
      });

      this.cvfrLayerGroup.addLayer(marker);
    }
  }

  /**
   * Builds Israel AIP CVFR routes (airways):
   * - Civil CVFR routes: Solid sky-blue lines with interactive details
   * - Military/Army airways: Dashed amber lines
   * - ATC approval required: Purple dashed lines
   * - One-way airways: Directional indicators along the route
   */
  private buildCvfrRoutesLayer(): void {
    this.cvfrRoutesLayerGroup.clearLayers();

    // Map points by ID for quick name lookup
    const pointMap = new Map<string, CvfrReportingPoint>();
    for (const pt of ISRAEL_CVFR_POINTS) {
      pointMap.set(pt.id, pt);
    }

    for (const r of ISRAEL_CVFR_ROUTES) {
      const isArmy = r.armyAirway;
      const isAtc = r.onAtcApproval;
      const isOneWay = r.oneWay;

      // Color: if armyAirway is false => RGB(66, 148, 75), otherwise => RGB(58, 132, 200)
      const color = !isArmy ? 'rgb(66, 148, 75)' : 'rgb(58, 132, 200)';
      // If onAtcApproval is true => dashed line with clear spacing (dash 16px, space 14px)
      const dashArray = isAtc ? '16, 14' : undefined;

      const polyline = L.polyline(r.path, {
        color,
        weight: 8,
        opacity: 0.4,
        dashArray,
      });

      const fromPt = pointMap.get(r.from);
      const toPt = pointMap.get(r.to);
      const fromName = fromPt ? `${r.from} (${fromPt.name})` : r.from;
      const toName = toPt ? `${r.to} (${toPt.name})` : r.to;

      const altStr = r.fromAltitude === 0
        ? `Max ${r.toAltitude} FT`
        : `${r.fromAltitude} - ${r.toAltitude} FT`;

      let badgesHtml = '';
      if (isOneWay) {
        badgesHtml += `<span class="tt-badge" style="background:#1e3a8a;color:#dbeafe;">One Way</span>`;
      }
      if (isArmy) {
        badgesHtml += `<span class="tt-badge" style="background:#78350f;color:#fef3c7;">Military</span>`;
      }
      if (isAtc) {
        badgesHtml += `<span class="tt-badge" style="background:#581c87;color:#f3e8ff;">ATC Req.</span>`;
      }

      polyline.bindTooltip(`
        <div class="cvfr-tooltip">
          <div class="tt-title">
            <span>${r.from} ${isOneWay ? '➔' : '⇄'} ${r.to}</span>
            ${badgesHtml}
          </div>
          <div class="tt-heb">${fromName} ➔ ${toName}</div>
          <div class="tt-alt">Alt: ${altStr}</div>
          <div style="font-size: 11px; color: #94a3b8; margin-top: 2px;">
            Dist: ${r.distanceNm} NM &bull; HDG: ${r.startHeading}&deg; / ${r.endHeading}&deg;
          </div>
        </div>
      `, {
        sticky: true,
        direction: 'top',
        offset: [0, -10],
      });

      // Interactive hover highlights
      polyline.on('mouseover', () => {
        polyline.setStyle({ weight: 9, opacity: 0.8 });
      });
      polyline.on('mouseout', () => {
        polyline.setStyle({ weight: 8, opacity: 0.4 });
      });

      this.cvfrRoutesLayerGroup.addLayer(polyline);

      // If one-way and has arrow coordinates, add directional indicator
      if (isOneWay && r.arrowLat !== undefined && r.arrowLng !== undefined) {
        const rot = r.arrowHeading ?? r.startHeading ?? 0;
        const arrowIcon = L.divIcon({
          className: 'cvfr-route-arrow',
          html: `<div style="transform: rotate(${rot}deg); width: 14px; height: 14px; display: flex; align-items: center; justify-content: center;">
            <svg width="14" height="14" viewBox="0 0 24 24">
              <polygon points="12,2 22,22 12,17 2,22" fill="${color}" stroke="#ffffff" stroke-width="2"/>
            </svg>
          </div>`,
          iconSize: [14, 14],
          iconAnchor: [7, 7],
        });
        const arrowMarker = L.marker([r.arrowLat, r.arrowLng], {
          icon: arrowIcon,
          interactive: false,
        });
        this.cvfrRoutesLayerGroup.addLayer(arrowMarker);
      }
    }
  }

  private getDashArray(style: DashStyle): string | undefined {
    if (style === 'dashed') return '4, 4';
    if (style === 'dotted') return '2, 4';
    return undefined;
  }

  private updateVisuals(): void {
    if (!this.map) return;
    const wps = this.waypoints();
    const cfg = this.settings();

    // 1. Draw route polyline
    const coords: [number, number][] = wps.map(w => [w.lat, w.lon]);
    const routeDashArray = this.getDashArray(cfg.routeLineStyle);
    if (this.routeLine) {
      this.routeLine.setLatLngs(coords);
      this.routeLine.setStyle({
        color: cfg.routeLineColor,
        weight: cfg.routeLineWidth,
        dashArray: routeDashArray,
        opacity: 0.9,
      });
    } else {
      this.routeLine = L.polyline(coords, {
        color: cfg.routeLineColor,
        weight: cfg.routeLineWidth,
        dashArray: routeDashArray,
        opacity: 0.9,
      }).addTo(this.map);
    }

    // Render 1-minute leg ticks and midpoint/10° drift guides along the route
    this.renderLegTicks();
    this.renderLegGuides();

    // 2. Clear previous markers and databoxes
    this.wpMarkers.forEach(m => m.remove());
    this.wpMarkers = [];
    this.wpDataBoxLayerGroup.clearLayers();
    this.wpDataBoxEntries = [];
    this.atcSwitchLayerGroup.clearLayers();

    // Pre-calculate leg summaries for accurate waypoint ETEs
    const legSummaries = (this.legs() && this.legs().length === wps.length - 1)
      ? this.legs()
      : describeLegs(wps);

    // 3. Create interactive draggable waypoint markers & rotatable databoxes with leg ETE
    wps.forEach((wp, idx) => {
      const legEteSec = idx > 0 && legSummaries[idx - 1] ? legSummaries[idx - 1].eteSec : 0;
      const eteFormatted = this.formatEte(legEteSec, idx > 0);

      // A. Draggable empty circle marker (moves the waypoint lat/lon coordinates)
      const radius = cfg.waypointCircleRadius || 30;
      const diameter = radius * 2;
      const canEditWaypoint = !this.readOnly() && this.hasActivePlan();
      const canInteractWithBox = this.hasActivePlan() || this.readOnly();
      const icon = L.divIcon({
        className: 'wp-planner-marker',
        html: `<div class="wp-planner-circle" style="width: ${diameter}px; height: ${diameter}px; border-color: ${cfg.waypointFrameColor};"></div>`,
        iconSize: [diameter, diameter],
        iconAnchor: [radius, radius], // Center of circle
      });

      const marker = L.marker([wp.lat, wp.lon], {
        icon,
        draggable: canEditWaypoint,
        autoPan: canEditWaypoint,
        zIndexOffset: 500, // Route waypoints above CVFR icons
      }).addTo(this.map!);

      // Hover tooltip for quick altitude glance
      marker.bindTooltip(`WP ${idx + 1}: ${wp.name} (${Math.round(wp.altFt)} ft MSL)`, {
        direction: 'top',
        offset: [0, -10],
      });

      // B. Draggable & rotatable Waypoint DataBox with ETE under the name (enroute waypoints only, not airports)
      const wpKey = `${idx}_${wp.name}`;
      const isAirport = isAirportWaypoint(wp);
      let dataBoxMarker: L.Marker | null = null;
      let leaderLine: L.Polyline | null = null;

      if (!isAirport) {
        const wpLatLng = L.latLng(wp.lat, wp.lon);
        const defaultPos = this.getWpDataBoxDefaultPos(idx, wps);
        const cachedOffset = this.wpDataBoxOffsets.get(wpKey);
        let dataBoxPos: L.LatLng;
        if (cachedOffset) {
          dataBoxPos = this.offsetToLatLng(wpLatLng, cachedOffset);
          this.wpDataBoxPositions.set(wpKey, dataBoxPos);
        } else {
          dataBoxPos = this.wpDataBoxPositions.get(wpKey) ?? (wp.dataBoxPos ? L.latLng(wp.dataBoxPos.lat, wp.dataBoxPos.lon) : defaultPos);
          if (this.wpDataBoxPositions.has(wpKey) || wp.dataBoxPos) {
            const offset = this.latLngToOffset(wpLatLng, dataBoxPos);
            if (offset) this.wpDataBoxOffsets.set(wpKey, offset);
          }
        }
        const defaultRotation = this.getWpDataBoxDefaultRotation(idx, wps);
        const rotationDeg = this.wpDataBoxRotations.get(wpKey) ?? wp.dataBoxRotation ?? defaultRotation;
        const wpOpacity = (cfg.waypointOpacity > 1 ? cfg.waypointOpacity / 100 : cfg.waypointOpacity).toFixed(2);
        const textSize = cfg.waypointTextSize || 6;
        const wpWeight = cfg.waypointFontWeight === 'bold' ? '700' : (cfg.waypointFontWeight === 'semibold' ? '600' : '400');
        const wpTextColor = cfg.waypointTextColor || '#0f172a';

        // Dashed connector line between waypoint circle and databox (visible only while dragging)
        leaderLine = L.polyline([wpLatLng, dataBoxPos], {
          color: '#000000',
          weight: 1,
          dashArray: '4, 4',
          opacity: 0,
          interactive: false,
        });
        this.wpDataBoxLayerGroup.addLayer(leaderLine);

        // DataBox container HTML with orange rotation handle on bottom-right corner
        const handleHtml = canInteractWithBox
          ? `<span class="wp-databox-rotate-handle" title="Drag to rotate"></span>`
          : '';

        const dataBoxHtml = `
          <div class="wp-databox-wrapper">
            <div class="wp-databox-container" style="transform: rotate(${rotationDeg}deg); opacity: ${wpOpacity};">
              <div class="wp-databox-card" style="
                background: #ffffff;
                border: 1.5px solid ${cfg.waypointFrameColor};
                border-radius: 3px;
                padding: 2px 5px;
                font-size: ${textSize}px;
                font-family: system-ui, -apple-system, sans-serif;
                color: ${wpTextColor};
                box-shadow: 0 2px 6px rgba(0, 0, 0, 0.35);
                display: inline-flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                position: relative;
                white-space: nowrap;
                user-select: none;
              ">
                ${cfg.waypointShowName !== false ? `<span class="wp-databox-name" style="font-weight: ${wpWeight}; color: #0f172a; line-height: 1.2;">${wp.name}</span>` : ''}
                <span class="wp-databox-ete" style="color: #000000; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: ${Math.max(9, textSize - 1)}px; font-weight: ${wpWeight}; line-height: 1.2;">${eteFormatted}</span>
                ${handleHtml}
              </div>
            </div>
          </div>
        `;

        const dataBoxIcon = L.divIcon({
          className: 'wp-databox-icon',
          html: dataBoxHtml,
          iconSize: [0, 0],
          iconAnchor: [0, 0],
        });

        dataBoxMarker = L.marker(dataBoxPos, {
          icon: dataBoxIcon,
          draggable: canInteractWithBox,
          autoPan: canInteractWithBox,
          zIndexOffset: 600, // DataBox above markers
        });

        dataBoxMarker.on('dragstart', () => {
          leaderLine?.setStyle({ opacity: 0.85 });
        });

        dataBoxMarker.on('drag', (e: L.LeafletEvent) => {
          const pos = (e.target as L.Marker).getLatLng();
          leaderLine?.setLatLngs([marker.getLatLng(), pos]);
        });

        dataBoxMarker.on('dragend', (e: L.LeafletEvent) => {
          const pos = (e.target as L.Marker).getLatLng();
          const anchor = marker.getLatLng();
          leaderLine?.setLatLngs([anchor, pos]);
          leaderLine?.setStyle({ opacity: 0 });
          this.wpDataBoxPositions.set(wpKey, pos);
          const offset = this.latLngToOffset(anchor, pos);
          if (offset) this.wpDataBoxOffsets.set(wpKey, offset);
          if (!this.readOnly() && this.hasActivePlan()) {
            const rot = this.wpDataBoxRotations.get(wpKey) ?? wp.dataBoxRotation ?? defaultRotation;
            this.wpDataBoxRotations.set(wpKey, rot);
            this.wpDataBoxChanged.emit({
              wpIndex: idx,
              lat: Number(pos.lat.toFixed(6)),
              lon: Number(pos.lng.toFixed(6)),
              rotation: rot,
            });
          }
        });

        dataBoxMarker.bindTooltip(`
          <div class="cvfr-tooltip">
            <div class="tt-title">Waypoint ${idx + 1}: ${wp.name}</div>
            <div style="font-size: 11px; color: #cbd5e1; margin-top: 3px;">
              <strong>ETE:</strong> ${eteFormatted}<br/>
              <strong>Altitude:</strong> ${Math.round(wp.altFt)} ft MSL
            </div>
            <div style="font-size: 10px; color: #94a3b8; margin-top: 3px;">Drag box to reposition &bull; Drag orange dot to rotate</div>
          </div>
        `, {
          direction: 'top',
          offset: [0, -16],
        });

        this.wpDataBoxLayerGroup.addLayer(dataBoxMarker);
        if (canInteractWithBox) {
          this.attachWpDataBoxRotateHandle(dataBoxMarker, wpKey, idx);
        }

        this.wpDataBoxEntries.push({
          wpIndex: idx,
          wpKey,
          wp,
          marker: dataBoxMarker,
          leaderLine,
        });
      }

      // Drag event for waypoint circle marker
      marker.on('drag', (e: L.LeafletEvent) => {
        const pos = (e.target as L.Marker).getLatLng();
        if (dataBoxMarker && leaderLine) {
          if (!this.wpDataBoxPositions.has(wpKey) && this.map) {
            const currentWps = this.waypoints();
            const newDbPos = this.getWpDataBoxDefaultPos(idx, currentWps, pos);
            dataBoxMarker.setLatLng(newDbPos);
            leaderLine.setLatLngs([pos, newDbPos]);
          } else {
            leaderLine.setLatLngs([pos, dataBoxMarker.getLatLng()]);
          }
        }
      });

      marker.on('click', (e) => {
        if (this.placingAtcSwitch()) {
          L.DomEvent.stopPropagation(e);
          if (this.placingAtisMode()) {
            this.atisItemAdded.emit({ lat: wp.lat, lon: wp.lon });
          } else {
            this.atcSwitchRequested.emit(idx);
          }
        }
      });

      marker.on('dragend', (e) => {
        const pos = e.target.getLatLng();
        this.waypointMoved.emit({
          index: idx,
          lat: Number(pos.lat.toFixed(5)),
          lon: Number(pos.lng.toFixed(5)),
        });
      });

      if (wp.atcSwitch?.label) {
        const defaultSwPos = this.getAtcSwitchDefaultPos(idx, wps);
        const swPos = wp.atcSwitch.pos
          ? L.latLng(wp.atcSwitch.pos.lat, wp.atcSwitch.pos.lon)
          : defaultSwPos;
        const swRotation = this.atcSwitchRotations.get(idx) ?? wp.atcSwitch.rotation ?? this.getWpDataBoxDefaultRotation(idx, wps);
        this.atcSwitchRotations.set(idx, swRotation);
        const swLine = L.polyline([[wp.lat, wp.lon], swPos], {
          color: '#7c3aed',
          weight: 1.5,
          dashArray: '4, 4',
        });
        this.atcSwitchLayerGroup.addLayer(swLine);

        const safeLabel = wp.atcSwitch.label
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;');
        const atcTextSize = cfg.atcSwitchTextSize || 6;
        const atcTagSize = Math.max(5, atcTextSize - 1);
        const atcTextColor = cfg.atcSwitchTextColor || '#000000';
        const atcWeight = cfg.atcSwitchFontWeight === 'bold' ? '700' : (cfg.atcSwitchFontWeight === 'semibold' ? '600' : '400');
        const swRotateHandleHtml = canInteractWithBox ? '<div class="atc-switch-rotate-handle" title="Drag to rotate"></div>' : '';
        const swIcon = L.divIcon({
          className: 'atc-switch-icon',
          html: `<div class="atc-switch-wrapper" style="transform: rotate(${swRotation}deg); transform-origin: center;"><div class="atc-switch-card" style="font-size: ${atcTextSize}px; color: ${atcTextColor}; font-weight: ${atcWeight};"><span class="atc-switch-tag" style="font-size: ${atcTagSize}px;">ATC</span><span>${safeLabel}</span></div>${swRotateHandleHtml}</div>`,
          iconSize: [90, 16],
          iconAnchor: [45, 8],
        });
        const swMarker = L.marker(swPos, {
          icon: swIcon,
          draggable: canInteractWithBox,
          autoPan: canInteractWithBox,
          zIndexOffset: 560,
        });
        swMarker.on('drag', (e: L.LeafletEvent) => {
          swLine.setLatLngs([marker.getLatLng(), (e.target as L.Marker).getLatLng()]);
        });
        swMarker.on('dragend', (e: L.LeafletEvent) => {
          const p = (e.target as L.Marker).getLatLng();
          swLine.setLatLngs([marker.getLatLng(), p]);
          if (!this.readOnly() && this.hasActivePlan()) {
            const rot = this.atcSwitchRotations.get(idx) ?? swRotation;
            this.atcSwitchChanged.emit({
              wpIndex: idx,
              lat: Number(p.lat.toFixed(6)),
              lon: Number(p.lng.toFixed(6)),
              rotation: rot,
            });
          }
        });
        this.atcSwitchLayerGroup.addLayer(swMarker);
        if (canInteractWithBox) {
          this.attachAtcSwitchRotateHandle(swMarker, idx);
        }
      }

      this.wpMarkers.push(marker);
    });

    // 4. Create Navigation Doghouses for each leg
    this.doghouseLayerGroup.clearLayers();
    this.doghouseEntries = [];
    if (this.showDoghouses() && wps.length >= 2) {

      for (let i = 0; i < wps.length - 1; i++) {
        const p1 = wps[i];
        const p2 = wps[i + 1];
        const leg = legSummaries[i];
        if (!leg) continue;

        // Anchor on the leg line at 25% from start (closer to starting point)
        const anchorLat = p1.lat + (p2.lat - p1.lat) * 0.25;
        const anchorLon = p1.lon + (p2.lon - p1.lon) * 0.25;
        const anchorLatLng = L.latLng(anchorLat, anchorLon);
        const legKey = `${i}_${p1.name}_${p2.name}`;
        const defaultPos = this.getDoghouseDefaultPos(p1, p2);
        const cachedDhOffset = this.doghouseOffsets.get(legKey);
        let markerPos: L.LatLng;
        if (cachedDhOffset) {
          markerPos = this.offsetToLatLng(anchorLatLng, cachedDhOffset);
          this.doghousePositions.set(legKey, markerPos);
        } else {
          markerPos = this.doghousePositions.get(legKey) ?? (p1.doghousePos ? L.latLng(p1.doghousePos.lat, p1.doghousePos.lon) : defaultPos);
          if (this.doghousePositions.has(legKey) || p1.doghousePos) {
            const offset = this.latLngToOffset(anchorLatLng, markerPos);
            if (offset) this.doghouseOffsets.set(legKey, offset);
          }
        }

        const legAlt = leg.altFt ?? p1.legAltFt ?? p1.altFt;
        const hdgNumber = `${Math.round(leg.courseDeg)}°`;
        const eteFormatted = this.formatEte(leg.eteSec);
        const defaultRotation = this.getDoghouseDefaultRotation(p1, p2);
        const rotationDeg = this.doghouseRotations.get(legKey) ?? p1.doghouseRotation ?? defaultRotation;

        // Leader line: fixed dashed, 1px, black; visible only while dragging
        const leaderLine = L.polyline([anchorLatLng, markerPos], {
          color: '#000000',
          weight: 1,
          dashArray: '4, 4',
          opacity: 0,
          interactive: false,
        });
        this.doghouseLayerGroup.addLayer(leaderLine);

        const canInteractWithDoghouse = this.hasActivePlan() || this.readOnly();

        // Doghouse font size and weight calculations
        const baseFs = cfg.doghouseTextSize || 6;
        const hdgFs = baseFs;
        const altFs = Math.max(5, baseFs - 0.5);
        const distFs = Math.max(5, baseFs - 0.5);
        const eteFs = Math.max(5, baseFs - 0.5);
        const doghouseWeight = cfg.doghouseFontWeight === 'bold' ? '700' : (cfg.doghouseFontWeight === 'semibold' ? '600' : '400');
        const dhTextColor = cfg.doghouseTextColor || '#000000';

        // Frame stroke dasharray
        const frameStrokeDash = cfg.doghouseFrameStyle === 'dashed' ? 'stroke-dasharray="4, 3"' : (cfg.doghouseFrameStyle === 'dotted' ? 'stroke-dasharray="2, 2"' : '');
        const frameWidth = cfg.doghouseFrameWidth || 1.4;

        const dhScale = Math.max(0.5, Math.min(2.5, (cfg.doghouseSizePct ?? 100) / 100));
        const dhW = Math.round(42 * dhScale);
        const dhH = Math.round(54 * dhScale);
        const doghouseOpacityVal = (cfg.doghouseOpacity > 1 ? cfg.doghouseOpacity / 100 : cfg.doghouseOpacity).toFixed(2);
        const doghouseSvg = `
          <div class="nav-doghouse-container" style="transform: rotate(${rotationDeg}deg); opacity: ${doghouseOpacityVal};">
            <svg width="${dhW}" height="${dhH}" viewBox="0 0 34 44" style="overflow: visible; display: block;">
              <!-- Outer card background -->
              <path d="M 17,1 L 33,11 L 33,41 A 2,2 0 0,1 31,43 L 3,43 A 2,2 0 0,1 1,41 L 1,11 Z"
                    fill="#ffffff" stroke="${cfg.doghouseFrameColor}" stroke-width="${frameWidth}" ${frameStrokeDash} stroke-linejoin="round"/>

              <!-- Peaked attic header (Heading without leading zero) -->
              <path d="M 17,1 L 33,11 L 1,11 Z" fill="${cfg.doghouseFrameColor}"/>
              <text x="17" y="9.5" text-anchor="middle" fill="#ffffff" font-size="${hdgFs}" font-weight="${doghouseWeight}"
                    font-family="system-ui, -apple-system, sans-serif">${hdgNumber}</text>

              <!-- Row 1: ETE rectangle -->
              <line x1="1" y1="11" x2="33" y2="11" stroke="${cfg.doghouseFrameColor}" stroke-width="1" ${frameStrokeDash}/>
              <text x="17" y="19.5" text-anchor="middle" fill="${dhTextColor}" font-size="${eteFs}" font-weight="${doghouseWeight}"
                    font-family="system-ui, -apple-system, sans-serif">${eteFormatted}</text>

              <!-- Row 2: Altitude rectangle -->
              <line x1="1" y1="22" x2="33" y2="22" stroke="#e2e8f0" stroke-width="0.8"/>
              <text x="17" y="30.5" text-anchor="middle" fill="${dhTextColor}" font-size="${altFs}" font-weight="${doghouseWeight}"
                    font-family="system-ui, -apple-system, sans-serif">${Math.round(legAlt).toLocaleString()}'</text>

              <!-- Row 3: Distance rectangle (no NM suffix) -->
              <line x1="1" y1="33" x2="33" y2="33" stroke="#e2e8f0" stroke-width="0.8"/>
              <text x="17" y="41" text-anchor="middle" fill="${dhTextColor}" font-size="${distFs}" font-weight="${doghouseWeight}"
                    font-family="system-ui, -apple-system, sans-serif">${leg.distanceNm.toFixed(1)}</text>

              <!-- Orange rotation handle in bottom-right corner -->
              ${canInteractWithDoghouse ? `<circle class="nav-doghouse-rotate-handle" cx="32" cy="41.5" r="3"
                      fill="#f97316" stroke="#ffffff" stroke-width="1.2"
                      style="cursor: grab; pointer-events: all;">
                <title>Drag to rotate</title>
              </circle>` : ''}
            </svg>
          </div>
        `;

        const icon = L.divIcon({
          className: 'nav-doghouse-icon',
          html: doghouseSvg,
          iconSize: [dhW, dhH],
          iconAnchor: [Math.round(dhW / 2), Math.round(dhH / 2)],
        });

        const marker = L.marker(markerPos, {
          icon,
          draggable: canInteractWithDoghouse,
          autoPan: canInteractWithDoghouse,
          zIndexOffset: 400,
        });

        marker.on('dragstart', () => {
          leaderLine.setStyle({ opacity: 0.85 });
        });

        marker.on('drag', (e: L.LeafletEvent) => {
          const pos = (e.target as L.Marker).getLatLng();
          leaderLine.setLatLngs([anchorLatLng, pos]);
        });

        marker.on('dragend', (e: L.LeafletEvent) => {
          const pos = (e.target as L.Marker).getLatLng();
          leaderLine.setLatLngs([anchorLatLng, pos]);
          leaderLine.setStyle({ opacity: 0 });
          this.doghousePositions.set(legKey, pos);
          const offset = this.latLngToOffset(anchorLatLng, pos);
          if (offset) this.doghouseOffsets.set(legKey, offset);
          if (!this.readOnly() && this.hasActivePlan()) {
            const rot = this.doghouseRotations.get(legKey) ?? p1.doghouseRotation ?? defaultRotation;
            this.doghouseRotations.set(legKey, rot);
            this.doghouseChanged.emit({
              legIndex: i,
              lat: Number(pos.lat.toFixed(6)),
              lon: Number(pos.lng.toFixed(6)),
              rotation: rot,
            });
          }
        });

        marker.bindTooltip(`
          <div class="cvfr-tooltip">
            <div class="tt-title">Leg ${i + 1}: ${p1.name} ➔ ${p2.name}</div>
            <div style="font-size: 11px; color: #cbd5e1; margin-top: 3px;">
              <strong>Heading:</strong> ${hdgNumber}<br/>
              <strong>Altitude:</strong> ${Math.round(legAlt).toLocaleString()} ft<br/>
              <strong>Distance:</strong> ${leg.distanceNm.toFixed(1)} NM<br/>
              <strong>ETE:</strong> ${eteFormatted}
            </div>
            <div style="font-size: 10px; color: #94a3b8; margin-top: 3px;">Drag box to reposition &bull; Drag orange dot to rotate</div>
          </div>
        `, {
          direction: 'top',
          offset: [0, -36],
        });

        this.doghouseLayerGroup.addLayer(marker);
        if (canInteractWithDoghouse) {
          this.attachDoghouseRotateHandle(marker, legKey, i);
        }
        this.doghouseEntries.push({
          legKey,
          anchor: anchorLatLng,
          p1,
          p2,
          marker,
          leaderLine,
        });
      }
    }
  }

  private attachDoghouseRotateHandle(marker: L.Marker, legKey: string, legIndex: number): void {
    if (!this.hasActivePlan() && !this.readOnly()) return;
    const bindHandle = () => {
      const el = marker.getElement();
      if (!el) return;
      const handle = el.querySelector('.nav-doghouse-rotate-handle') as HTMLElement | null;
      const container = el.querySelector('.nav-doghouse-container') as HTMLElement | null;
      if (!handle || !container) return;

      L.DomEvent.disableClickPropagation(handle);
      L.DomEvent.disableScrollPropagation(handle);

      const onStart = (e: MouseEvent | TouchEvent) => {
        L.DomEvent.stopPropagation(e);
        L.DomEvent.preventDefault(e);

        marker.dragging?.disable();
        this.map?.dragging?.disable();

        const rect = container.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;
        // Base handle angle relative to center: dx = 48.5 - 26 = 22.5, dy = 68.5 - 36 = 32.5
        const baseHandleAngleDeg = Math.atan2(32.5, 22.5) * (180 / Math.PI);

        let activeRotation = this.doghouseRotations.get(legKey) ?? 0;

        const onMove = (moveEv: MouseEvent | TouchEvent) => {
          L.DomEvent.stopPropagation(moveEv);
          const clientX = 'touches' in moveEv ? moveEv.touches[0].clientX : (moveEv as MouseEvent).clientX;
          const clientY = 'touches' in moveEv ? moveEv.touches[0].clientY : (moveEv as MouseEvent).clientY;
          const mouseAngleDeg = Math.atan2(clientY - centerY, clientX - centerX) * (180 / Math.PI);
          let newRot = mouseAngleDeg - baseHandleAngleDeg;
          newRot = ((newRot % 360) + 360) % 360;
          activeRotation = Math.round(newRot);
          container.style.transform = `rotate(${activeRotation}deg)`;
        };

        const onEnd = (endEv: MouseEvent | TouchEvent) => {
          L.DomEvent.stopPropagation(endEv);
          window.removeEventListener('mousemove', onMove);
          window.removeEventListener('mouseup', onEnd);
          window.removeEventListener('touchmove', onMove);
          window.removeEventListener('touchend', onEnd);
          this.doghouseRotations.set(legKey, activeRotation);
          marker.dragging?.enable();
          this.map?.dragging?.enable();
          if (!this.readOnly() && this.hasActivePlan()) {
            const pos = marker.getLatLng();
            this.doghouseChanged.emit({
              legIndex,
              lat: Number(pos.lat.toFixed(6)),
              lon: Number(pos.lng.toFixed(6)),
              rotation: activeRotation,
            });
          }
        };

        window.addEventListener('mousemove', onMove, { passive: false });
        window.addEventListener('mouseup', onEnd);
        window.addEventListener('touchmove', onMove, { passive: false });
        window.addEventListener('touchend', onEnd);
      };

      handle.addEventListener('mousedown', onStart);
      handle.addEventListener('touchstart', onStart, { passive: false });
    };

    marker.on('add', bindHandle);
    setTimeout(bindHandle, 0);
  }


  private getDoghouseDefaultRotation(p1: Waypoint, p2: Waypoint): number {
    if (this.map) {
      const pt1 = this.map.latLngToLayerPoint([p1.lat, p1.lon]);
      const pt2 = this.map.latLngToLayerPoint([p2.lat, p2.lon]);
      const dx = pt2.x - pt1.x;
      const dy = pt2.y - pt1.y;
      if (Math.hypot(dx, dy) > 0.001) {
        // Heading angle in screen coordinate system (+x right, +y down).
        // 0 deg points upwards (-y direction).
        const angleDeg = Math.atan2(dx, -dy) * (180 / Math.PI);
        return Math.round(((angleDeg % 360) + 360) % 360);
      }
    }
    const brg = bearing(p1.lat, p1.lon, p2.lat, p2.lon);
    return Math.round(((brg % 360) + 360) % 360);
  }

  private getDoghouseDefaultPos(p1: Waypoint, p2: Waypoint): L.LatLng {
    if (this.map) {
      const pt1 = this.map.latLngToLayerPoint([p1.lat, p1.lon]);
      const pt2 = this.map.latLngToLayerPoint([p2.lat, p2.lon]);
      // Position closer to the leg starting point (at 25% along the leg):
      const anchorPoint = pt1.add(pt2.subtract(pt1).multiplyBy(0.25));
      const dx = pt2.x - pt1.x;
      const dy = pt2.y - pt1.y;
      const len = Math.hypot(dx, dy);
      if (len > 0.001) {
        // Unit normal 90 deg clockwise (right side of flight path): (nx, ny) = (-dy/len, dx/len)
        const nx = -dy / len;
        const ny = dx / len;
        return this.map.layerPointToLatLng(anchorPoint.add([nx * 50, ny * 50]));
      }
      return this.map.layerPointToLatLng(anchorPoint);
    }
    // Fallback if map not initialized yet
    const anchorLat = p1.lat + (p2.lat - p1.lat) * 0.25;
    const anchorLon = p1.lon + (p2.lon - p1.lon) * 0.25;
    const brg = bearing(p1.lat, p1.lon, p2.lat, p2.lon);
    const rightRad = ((brg + 90) % 360) * (Math.PI / 180);
    const distDeg = 0.005; // approx 500m
    return L.latLng(anchorLat + Math.cos(rightRad) * distDeg, anchorLon + Math.sin(rightRad) * distDeg);
  }

  private getWpDataBoxDefaultRotation(idx: number, wps: Waypoint[]): number {
    if (wps.length < 2) return 0;
    // Prefer outgoing leg, otherwise incoming leg
    if (idx < wps.length - 1) {
      return this.getDoghouseDefaultRotation(wps[idx], wps[idx + 1]);
    } else if (idx > 0) {
      return this.getDoghouseDefaultRotation(wps[idx - 1], wps[idx]);
    }
    return 0;
  }

  private getAtcSwitchDefaultPos(idx: number, wps: Waypoint[], customPos?: L.LatLng): L.LatLng {
    const wp = wps[idx];
    const wpLatLng = customPos ?? (wp ? L.latLng(wp.lat, wp.lon) : L.latLng(0, 0));
    const radius = this.settings()?.waypointCircleRadius || 30;
    const offsetPx = radius + 24;

    let p1 = wp;
    let p2 = wps[idx + 1];
    if (!p2 && idx > 0) {
      p1 = wps[idx - 1];
      p2 = wp;
    }

    if (this.map && p1 && p2) {
      const pt1 = this.map.latLngToLayerPoint([p1.lat, p1.lon]);
      const pt2 = this.map.latLngToLayerPoint([p2.lat, p2.lon]);
      const dx = pt2.x - pt1.x;
      const dy = pt2.y - pt1.y;
      const len = Math.hypot(dx, dy);
      if (len > 0.001) {
        // Right side of the route direction (opposite to Waypoint DataBox on the left)
        const nx = -dy / len;
        const ny = dx / len;
        const wpPt = this.map.latLngToLayerPoint(wpLatLng);
        return this.map.layerPointToLatLng(L.point(wpPt.x + nx * offsetPx, wpPt.y + ny * offsetPx));
      }
    }
    return L.latLng(wpLatLng.lat + 0.014, wpLatLng.lng + 0.014);
  }

  private getWpDataBoxDefaultPos(idx: number, wps: Waypoint[], customPos?: L.LatLng): L.LatLng {
    const wp = wps[idx];
    const wpLatLng = customPos ?? (wp ? L.latLng(wp.lat, wp.lon) : L.latLng(0, 0));
    const radius = this.settings()?.waypointCircleRadius || 30;
    const offsetPx = radius + 8; // Close to the waypoint circle border

    // Determine relevant leg reference for normal vector:
    // If outgoing leg exists (idx < wps.length - 1), use leg (wp -> wp+1).
    // Else use incoming leg (wp-1 -> wp).
    let p1 = wp;
    let p2 = wps[idx + 1];
    if (!p2 && idx > 0) {
      p1 = wps[idx - 1];
      p2 = wp;
    }

    if (this.map && p1 && p2) {
      const pt1 = this.map.latLngToLayerPoint([p1.lat, p1.lon]);
      const pt2 = this.map.latLngToLayerPoint([p2.lat, p2.lon]);
      const dx = pt2.x - pt1.x;
      const dy = pt2.y - pt1.y;
      const len = Math.hypot(dx, dy);
      if (len > 0.001) {
        // Normal to the LEFT of the leg direction (90 deg counter-clockwise in screen coords):
        // nx = dy / len, ny = -dx / len
        const nx = dy / len;
        const ny = -dx / len;
        const currentPt = this.map.latLngToLayerPoint(wpLatLng);
        return this.map.layerPointToLatLng(currentPt.add([nx * offsetPx, ny * offsetPx]));
      }
    }

    if (this.map) {
      // Default fallback if no leg: place to the left side of the circle (-x)
      const currentPt = this.map.latLngToLayerPoint(wpLatLng);
      return this.map.layerPointToLatLng(currentPt.add([-offsetPx, 0]));
    }

    // Fallback if map not initialized yet
    if (p1 && p2) {
      const brg = bearing(p1.lat, p1.lon, p2.lat, p2.lon);
      const leftRad = ((brg - 90 + 360) % 360) * (Math.PI / 180);
      const distDeg = 0.002;
      return L.latLng(wpLatLng.lat + Math.cos(leftRad) * distDeg, wpLatLng.lng + Math.sin(leftRad) * distDeg);
    }
    return L.latLng(wpLatLng.lat, wpLatLng.lng - 0.002);
  }

  private attachWpDataBoxRotateHandle(marker: L.Marker, wpKey: string, wpIndex: number): void {
    if (!this.hasActivePlan() && !this.readOnly()) return;
    const bindHandle = () => {
      const el = marker.getElement();
      if (!el) return;
      const handle = el.querySelector('.wp-databox-rotate-handle') as HTMLElement | null;
      const container = el.querySelector('.wp-databox-container') as HTMLElement | null;
      if (!handle || !container) return;

      L.DomEvent.disableClickPropagation(handle);
      L.DomEvent.disableScrollPropagation(handle);

      const onStart = (e: MouseEvent | TouchEvent) => {
        L.DomEvent.stopPropagation(e);
        L.DomEvent.preventDefault(e);

        marker.dragging?.disable();
        this.map?.dragging?.disable();

        const rect = container.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;

        const handleRect = handle.getBoundingClientRect();
        const handleCenterX = handleRect.left + handleRect.width / 2;
        const handleCenterY = handleRect.top + handleRect.height / 2;

        let activeRotation = this.wpDataBoxRotations.get(wpKey) ?? 0;
        const currentHandleAngleDeg = Math.atan2(handleCenterY - centerY, handleCenterX - centerX) * (180 / Math.PI);
        const baseHandleAngleDeg = currentHandleAngleDeg - activeRotation;

        const onMove = (moveEv: MouseEvent | TouchEvent) => {
          L.DomEvent.stopPropagation(moveEv);
          const clientX = 'touches' in moveEv ? moveEv.touches[0].clientX : (moveEv as MouseEvent).clientX;
          const clientY = 'touches' in moveEv ? moveEv.touches[0].clientY : (moveEv as MouseEvent).clientY;
          const mouseAngleDeg = Math.atan2(clientY - centerY, clientX - centerX) * (180 / Math.PI);
          let newRot = mouseAngleDeg - baseHandleAngleDeg;
          newRot = ((newRot % 360) + 360) % 360;
          activeRotation = Math.round(newRot);
          container.style.transform = `rotate(${activeRotation}deg)`;
        };

        const onEnd = (endEv: MouseEvent | TouchEvent) => {
          L.DomEvent.stopPropagation(endEv);
          window.removeEventListener('mousemove', onMove);
          window.removeEventListener('mouseup', onEnd);
          window.removeEventListener('touchmove', onMove);
          window.removeEventListener('touchend', onEnd);
          this.wpDataBoxRotations.set(wpKey, activeRotation);
          marker.dragging?.enable();
          this.map?.dragging?.enable();
          if (!this.readOnly() && this.hasActivePlan()) {
            const pos = marker.getLatLng();
            this.wpDataBoxChanged.emit({
              wpIndex,
              lat: Number(pos.lat.toFixed(6)),
              lon: Number(pos.lng.toFixed(6)),
              rotation: activeRotation,
            });
          }
        };

        window.addEventListener('mousemove', onMove, { passive: false });
        window.addEventListener('mouseup', onEnd);
        window.addEventListener('touchmove', onMove, { passive: false });
        window.addEventListener('touchend', onEnd);
      };

      handle.addEventListener('mousedown', onStart);
      handle.addEventListener('touchstart', onStart, { passive: false });
    };

    marker.on('add', bindHandle);
    setTimeout(bindHandle, 0);
  }

  private attachAtcSwitchRotateHandle(marker: L.Marker, wpIndex: number): void {
    if (!this.hasActivePlan() && !this.readOnly()) return;
    const bindHandle = () => {
      const el = marker.getElement();
      if (!el) return;
      const handle = el.querySelector('.atc-switch-rotate-handle') as HTMLElement | null;
      const container = el.querySelector('.atc-switch-wrapper') as HTMLElement | null;
      if (!handle || !container) return;

      L.DomEvent.disableClickPropagation(handle);
      L.DomEvent.disableScrollPropagation(handle);

      const onStart = (e: MouseEvent | TouchEvent) => {
        L.DomEvent.stopPropagation(e);
        L.DomEvent.preventDefault(e);
        marker.dragging?.disable();
        this.map?.dragging?.disable();

        const rect = container.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;
        const handleRect = handle.getBoundingClientRect();
        const handleCenterX = handleRect.left + handleRect.width / 2;
        const handleCenterY = handleRect.top + handleRect.height / 2;

        let activeRotation = this.atcSwitchRotations.get(wpIndex) ?? 0;
        const currentHandleAngleDeg = Math.atan2(handleCenterY - centerY, handleCenterX - centerX) * (180 / Math.PI);
        const baseHandleAngleDeg = currentHandleAngleDeg - activeRotation;

        const onMove = (moveEv: MouseEvent | TouchEvent) => {
          L.DomEvent.stopPropagation(moveEv);
          const clientX = 'touches' in moveEv ? moveEv.touches[0].clientX : (moveEv as MouseEvent).clientX;
          const clientY = 'touches' in moveEv ? moveEv.touches[0].clientY : (moveEv as MouseEvent).clientY;
          const mouseAngleDeg = Math.atan2(clientY - centerY, clientX - centerX) * (180 / Math.PI);
          let newRot = mouseAngleDeg - baseHandleAngleDeg;
          newRot = ((newRot % 360) + 360) % 360;
          activeRotation = Math.round(newRot);
          container.style.transform = `rotate(${activeRotation}deg)`;
        };

        const onEnd = (endEv: MouseEvent | TouchEvent) => {
          L.DomEvent.stopPropagation(endEv);
          window.removeEventListener('mousemove', onMove);
          window.removeEventListener('mouseup', onEnd);
          window.removeEventListener('touchmove', onMove);
          window.removeEventListener('touchend', onEnd);
          this.atcSwitchRotations.set(wpIndex, activeRotation);
          marker.dragging?.enable();
          this.map?.dragging?.enable();
          if (!this.readOnly() && this.hasActivePlan()) {
            const pos = marker.getLatLng();
            this.atcSwitchChanged.emit({
              wpIndex,
              lat: Number(pos.lat.toFixed(6)),
              lon: Number(pos.lng.toFixed(6)),
              rotation: activeRotation,
            });
          }
        };

        window.addEventListener('mousemove', onMove, { passive: false });
        window.addEventListener('mouseup', onEnd);
        window.addEventListener('touchmove', onMove, { passive: false });
        window.addEventListener('touchend', onEnd);
      };

      handle.addEventListener('mousedown', onStart);
      handle.addEventListener('touchstart', onStart, { passive: false });
    };

    marker.on('add', bindHandle);
    setTimeout(bindHandle, 0);
  }

  private renderLegTicks(): void {
    if (!this.map) return;
    this.legTicksLayerGroup.clearLayers();

    const wps = this.waypoints();
    if (wps.length < 2) return;

    const cfg = this.settings();
    const intervalMin = cfg?.legTickIntervalMin ?? 1;
    if (intervalMin <= 0) return;

    const intervalSec = intervalMin * 60;
    const legSummaries = (this.legs() && this.legs().length === wps.length - 1)
      ? this.legs()
      : describeLegs(wps);

    const tickColor = cfg?.routeLineColor || '#2563eb';
    const tickWeight = Math.max(2, (cfg?.routeLineWidth || 3.5) - 0.5);
    const oddHalfPx = 10; // 20px perpendicular tick (100% longer than original 10px)
    const evenHalfPx = oddHalfPx * 2; // Even tick numbers (2, 4, 6...) are twice as long

    for (let i = 0; i < wps.length - 1; i++) {
      const p1 = wps[i];
      const p2 = wps[i + 1];
      const leg = legSummaries[i];
      if (!leg || leg.eteSec <= 0) continue;

      const numTicks = Math.floor(leg.eteSec / intervalSec);
      if (numTicks <= 0) continue;

      const pt1 = this.map.latLngToLayerPoint([p1.lat, p1.lon]);
      const pt2 = this.map.latLngToLayerPoint([p2.lat, p2.lon]);
      const dx = pt2.x - pt1.x;
      const dy = pt2.y - pt1.y;
      const len = Math.hypot(dx, dy);
      if (len <= 0.001) continue;

      // Normal perpendicular to route line pointing to the right side of the track
      const nx = -dy / len;
      const ny = dx / len;

      for (let k = 1; k <= numTicks; k++) {
        const tSec = k * intervalSec;
        const frac = tSec / leg.eteSec;
        if (frac >= 0.999) continue;

        const tickMins = Math.round((tSec / 60) * 10) / 10;
        const isEvenTick = Math.abs(tickMins % 2) < 1e-6;
        const tickHalfPx = isEvenTick ? evenHalfPx : oddHalfPx;

        const centerLat = p1.lat + (p2.lat - p1.lat) * frac;
        const centerLon = p1.lon + (p2.lon - p1.lon) * frac;
        const centerPt = this.map.latLngToLayerPoint([centerLat, centerLon]);

        const pA = centerPt.add([nx * tickHalfPx, ny * tickHalfPx]);
        const pB = centerPt.subtract([nx * tickHalfPx, ny * tickHalfPx]);

        const latlngA = this.map.layerPointToLatLng(pA);
        const latlngB = this.map.layerPointToLatLng(pB);

        const tickLine = L.polyline([latlngA, latlngB], {
          color: tickColor,
          weight: tickWeight,
          opacity: 0.9,
          interactive: true,
        });

        const distSoFar = (leg.distanceNm * frac).toFixed(1);
        tickLine.bindTooltip(`${tickMins} min (${distSoFar} NM)`, {
          direction: 'top',
          offset: [0, -4],
        });

        this.legTicksLayerGroup.addLayer(tickLine);

        // Place minute number at the end of the time tick line on the right side
        const labelPt = centerPt.add([nx * (tickHalfPx + 8), ny * (tickHalfPx + 8)]);
        const labelMarker = L.marker(this.map.layerPointToLatLng(labelPt), {
          icon: L.divIcon({
            className: 'leg-minute-tick',
            html: `<span class="leg-tick-label" style="color: ${tickColor};">${tickMins}</span>`,
            iconSize: [0, 0],
            iconAnchor: [0, 0],
          }),
          interactive: false,
        });
        this.legTicksLayerGroup.addLayer(labelMarker);
      }
    }
  }

  private renderLegGuides(): void {
    if (!this.map) return;
    this.legGuidesLayerGroup.clearLayers();

    const wps = this.waypoints();
    if (wps.length < 2) return;

    const cfg = this.settings();
    const midColor = cfg?.legMidLineColor || '#000000';
    const midWeight = cfg?.legMidLineWidth ?? 2;
    const midDash = this.getDashArray(cfg?.legMidLineStyle || 'dashed');

    const driftColor = cfg?.legDriftLineColor || '#9333ea';
    const driftWeight = cfg?.legDriftLineWidth ?? 2;
    const driftDash = this.getDashArray(cfg?.legDriftLineStyle || 'dashed');

    const tan10 = Math.tan((10 * Math.PI) / 180);

    for (let i = 0; i < wps.length - 1; i++) {
      const p1 = wps[i];
      const p2 = wps[i + 1];
      const ll1 = L.latLng(p1.lat, p1.lon);
      const ll2 = L.latLng(p2.lat, p2.lon);

      const pt1 = this.map.latLngToLayerPoint(ll1);
      const pt2 = this.map.latLngToLayerPoint(ll2);
      const dx = pt2.x - pt1.x;
      const dy = pt2.y - pt1.y;
      const len = Math.hypot(dx, dy);
      if (len <= 1) continue;

      const nx = -dy / len;
      const ny = dx / len;
      const midPt = L.point((pt1.x + pt2.x) / 2, (pt1.y + pt2.y) / 2);
      const driftOffsetPx = (len / 2) * tan10;

      const midRightPt = midPt.add([nx * driftOffsetPx, ny * driftOffsetPx]);
      const midLeftPt = midPt.subtract([nx * driftOffsetPx, ny * driftOffsetPx]);

      const midRightLl = this.map.layerPointToLatLng(midRightPt);
      const midLeftLl = this.map.layerPointToLatLng(midLeftPt);

      // Perpendicular line at leg midpoint
      this.legGuidesLayerGroup.addLayer(
        L.polyline([midLeftLl, midRightLl], {
          color: midColor,
          weight: midWeight,
          dashArray: midDash,
          opacity: 0.85,
          interactive: false,
        })
      );

      // 10-degree drift line from start waypoint to midpoint line (one side)
      this.legGuidesLayerGroup.addLayer(
        L.polyline([ll1, midRightLl], {
          color: driftColor,
          weight: driftWeight,
          dashArray: driftDash,
          opacity: 0.85,
          interactive: false,
        })
      );

      // Opposite 10-degree drift line from end waypoint back to opposite side of midpoint line
      this.legGuidesLayerGroup.addLayer(
        L.polyline([ll2, midLeftLl], {
          color: driftColor,
          weight: driftWeight,
          dashArray: driftDash,
          opacity: 0.85,
          interactive: false,
        })
      );
    }
  }

  private syncAnnotationsFromWaypoints(): void {
    const wps = this.waypoints();
    this.wpDataBoxPositions.clear();
    this.wpDataBoxOffsets.clear();
    this.wpDataBoxRotations.clear();
    this.doghousePositions.clear();
    this.doghouseOffsets.clear();
    this.doghouseRotations.clear();

    wps.forEach((wp, idx) => {
      const wpKey = `${idx}_${wp.name}`;
      if (wp.dataBoxPos && Number.isFinite(wp.dataBoxPos.lat) && Number.isFinite(wp.dataBoxPos.lon)) {
        this.wpDataBoxPositions.set(wpKey, L.latLng(wp.dataBoxPos.lat, wp.dataBoxPos.lon));
      }
      if (wp.dataBoxRotation !== undefined && Number.isFinite(wp.dataBoxRotation)) {
        this.wpDataBoxRotations.set(wpKey, wp.dataBoxRotation);
      }
      if (idx < wps.length - 1) {
        const p2 = wps[idx + 1];
        const legKey = `${idx}_${wp.name}_${p2.name}`;
        if (wp.doghousePos && Number.isFinite(wp.doghousePos.lat) && Number.isFinite(wp.doghousePos.lon)) {
          this.doghousePositions.set(legKey, L.latLng(wp.doghousePos.lat, wp.doghousePos.lon));
        }
        if (wp.doghouseRotation !== undefined && Number.isFinite(wp.doghouseRotation)) {
          this.doghouseRotations.set(legKey, wp.doghouseRotation);
        }
      }
    });
  }

  private formatEte(eteSec: number, zeroAsDash = false): string {
    if (!isFinite(eteSec) || eteSec < 0) return '--:--';
    if (eteSec === 0 && zeroAsDash) return '--:--';
    const totalSec = Math.round(eteSec);
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    if (m >= 60) {
      const h = Math.floor(m / 60);
      const remM = m % 60;
      return `${h}h${String(remM).padStart(2, '0')}m`;
    }
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  private updateZoomAltBadge(): void {
    if (!this.map) return;
    const z = this.map.getZoom();
    const centerLat = this.map.getCenter().lat;
    const viewportH = Math.max(400, this.map.getSize().y || 800);
    const metersPerPx = (156543.03392 * Math.cos((centerLat * Math.PI) / 180)) / Math.pow(2, z);
    // Approximate eye altitude above ground for a 60° vertical FOV: 0.5 / tan(30°) ≈ 0.866
    const altM = 0.866025 * viewportH * metersPerPx;
    this.zoomLevel.set(Math.round(z * 100) / 100);
    this.viewAltFt.set(Math.max(0, Math.round(altM * 3.28084)));
    this.updateNmScaleBar(metersPerPx);
  }

  private updateNmScaleBar(metersPerPx: number): void {
    const niceNmSteps = [1, 2, 3, 4, 5, 6, 8, 10, 15, 20, 25, 50, 100];
    const pxPerNm = 1852 / Math.max(0.0001, metersPerPx);
    const targetBarPx = 110;
    let chosenNm = niceNmSteps[0];
    let bestDiff = Infinity;
    for (const nm of niceNmSteps) {
      const w = nm * pxPerNm;
      if (w >= 40 && w <= 220) {
        const diff = Math.abs(w - targetBarPx);
        if (diff < bestDiff) {
          bestDiff = diff;
          chosenNm = nm;
        }
      }
    }
    this.printScaleBarNm.set(chosenNm);
    this.printScaleBarPx.set(Math.max(30, Math.round(chosenNm * pxPerNm)));
    const tickCount = Math.min(25, Math.max(1, Math.round(chosenNm)));
    this.printScaleBarSegments.set(Array.from({ length: tickCount }, (_, i) => i));
  }

  focusPoint(lat: number, lon: number): void {
    if (!this.map) return;
    const preserveZoom = this.mapFixed() || this.zoomFixedByBadge();
    const targetZoom = preserveZoom ? this.map.getZoom() : 15;
    this.map.setView([lat, lon], targetZoom, { animate: true });
  }

  private updatePlacingCursor(): void {
    const container = this.map?.getContainer();
    if (!container) return;
    container.classList.toggle('vcp-placing-cursor', this.placingCheckPoint());
  }

  private updateMapZoomLock(): void {
    if (!this.map) return;
    const hideControls = this.mapFixed();
    const lockMouseZoom = hideControls || this.zoomFixedByBadge();
    if (lockMouseZoom) {
      this.map.scrollWheelZoom.disable();
      this.map.doubleClickZoom.disable();
      this.map.touchZoom.disable();
      this.map.boxZoom.disable();
      this.map.keyboard.disable();
    } else {
      this.map.scrollWheelZoom.enable();
      this.map.doubleClickZoom.enable();
      this.map.touchZoom.enable();
      this.map.boxZoom.enable();
      this.map.keyboard.enable();
    }
    const zoomEl = this.zoomControl?.getContainer();
    if (zoomEl) {
      zoomEl.style.display = hideControls ? 'none' : '';
    }
  }

  private offsetToLatLng(anchor: L.LatLng, offset: { x: number; y: number }): L.LatLng {
    if (!this.map) return anchor;
    const pt = this.map.latLngToLayerPoint(anchor);
    return this.map.layerPointToLatLng(pt.add([offset.x, offset.y]));
  }

  private latLngToOffset(anchor: L.LatLng, pos: L.LatLng): { x: number; y: number } | null {
    if (!this.map) return null;
    const aPt = this.map.latLngToLayerPoint(anchor);
    const pPt = this.map.latLngToLayerPoint(pos);
    return { x: pPt.x - aPt.x, y: pPt.y - aPt.y };
  }

  private renderAtisItems(): void {
    if (!this.map) return;
    this.atisLayerGroup.clearLayers();
    const items = this.atisItems() || [];
    const canInteract = !this.readOnly() && this.hasActivePlan();
    const atisRows = ['ATIS', 'RWY', 'WIND', 'VIS', 'SKY', 'TEMP', 'DEW', 'QNH', 'RADIO'];

    items.forEach((item, idx) => {
      const anchor = L.latLng(item.lat, item.lon);
      const tablePos = item.pos
        ? L.latLng(item.pos.lat, item.pos.lon)
        : item.tablePos
          ? L.latLng(item.tablePos.lat, item.tablePos.lon)
          : L.latLng(item.lat + 0.012, item.lon - 0.012);
      const rot = this.atisRotations.get(idx) ?? item.rotation ?? item.tableRotation ?? 0;
      this.atisRotations.set(idx, rot);

      const width = Math.max(90, Math.min(360, Math.round(item.width ?? 134)));
      const height = Math.max(110, Math.min(450, Math.round(item.height ?? 198)));
      const fontScale = Math.min(width / 134, height / 198);
      const fontSize = Math.max(7, Math.min(16, Math.round(10 * fontScale * 10) / 10));

      const line = L.polyline([anchor, tablePos], {
        color: '#7c3aed',
        weight: 1.5,
        dashArray: '4, 4',
      });
      this.atisLayerGroup.addLayer(line);

      const safeLabel = (item.label || 'ATIS')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      const rowsHtml = atisRows.map((r) => `<tr><td>${r}</td><td></td></tr>`).join('');
      const removeBtnHtml = canInteract ? '<button type="button" class="atis-table-remove-btn" title="Remove ATIS table">✕</button>' : '';
      const tableRotHandleHtml = canInteract ? '<div class="atis-table-rotate-handle" title="Drag to rotate"></div>' : '';
      const tableResizeHandleHtml = canInteract ? '<div class="atis-table-resize-handle" title="Drag to resize"></div>' : '';

      const tableIcon = L.divIcon({
        className: 'atis-table-icon',
        html: `<div class="atis-table-wrapper" style="transform: rotate(${rot}deg); transform-origin: center;"><div class="atis-table-card" style="width: ${width}px; height: ${height}px; font-size: ${fontSize}px;"><div class="atis-table-head"><span>${safeLabel}</span>${removeBtnHtml}</div><table class="atis-table"><tbody>${rowsHtml}</tbody></table></div>${tableRotHandleHtml}${tableResizeHandleHtml}</div>`,
        iconSize: [width, height],
        iconAnchor: [Math.round(width / 2), Math.round(height / 2)],
      });
      const tableMarker = L.marker(tablePos, {
        icon: tableIcon,
        draggable: canInteract,
        autoPan: canInteract,
        zIndexOffset: 565,
      });

      const bindRemove = () => {
        const el = tableMarker.getElement();
        const btn = el?.querySelector('.atis-table-remove-btn') as HTMLButtonElement | null;
        if (!btn) return;
        L.DomEvent.disableClickPropagation(btn);
        btn.onclick = (ev) => {
          ev.stopPropagation();
          this.atisItemRemoved.emit(idx);
        };
      };
      tableMarker.on('add', bindRemove);
      setTimeout(bindRemove, 0);

      tableMarker.on('drag', (e: L.LeafletEvent) => {
        line.setLatLngs([anchor, (e.target as L.Marker).getLatLng()]);
      });
      tableMarker.on('dragend', (e: L.LeafletEvent) => {
        const p = (e.target as L.Marker).getLatLng();
        line.setLatLngs([anchor, p]);
        if (canInteract) {
          this.atisItemChanged.emit({
            index: idx,
            pos: { lat: Number(p.lat.toFixed(6)), lon: Number(p.lng.toFixed(6)) },
            rotation: this.atisRotations.get(idx) ?? rot,
          });
        }
      });
      this.atisLayerGroup.addLayer(tableMarker);
      if (canInteract) {
        this.attachRotateHandleForMarker(
          tableMarker,
          '.atis-table-wrapper',
          '.atis-table-rotate-handle',
          () => this.atisRotations.get(idx) ?? rot,
          (nextRot, pos) => {
            this.atisRotations.set(idx, nextRot);
            this.atisItemChanged.emit({
              index: idx,
              pos: { lat: Number(pos.lat.toFixed(6)), lon: Number(pos.lng.toFixed(6)) },
              rotation: nextRot,
            });
          },
        );
        this.attachAtisTableResizeHandle(tableMarker, idx, width, height, () => this.atisRotations.get(idx) ?? rot);
      }
    });
  }

  private attachAtisTableResizeHandle(
    marker: L.Marker,
    index: number,
    initialWidth: number,
    initialHeight: number,
    getRotation: () => number,
  ): void {
    const bindHandle = () => {
      const el = marker.getElement();
      if (!el) return;
      const handle = el.querySelector('.atis-table-resize-handle') as HTMLElement | null;
      const card = el.querySelector('.atis-table-card') as HTMLElement | null;
      if (!handle || !card) return;

      L.DomEvent.disableClickPropagation(handle);
      L.DomEvent.disableScrollPropagation(handle);

      const onStart = (e: MouseEvent | TouchEvent) => {
        L.DomEvent.stopPropagation(e);
        L.DomEvent.preventDefault(e);
        marker.dragging?.disable();
        this.map?.dragging?.disable();

        const startX = 'touches' in e ? e.touches[0].clientX : (e as MouseEvent).clientX;
        const startY = 'touches' in e ? e.touches[0].clientY : (e as MouseEvent).clientY;
        const startW = card.offsetWidth || initialWidth;
        const startH = card.offsetHeight || initialHeight;
        let currentW = startW;
        let currentH = startH;

        const rad = (getRotation() * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);

        const onMove = (moveEv: MouseEvent | TouchEvent) => {
          L.DomEvent.stopPropagation(moveEv);
          const clientX = 'touches' in moveEv ? moveEv.touches[0].clientX : (moveEv as MouseEvent).clientX;
          const clientY = 'touches' in moveEv ? moveEv.touches[0].clientY : (moveEv as MouseEvent).clientY;
          const dx = clientX - startX;
          const dy = clientY - startY;
          const localDx = dx * cos + dy * sin;
          const localDy = -dx * sin + dy * cos;

          currentW = Math.max(90, Math.min(360, Math.round(startW + localDx)));
          currentH = Math.max(110, Math.min(450, Math.round(startH + localDy)));
          const fontScale = Math.min(currentW / 134, currentH / 198);
          const fontSize = Math.max(7, Math.min(16, Math.round(10 * fontScale * 10) / 10));

          card.style.width = `${currentW}px`;
          card.style.height = `${currentH}px`;
          card.style.fontSize = `${fontSize}px`;
        };

        const onEnd = (endEv: MouseEvent | TouchEvent) => {
          L.DomEvent.stopPropagation(endEv);
          window.removeEventListener('mousemove', onMove);
          window.removeEventListener('mouseup', onEnd);
          window.removeEventListener('touchmove', onMove);
          window.removeEventListener('touchend', onEnd);
          marker.dragging?.enable();
          this.map?.dragging?.enable();
          this.atisItemChanged.emit({
            index,
            width: currentW,
            height: currentH,
          });
        };

        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onEnd);
        window.addEventListener('touchmove', onMove, { passive: false });
        window.addEventListener('touchend', onEnd);
      };

      handle.addEventListener('mousedown', onStart);
      handle.addEventListener('touchstart', onStart, { passive: false });
    };

    marker.on('add', bindHandle);
    setTimeout(bindHandle, 0);
  }

  private attachRotateHandleForMarker(
    marker: L.Marker,
    containerSel: string,
    handleSel: string,
    getInitialRotation: () => number,
    onComplete: (nextRotation: number, pos: L.LatLng) => void,
  ): void {
    const bindHandle = () => {
      const el = marker.getElement();
      if (!el) return;
      const handle = el.querySelector(handleSel) as HTMLElement | null;
      const container = el.querySelector(containerSel) as HTMLElement | null;
      if (!handle || !container) return;

      L.DomEvent.disableClickPropagation(handle);
      L.DomEvent.disableScrollPropagation(handle);

      const onStart = (e: MouseEvent | TouchEvent) => {
        L.DomEvent.stopPropagation(e);
        L.DomEvent.preventDefault(e);
        marker.dragging?.disable();
        this.map?.dragging?.disable();

        const rect = container.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;
        const handleRect = handle.getBoundingClientRect();
        const handleCenterX = handleRect.left + handleRect.width / 2;
        const handleCenterY = handleRect.top + handleRect.height / 2;

        let activeRotation = getInitialRotation();
        const currentHandleAngleDeg = Math.atan2(handleCenterY - centerY, handleCenterX - centerX) * (180 / Math.PI);
        const baseHandleAngleDeg = currentHandleAngleDeg - activeRotation;

        const onMove = (moveEv: MouseEvent | TouchEvent) => {
          L.DomEvent.stopPropagation(moveEv);
          const clientX = 'touches' in moveEv ? moveEv.touches[0].clientX : (moveEv as MouseEvent).clientX;
          const clientY = 'touches' in moveEv ? moveEv.touches[0].clientY : (moveEv as MouseEvent).clientY;
          const mouseAngleDeg = Math.atan2(clientY - centerY, clientX - centerX) * (180 / Math.PI);
          let newRot = mouseAngleDeg - baseHandleAngleDeg;
          newRot = ((newRot % 360) + 360) % 360;
          activeRotation = Math.round(newRot);
          container.style.transform = `rotate(${activeRotation}deg)`;
        };

        const onEnd = (endEv: MouseEvent | TouchEvent) => {
          L.DomEvent.stopPropagation(endEv);
          window.removeEventListener('mousemove', onMove);
          window.removeEventListener('mouseup', onEnd);
          window.removeEventListener('touchmove', onMove);
          window.removeEventListener('touchend', onEnd);
          marker.dragging?.enable();
          this.map?.dragging?.enable();
          onComplete(activeRotation, marker.getLatLng());
        };

        window.addEventListener('mousemove', onMove, { passive: false });
        window.addEventListener('mouseup', onEnd);
        window.addEventListener('touchmove', onMove, { passive: false });
        window.addEventListener('touchend', onEnd);
      };

      handle.addEventListener('mousedown', onStart);
      handle.addEventListener('touchstart', onStart, { passive: false });
    };

    marker.on('add', bindHandle);
    setTimeout(bindHandle, 0);
  }

  private renderVisualCheckPoints(): void {
    if (!this.map) return;
    this.vcpLayerGroup.clearLayers();
    this.vcpEntries = [];
    const cfg = this.settings();
    const radius = Math.max(4, cfg.vcpCircleRadius || 12);
    const diameter = radius * 2;
    const color = cfg.vcpColor || '#f97316';
    const canEdit = !this.readOnly() && this.hasActivePlan();
    const canInteract = this.hasActivePlan() || this.readOnly();

    this.visualCheckPoints().forEach((vcp, idx) => {
      const vcpLatLng = L.latLng(vcp.lat, vcp.lon);
      const resizeHandleHtml = canEdit
        ? `<span class="vcp-circle-resize-handle" title="Drag to resize visual check point circle"></span>`
        : '';
      const icon = L.divIcon({
        className: 'vcp-planner-marker',
        html: `<div class="vcp-planner-circle" style="position: relative; width: ${diameter}px; height: ${diameter}px; border: 2.5px solid ${color}; background: ${color}33;">${resizeHandleHtml}</div>`,
        iconSize: [diameter, diameter],
        iconAnchor: [radius, radius],
      });

      const marker = L.marker(vcpLatLng, {
        icon,
        draggable: canEdit,
        autoPan: canEdit,
        zIndexOffset: 450,
      });

      if (canEdit) {
        this.attachVcpCircleResizeHandle(marker);
      }

      marker.bindTooltip(`VCP ${idx + 1}: ${vcp.name}${vcp.eta ? ` (${vcp.eta})` : ''}`, {
        direction: 'top',
        offset: [0, -radius],
      });

      // Keep label at a fixed pixel offset from the VCP circle across zoom levels
      const defaultOffset = { x: radius + 42, y: -16 };
      let labelPos: L.LatLng;
      if (this.vcpLabelOffsets.has(idx)) {
        labelPos = this.offsetToLatLng(vcpLatLng, this.vcpLabelOffsets.get(idx)!);
      } else if (vcp.labelPos) {
        labelPos = L.latLng(vcp.labelPos.lat, vcp.labelPos.lon);
        const offset = this.latLngToOffset(vcpLatLng, labelPos);
        if (offset) this.vcpLabelOffsets.set(idx, offset);
      } else {
        labelPos = this.offsetToLatLng(vcpLatLng, defaultOffset);
        this.vcpLabelOffsets.set(idx, defaultOffset);
      }
      const rotationDeg = this.vcpLabelRotations.get(idx) ?? vcp.labelRotation ?? 0;

      // Dashed 1px black connector line (hidden by default, visible while dragging)
      const leaderLine = L.polyline([vcpLatLng, labelPos], {
        color: '#000000',
        weight: 1,
        dashArray: '4, 4',
        opacity: 0,
        interactive: false,
      });
      this.vcpLayerGroup.addLayer(leaderLine);

      const handleHtml = canInteract
        ? `<span class="vcp-label-rotate-handle" title="Drag to rotate"></span>`
        : '';
      const vcpTextSize = cfg.vcpTextSize || 6;
      const vcpEtaSize = Math.max(5, vcpTextSize - 0.5);
      const vcpWeight = cfg.vcpFontWeight === 'bold' ? '700' : (cfg.vcpFontWeight === 'semibold' ? '600' : '400');
      const vcpTextColor = cfg.vcpTextColor || '#0f172a';
      const etaText = vcp.eta ? `<span style="color: #b45309; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: ${vcpEtaSize}px; line-height: 1.2;">${vcp.eta}</span>` : '';
      const labelHtml = `
        <div class="vcp-label-wrapper">
          <div class="vcp-label-container" style="transform: rotate(${rotationDeg}deg);">
            <div style="
              background: #ffffff;
              border: 1.5px solid ${color};
              border-radius: 3px;
              padding: 2px 5px;
              font-size: ${vcpTextSize}px;
              font-family: system-ui, -apple-system, sans-serif;
              color: ${vcpTextColor};
              box-shadow: 0 2px 6px rgba(0, 0, 0, 0.3);
              display: inline-flex;
              flex-direction: column;
              align-items: center;
              position: relative;
              white-space: nowrap;
              user-select: none;
            ">
              <span style="font-weight: ${vcpWeight}; line-height: 1.2;">${vcp.name}</span>
              ${etaText}
              ${handleHtml}
            </div>
          </div>
        </div>
      `;

      const labelIcon = L.divIcon({
        className: 'vcp-label-icon',
        html: labelHtml,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });

      const labelMarker = L.marker(labelPos, {
        icon: labelIcon,
        draggable: canInteract,
        autoPan: canInteract,
        zIndexOffset: 550,
      });

      labelMarker.on('dragstart', () => {
        leaderLine.setStyle({ opacity: 0.85 });
      });
      labelMarker.on('drag', (e: L.LeafletEvent) => {
        const pos = (e.target as L.Marker).getLatLng();
        leaderLine.setLatLngs([marker.getLatLng(), pos]);
      });
      labelMarker.on('dragend', (e: L.LeafletEvent) => {
        const pos = (e.target as L.Marker).getLatLng();
        const anchor = marker.getLatLng();
        leaderLine.setLatLngs([anchor, pos]);
        leaderLine.setStyle({ opacity: 0 });
        const offset = this.latLngToOffset(anchor, pos);
        if (offset) this.vcpLabelOffsets.set(idx, offset);
        if (canEdit) {
          const rot = this.vcpLabelRotations.get(idx) ?? vcp.labelRotation ?? rotationDeg;
          this.checkPointLabelChanged.emit({
            index: idx,
            lat: Number(pos.lat.toFixed(6)),
            lon: Number(pos.lng.toFixed(6)),
            rotation: rot,
          });
        }
      });

      if (canInteract) {
        this.attachVcpLabelRotateHandle(labelMarker, idx, rotationDeg, canEdit);
      }

      if (canEdit) {
        marker.on('dragstart', () => {
          leaderLine.setStyle({ opacity: 0.85 });
        });
        marker.on('drag', (e: L.LeafletEvent) => {
          const pos = (e.target as L.Marker).getLatLng();
          leaderLine.setLatLngs([pos, labelMarker.getLatLng()]);
        });
        marker.on('dragend', (e: L.LeafletEvent) => {
          const pos = (e.target as L.Marker).getLatLng();
          leaderLine.setLatLngs([pos, labelMarker.getLatLng()]);
          leaderLine.setStyle({ opacity: 0 });
          this.checkPointMoved.emit({
            index: idx,
            lat: Number(pos.lat.toFixed(5)),
            lon: Number(pos.lng.toFixed(5)),
          });
        });
      }

      this.vcpLayerGroup.addLayer(marker);
      this.vcpLayerGroup.addLayer(labelMarker);
      this.vcpEntries.push({
        index: idx,
        marker,
        labelMarker,
        leaderLine,
        radius,
      });
    });
  }

  private attachVcpLabelRotateHandle(marker: L.Marker, idx: number, initialRot: number, canEdit: boolean): void {
    const bindHandle = () => {
      const el = marker.getElement();
      if (!el) return;
      const handle = el.querySelector('.vcp-label-rotate-handle') as HTMLElement | null;
      const container = el.querySelector('.vcp-label-container') as HTMLElement | null;
      if (!handle || !container) return;

      L.DomEvent.disableClickPropagation(handle);
      L.DomEvent.disableScrollPropagation(handle);

      const onStart = (e: MouseEvent | TouchEvent) => {
        L.DomEvent.stopPropagation(e);
        L.DomEvent.preventDefault(e);
        marker.dragging?.disable();
        this.map?.dragging?.disable();

        const rect = container.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;
        const handleRect = handle.getBoundingClientRect();
        const handleCenterX = handleRect.left + handleRect.width / 2;
        const handleCenterY = handleRect.top + handleRect.height / 2;

        let activeRotation = this.vcpLabelRotations.get(idx) ?? initialRot;
        const currentHandleAngleDeg = Math.atan2(handleCenterY - centerY, handleCenterX - centerX) * (180 / Math.PI);
        const baseHandleAngleDeg = currentHandleAngleDeg - activeRotation;

        const onMove = (moveEv: MouseEvent | TouchEvent) => {
          L.DomEvent.stopPropagation(moveEv);
          const clientX = 'touches' in moveEv ? moveEv.touches[0].clientX : (moveEv as MouseEvent).clientX;
          const clientY = 'touches' in moveEv ? moveEv.touches[0].clientY : (moveEv as MouseEvent).clientY;
          const mouseAngleDeg = Math.atan2(clientY - centerY, clientX - centerX) * (180 / Math.PI);
          let newRot = mouseAngleDeg - baseHandleAngleDeg;
          newRot = ((newRot % 360) + 360) % 360;
          activeRotation = Math.round(newRot);
          container.style.transform = `rotate(${activeRotation}deg)`;
        };

        const onEnd = (endEv: MouseEvent | TouchEvent) => {
          L.DomEvent.stopPropagation(endEv);
          window.removeEventListener('mousemove', onMove);
          window.removeEventListener('mouseup', onEnd);
          window.removeEventListener('touchmove', onMove);
          window.removeEventListener('touchend', onEnd);
          marker.dragging?.enable();
          this.map?.dragging?.enable();

          this.vcpLabelRotations.set(idx, activeRotation);
          if (canEdit) {
            const pos = marker.getLatLng();
            this.checkPointLabelChanged.emit({
              index: idx,
              lat: Number(pos.lat.toFixed(6)),
              lon: Number(pos.lng.toFixed(6)),
              rotation: activeRotation,
            });
          }
        };

        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onEnd);
        window.addEventListener('touchmove', onMove, { passive: false });
        window.addEventListener('touchend', onEnd);
      };

      handle.addEventListener('mousedown', onStart);
      handle.addEventListener('touchstart', onStart, { passive: false });
    };

    marker.on('add', bindHandle);
    setTimeout(bindHandle, 0);
  }


  private attachVcpCircleResizeHandle(marker: L.Marker): void {
    const bindHandle = () => {
      const el = marker.getElement();
      if (!el) return;
      const handle = el.querySelector('.vcp-circle-resize-handle') as HTMLElement | null;
      const circle = el.querySelector('.vcp-planner-circle') as HTMLElement | null;
      if (!handle || !circle) return;

      L.DomEvent.disableClickPropagation(handle);
      L.DomEvent.disableScrollPropagation(handle);

      const onStart = (e: MouseEvent | TouchEvent) => {
        L.DomEvent.stopPropagation(e);
        L.DomEvent.preventDefault(e);
        marker.dragging?.disable();
        this.map?.dragging?.disable();

        const rect = circle.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;
        let currentRadius = Math.round(rect.width / 2);

        const onMove = (moveEv: MouseEvent | TouchEvent) => {
          L.DomEvent.stopPropagation(moveEv);
          const clientX = 'touches' in moveEv ? moveEv.touches[0].clientX : (moveEv as MouseEvent).clientX;
          const clientY = 'touches' in moveEv ? moveEv.touches[0].clientY : (moveEv as MouseEvent).clientY;
          const dist = Math.hypot(clientX - centerX, clientY - centerY);
          currentRadius = Math.max(4, Math.min(60, Math.round(dist)));
          const d = currentRadius * 2;
          circle.style.width = `${d}px`;
          circle.style.height = `${d}px`;
        };

        const onEnd = (endEv: MouseEvent | TouchEvent) => {
          L.DomEvent.stopPropagation(endEv);
          window.removeEventListener('mousemove', onMove);
          window.removeEventListener('mouseup', onEnd);
          window.removeEventListener('touchmove', onMove);
          window.removeEventListener('touchend', onEnd);
          marker.dragging?.enable();
          this.map?.dragging?.enable();
          this.vcpCircleRadiusChanged.emit(currentRadius);
        };

        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onEnd);
        window.addEventListener('touchmove', onMove, { passive: false });
        window.addEventListener('touchend', onEnd);
      };

      handle.addEventListener('mousedown', onStart);
      handle.addEventListener('touchstart', onStart, { passive: false });
    };

    marker.on('add', bindHandle);
    setTimeout(bindHandle, 0);
  }

}
