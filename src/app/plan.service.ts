import { Injectable } from '@angular/core';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
  Timestamp,
} from 'firebase/firestore';
import { db } from './firebase';
import { NavigationPlan } from './plan.model';
import { Waypoint } from './route';

function cleanWaypoint(w: Waypoint): any {
  const wp: any = {
    name: String(w.name || 'WP').slice(0, 100),
    lat: Number(w.lat),
    lon: Number(w.lon),
    altFt: Math.round(Number(w.altFt)),
  };
  if (w.groundFt !== undefined && Number.isFinite(w.groundFt)) {
    wp.groundFt = Math.round(w.groundFt);
  }
  if (w.legAltFt !== undefined && Number.isFinite(w.legAltFt)) {
    wp.legAltFt = Math.max(0, Math.min(60000, Math.round(w.legAltFt)));
  }
  if (Array.isArray(w.runways) && w.runways.length > 0) {
    wp.runways = w.runways.map(Number).filter((r) => Number.isFinite(r));
  }
  if (w.dataBoxPos && Number.isFinite(w.dataBoxPos.lat) && Number.isFinite(w.dataBoxPos.lon)) {
    wp.dataBoxPos = {
      lat: Number(w.dataBoxPos.lat.toFixed(6)),
      lon: Number(w.dataBoxPos.lon.toFixed(6)),
    };
  }
  if (w.dataBoxRotation !== undefined && Number.isFinite(w.dataBoxRotation)) {
    wp.dataBoxRotation = Math.round(w.dataBoxRotation);
  }
  if (w.doghousePos && Number.isFinite(w.doghousePos.lat) && Number.isFinite(w.doghousePos.lon)) {
    wp.doghousePos = {
      lat: Number(w.doghousePos.lat.toFixed(6)),
      lon: Number(w.doghousePos.lon.toFixed(6)),
    };
  }
  if (w.doghouseRotation !== undefined && Number.isFinite(w.doghouseRotation)) {
    wp.doghouseRotation = Math.round(w.doghouseRotation);
  }
  if (w.atcSwitch && typeof w.atcSwitch.label === 'string' && w.atcSwitch.label.trim()) {
    const sw: NonNullable<Waypoint['atcSwitch']> = {
      label: w.atcSwitch.label.trim().slice(0, 80),
    };
    if (w.atcSwitch.pos && Number.isFinite(w.atcSwitch.pos.lat) && Number.isFinite(w.atcSwitch.pos.lon)) {
      sw.pos = {
        lat: Number(w.atcSwitch.pos.lat.toFixed(6)),
        lon: Number(w.atcSwitch.pos.lon.toFixed(6)),
      };
    }
    if (w.atcSwitch.rotation !== undefined && Number.isFinite(w.atcSwitch.rotation)) {
      sw.rotation = Math.round(w.atcSwitch.rotation);
    }
    wp.atcSwitch = sw;
  }
  return wp;
}

