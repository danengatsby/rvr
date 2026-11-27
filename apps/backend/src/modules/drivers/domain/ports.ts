import type {
  DriverAvatarCreateInput,
  DriverCreateInput,
  DriverDocumentCreateInput,
  DriverRecord,
  DriverStatus,
  RideRecord,
} from '@/types/models.types';

export type DriverStoredAvatarInput = DriverAvatarCreateInput & {
  storageKey: string;
  downloadUrl: string;
};

export type DriverStoredDocumentInput = DriverDocumentCreateInput & {
  documentId: string;
  storageKey: string;
  downloadUrl: string;
};

export interface DriverRepositoryPort {
  findMany(page?: number, pageSize?: number): Promise<{
    items: DriverRecord[];
    total: number;
    page: number;
    pageSize: number;
  }>;
  findById(id: string): Promise<DriverRecord | null>;
  update(id: string, payload: Partial<DriverCreateInput>): Promise<DriverRecord>;
  setVehicle(id: string, vehicleId?: string): Promise<DriverRecord>;
  setAvailability(id: string, status: DriverStatus): Promise<DriverRecord>;
}

export interface DriverRideReadRepositoryPort {
  findByDriverId(driverId: string): Promise<RideRecord[]>;
}

export interface DriverWriteTransactionPort {
  updateDriver(id: string, payload: Partial<DriverCreateInput>): Promise<DriverRecord>;
  setVehicle(id: string, vehicleId?: string): Promise<DriverRecord>;
  setAvailability(id: string, status: DriverStatus): Promise<DriverRecord>;
  setAvatar(id: string, payload: DriverStoredAvatarInput): Promise<DriverRecord>;
  addDocument(id: string, payload: DriverStoredDocumentInput): Promise<DriverRecord>;
}
