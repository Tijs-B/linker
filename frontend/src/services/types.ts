import type { LineString, MultiPolygon, Point, Polygon } from 'geojson';

export enum Direction {
  RED = 'R',
  BLUE = 'B',
}

export enum MemberType {
  AGENDA = 'Agenda',
  COORDINATIE = 'Coordinatie',
  RODE_KRUIS = 'Rode Kruis',
  HANDIGE_HARRY = 'Handige Harry',
  WEIDE = 'Weide',
  BUS = 'Bus',
  BASISBITCH = 'Basisbitch',
}

export enum PositionSource {
  MINISITE_API = 'minisite_api',
  GEODYNAMICS_API = 'geodynamics_api',
  MANUAL = 'manual',
  PHONE_GPS = 'phone_gps',
}

export const BUS_LOCATION = 'Bus';

export enum EventDay {
  SATURDAY = 'saturday',
  SUNDAY = 'sunday',
}

export enum NotificationType {
  TRACKER_OFFLINE = 'tracker_offline',
  TRACKER_FAR_AWAY = 'tracker_far_away',
  TRACKER_SOS = 'tracker_sos',
  TRACKER_LOW_BATTERY = 'tracker_low_battery',
  TRACKER_IN_FORBIDDEN_AREA = 'tracker_in_forbidden_area',
}

export interface Position {
  id: number;
  timestamp: string;
  point: Point;
  source: PositionSource;
  organization_member: number | null;
  team: number | null;
}

export interface CreatePhoneGpsPosition {
  token: string;
  timestamp: string;
  point: Point;
}

export interface Tracker {
  id: number;
  tracker_id: string;
  tracker_name: string;
  is_online: boolean;
  last_log_datetime: string | null;
  battery_percentage: number | null;
}

export interface ContactPerson {
  id: number;
  name: string;
  phone_number: string;
  email_address: string;
  is_favorite: boolean;
  team: number;
}

export interface TeamNote {
  id: number;
  team: number;
  created: string;
  text: string;
  author: string | null;
}

export interface TeamSafetyLog {
  id: number;
  created: string;
  created_by: string | null;
  location: string;
}

export interface Team {
  id: number;
  direction: Direction;
  number: number;
  name: string;
  chiro: string;
  tracker: number | null;
  contact_persons: ContactPerson[];
  team_notes: TeamNote[];
  last_safety_location: string;
  last_safety_location_updated_at: string | null;
  last_safety_location_updated_by: string | null;
  nb_members: number;
  pickup_point: number | null;
  pickup_assigned_at: string | null;
  bus: number | null;
  code: string;
  fiche: number | null;
  weide: number | null;
  tocht: number | null;
  basis: number | null;
  forbidden_area: number | null;
  last_position_point: Point | null;
  last_position_timestamp: string | null;
  last_position_source: PositionSource | null;
  is_online: boolean;
  tracker_url: string | null;
  destination: Point | null;
  destination_message: string;
  location_sharing_enabled: boolean;
}

export interface TeamTrackerPage {
  destination: Point | null;
  destination_message: string;
  location_sharing_enabled: boolean;
}

export interface PhoneGpsInfo extends TeamTrackerPage {
  label: string;
}

export interface OrganizationMember {
  id: number;
  tracker: number | null;
  name: string;
  code: string;
  phone_number: string;
  member_type: MemberType;
  fiche: number | null;
  weide: number | null;
  tocht: number | null;
  basis: number | null;
  forbidden_area: number | null;
  last_position_point: Point | null;
  last_position_timestamp: string | null;
  last_position_source: PositionSource | null;
  is_online: boolean;
  tracker_url: string | null;
}

export interface Tocht {
  id: number;
  identifier: string;
  order: number | null;
  is_alternative: boolean;
  route: LineString;
}

export interface Fiche {
  id: number;
  order: number;
  point: Point;
  tocht: number;
  display_name: string;
}

export interface Weide {
  id: number;
  identifier: string;
  name: string;
  tocht: number | null;
  polygon: Polygon;
  slotweide: boolean;
}

export interface Zijweg {
  id: number;
  geom: LineString;
}

export interface MapNote {
  id: number;
  created: string;
  updated: string;
  content: string;
  point: Point;
  author: string | null;
}

export interface PickupPoint {
  id: number;
  name: string;
  point: Point;
  created: string;
}

export interface Basis {
  id: number;
  point: Point;
}

export interface ForbiddenArea {
  id: number;
  description: string;
  route_allowed: boolean;
  area: MultiPolygon;
}

export interface CheckpointLog {
  id: number;
  arrived: string;
  left: string | null;
  fiche: number;
  team: number;
}

interface SingleStat {
  average: number;
  median: number | null;
  nb_teams: number;
}

interface TeamStat {
  fiches: Record<number, number>;
  fullTochten: Record<number, number>;
  partialTochten: Record<number, number>;
  avgFicheDeviation: number | null;
  avgFullTochtDeviation: number | null;
  avgPartialTochtDeviation: number | null;
}

export interface Stats {
  fiches: Record<number, Record<Direction, SingleStat>>;
  fullTochten: Record<number, Record<Direction, SingleStat>>;
  partialTochten: Record<number, Record<Direction, SingleStat>>;
  teams: Record<number, TeamStat>;
}

interface AwardNominee {
  team: number;
  value: number;
}

export type Award =
  | { award: 'most_km' | 'fewest_km' | 'most_fiches'; nominees: AwardNominee[] }
  | {
      award: 'fastest_tocht';
      nominees: (AwardNominee & { tocht: number; duration: number; median: number })[];
    }
  | { award: 'longest_day'; nominees: (AwardNominee & { date: string })[] }
  | {
      award: 'first_on_slotweide' | 'last_on_slotweide';
      nominees: { team: number; value: string }[];
    };

export interface LoginUser {
  username: string;
  password: string;
}

export interface User {
  username: string | null;
  permissions: string[];
  is_staff: boolean;
}

export interface EventState {
  day: EventDay;
}

export interface Notification {
  id: number;
  notification_type: NotificationType;
  sent: string;
  tracker: number | null;
  team: number | null;
  read: boolean;
  severity: number;
  resolved: string | null;
}