function cleanPlanData(plan: Partial<NavigationPlan>): any {
  const data: any = {
    name: String(plan.name || 'Untitled Plan').slice(0, 100),
    authorName: String(plan.authorName || 'Pilot').slice(0, 100),
    ownerUid: String(plan.ownerUid),
    isPublic: plan.isPublic !== undefined ? Boolean(plan.isPublic) : true,
    speeds: {
      cruiseKt: Number(plan.speeds?.cruiseKt ?? 110),
      climbKt: Number(plan.speeds?.climbKt ?? 75),
    },
    wind: {
      dirDeg: Number(plan.wind?.dirDeg ?? 0),
      kt: Number(plan.wind?.kt ?? 0),
    },
    waypoints: (plan.waypoints || []).map(cleanWaypoint),
  };
  if (plan.description) {
    data.description = String(plan.description).slice(0, 500);
  }
  if (plan.authorEmail) {
    data.authorEmail = String(plan.authorEmail).slice(0, 100);
  }
  if (Array.isArray(plan.visualCheckPoints)) {
    data.visualCheckPoints = plan.visualCheckPoints.slice(0, 100).map((v) => {
      const cleanVcp: any = {
        name: String(v.name || 'VCP').slice(0, 100),
        lat: Number(Number(v.lat).toFixed(6)),
        lon: Number(Number(v.lon).toFixed(6)),
      };
      if (typeof v.eta === 'string' && v.eta.trim()) {
        cleanVcp.eta = v.eta.trim().slice(0, 10);
      }
      if (v.labelPos && Number.isFinite(v.labelPos.lat) && Number.isFinite(v.labelPos.lon)) {
        cleanVcp.labelPos = {
          lat: Number(v.labelPos.lat.toFixed(6)),
          lon: Number(v.labelPos.lon.toFixed(6)),
        };
      }
      if (v.labelRotation !== undefined && Number.isFinite(v.labelRotation)) {
        cleanVcp.labelRotation = Math.round(v.labelRotation);
      }
      return cleanVcp;
    });
  }
  if (Array.isArray(plan.atisItems)) {
    data.atisItems = plan.atisItems.slice(0, 50).map((a) => {
      const cleanAtis: any = {
        label: String(a.label || 'ATIS').trim().slice(0, 80),
        lat: Number(Number(a.lat).toFixed(6)),
        lon: Number(Number(a.lon).toFixed(6)),
      };
      if (a.pos && Number.isFinite(a.pos.lat) && Number.isFinite(a.pos.lon)) {
        cleanAtis.pos = {
          lat: Number(a.pos.lat.toFixed(6)),
          lon: Number(a.pos.lon.toFixed(6)),
        };
      }
      if (a.rotation !== undefined && Number.isFinite(a.rotation)) {
        cleanAtis.rotation = Math.round(a.rotation);
      }
      if (a.width !== undefined && Number.isFinite(a.width)) {
        cleanAtis.width = Math.round(a.width);
      }
      if (a.height !== undefined && Number.isFinite(a.height)) {
        cleanAtis.height = Math.round(a.height);
      }
      if (a.tablePos && Number.isFinite(a.tablePos.lat) && Number.isFinite(a.tablePos.lon)) {
        cleanAtis.tablePos = {
          lat: Number(a.tablePos.lat.toFixed(6)),
          lon: Number(a.tablePos.lon.toFixed(6)),
        };
      }
      if (a.tableRotation !== undefined && Number.isFinite(a.tableRotation)) {
        cleanAtis.tableRotation = Math.round(a.tableRotation);
      }
      return cleanAtis;
    });
  }
  return data;
}

function toIsoString(val: any): string {
  if (!val) return new Date().toISOString();
  if (typeof val.toDate === 'function') {
    return val.toDate().toISOString();
  }
  if (val instanceof Date) {
    return val.toISOString();
  }
  return String(val);
}

function withTimeout<T>(promise: Promise<T>, timeoutMs = 12000, opName = 'Operation'): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(
        () => reject(new Error(`${opName} timed out after ${timeoutMs / 1000}s. Check Firestore connection and rules.`)),
        timeoutMs
      )
    ),
  ]);
}

@Injectable({
  providedIn: 'root',
})
export class PlanService {
  private readonly plansCollection = collection(db, 'plans');

  async getPlan(id: string): Promise<NavigationPlan | null> {
    const ref = doc(db, 'plans', id);
    const snap = await withTimeout(getDoc(ref), 10000, 'Loading plan');
    if (!snap.exists()) {
      return null;
    }
    const data = snap.data();
    return {
      id: snap.id,
      ...data,
      createdAt: toIsoString(data['createdAt']),
      updatedAt: toIsoString(data['updatedAt']),
    } as NavigationPlan;
  }

  async createPlan(plan: Omit<NavigationPlan, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> {
    const docRef = doc(this.plansCollection);
    const now = Timestamp.now();
    const clean = cleanPlanData(plan);
    const data = {
      ...clean,
      createdAt: now,
      updatedAt: now,
    };
    await withTimeout(setDoc(docRef, data), 12000, 'Saving plan');
    return docRef.id;
  }

  async updatePlan(id: string, updates: Partial<NavigationPlan>): Promise<void> {
    const ref = doc(db, 'plans', id);
    const clean = cleanPlanData(updates);
    // ownerUid and createdAt are strictly immutable per firestore.rules
    delete clean.ownerUid;
    delete clean.createdAt;
    clean.updatedAt = Timestamp.now();
    await withTimeout(updateDoc(ref, clean), 12000, 'Updating plan');
  }

  async listUserPlans(ownerUid: string): Promise<NavigationPlan[]> {
    const q = query(this.plansCollection, where('ownerUid', '==', ownerUid));
    const snap = await withTimeout(getDocs(q), 10000, 'Loading user plans');
    const plans: NavigationPlan[] = [];
    snap.forEach((d) => {
      const data = d.data();
      plans.push({
        id: d.id,
        ...data,
        createdAt: toIsoString(data['createdAt']),
        updatedAt: toIsoString(data['updatedAt']),
      } as NavigationPlan);
    });
    // In-memory sort by updatedAt descending so no composite index is strictly required
    plans.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    return plans;
  }

  async deletePlan(id: string): Promise<void> {
    const ref = doc(db, 'plans', id);
    await withTimeout(deleteDoc(ref), 10000, 'Deleting plan');
  }
}
