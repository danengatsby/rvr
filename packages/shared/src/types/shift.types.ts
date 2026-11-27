import type { SHIFT_STATUSES } from '../constants/index.js';

export type ShiftStatus = (typeof SHIFT_STATUSES)[number];

export type ShiftTemplate = {
  id: string;
  name: string;
  startHour: number;
  endHour: number;
  daysOfWeek: number[];
  minDrivers: number;
  createdAt: string;
  updatedAt?: string;
};

export type Shift = {
  id: string;
  driverId: string;
  driverName?: string;
  vehicleId?: string;
  vehiclePlate?: string;
  templateId?: string;
  templateName?: string;
  startTime: string;
  endTime: string;
  actualStart?: string;
  actualEnd?: string;
  status: ShiftStatus;
  notes?: string;
  createdAt: string;
  updatedAt?: string;
};
