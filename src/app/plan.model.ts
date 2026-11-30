import { AtisSwitchItem, VisualCheckPoint, Waypoint } from './route';
import { Speeds, Wind } from './flight';

export interface NavigationPlan {
  id?: string;
  name: string;
  description?: string;
  authorName: string;
  authorEmail?: string;
  ownerUid: string;
  createdAt: string; // ISO 8601
  updatedAt: string; // ISO 8601
  isPublic: boolean;
  speeds: Speeds;
  wind: Wind;
  waypoints: Waypoint[];
  visualCheckPoints?: VisualCheckPoint[];
  atisItems?: AtisSwitchItem[];
}
