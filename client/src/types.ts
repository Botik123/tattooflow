/** Общие типы данных, которые возвращает API. */

export type BookingStatus = 'PLANNED' | 'CONFIRMED' | 'DONE' | 'CANCELLED' | 'NO_SHOW';
export type DepositStatus = 'PENDING' | 'PAID' | 'REFUNDED';
/** Рабочий процесс записи: студия мастера или кресло коворкинга. */
export type BookingPlace = 'STUDIO' | 'COWORKING';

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
  place: BookingPlace;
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
  place: BookingPlace;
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

/** Кресло в коворкинге администратора со статистикой на день. */
export interface AdminSeat {
  id: string;
  name: string;
  busyHours: number;
  reservationsCount: number;
  bookingsCount: number;
}

export interface AdminSeatsResponse {
  workspace: { id: string; name: string };
  date: string;
  seats: AdminSeat[];
}

/** Слот сетки администратора: с указанием, кто и чем занят. */
export interface AdminSlot {
  start: string;
  busy: boolean;
  kind?: 'booking' | 'reservation';
  masterEmail?: string;
  clientName?: string | null;
  label?: string;
}

export interface AdminReservation {
  id: string;
  masterEmail: string;
  startAt: string;
  endAt: string;
}

export interface AdminWorkspaceDay {
  date: string;
  workspace: { id: string; name: string };
  grid: Array<{ start: string; end: string }>;
  seats: Array<{
    seatId: string;
    seatName: string;
    slots: AdminSlot[];
    reservations: AdminReservation[];
  }>;
}

/** Мастер в графике коворкинга. */
export interface MasterScheduleEntry {
  masterEmail: string;
  hours: number;
  items: Array<{
    kind: 'booking' | 'reservation';
    seatName: string | null;
    startAt: string;
    endAt: string;
  }>;
}

export interface MastersScheduleResponse {
  date: string;
  masters: MasterScheduleEntry[];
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

/** Студия мастера — отдельный рабочий процесс (сеансы без кресла). */
export interface Studio {
  id: string;
  masterId: string;
  name: string;
  address: string | null;
  description: string | null;
  openAt: string;
  closeAt: string;
}

export interface StudioStats {
  bookingsCount: number;
  upcomingCount: number;
  completedCount: number;
  revenue: number;
  clientsCount: number;
}

export interface StudioResponse {
  studio: Studio;
  stats: StudioStats;
}

export interface StudioBookingItem {
  id: string;
  clientName: string;
  clientPhone: string | null;
  serviceName: string;
  startAt: string;
  endAt: string;
  duration: number;
  price: number;
  status: BookingStatus;
  depositAmount: number;
  depositStatus: DepositStatus;
}

export interface StudioSchedule {
  date: string;
  openAt: string;
  closeAt: string;
  bookings: StudioBookingItem[];
  busy: Array<{ start: string; end: string }>;
  freeSlots: string[];
}