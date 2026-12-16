/** Общие типы данных, которые возвращает API. */

export type BookingStatus = 'PLANNED' | 'CONFIRMED' | 'DONE' | 'CANCELLED' | 'NO_SHOW';
export type DepositStatus = 'PENDING' | 'PAID' | 'REFUNDED';

export interface Booking {
  id: string;
  clientId: string;
  clientName: string;
  clientPhone: string | null;
  serviceId: string;
  serviceName: string;
  duration: number;
  price: number;
  startAt: string;
  endAt: string;
  status: BookingStatus;
  depositAmount: number;
  depositStatus: DepositStatus;
  seatId: string | null;
  seatName: string | null;
}

export interface Seat {
  id: string;
  name: string;
  workspace?: { id: string; name: string };
}

export interface ClientSummary {
  id: string;
  phone: string | null;
  social: string | null;
  notes: string | null;
  sessionsCount: number;
  lastVisitAt: string | null;
  totalSpent: number;
}

export interface ClientSession {
  id: string;
  serviceName: string;
  price: number;
  duration: number;
  startAt: string;
  endAt: string;
  status: BookingStatus;
  seatName: string | null;
  depositAmount: number;
  depositStatus: DepositStatus;
}

export interface ClientCard extends ClientSummary {
  sessions: ClientSession[];
}

export interface WorkspaceSlot {
  start: string;
  busy: boolean;
}

export interface WorkspaceSeatRow {
  seatId: string;
  seatName: string;
  workspaceName: string;
  slots: WorkspaceSlot[];
}

export interface WorkspaceDay {
  date: string;
  grid: Array<{ start: string; end: string }>;
  seats: WorkspaceSeatRow[];
}

export interface NotificationItem {
  id: string;
  message: string;
  date: string;
}

export interface CurrentUser {
  id: string;
  email: string;
  role: 'MASTER' | 'CLIENT' | 'ADMIN';
}

export interface MasterProfile {
  id: string;
  email: string;
  bio: string | null;
  portfolio: string[];
  socials: Record<string, string> | null;
  priceList: Record<string, number> | null;
}