import type { VehicleCreateInput, VehicleDocumentCreateInput, VehicleRecord } from '@/types/models.types';

export type VehicleStoredDocumentInput = VehicleDocumentCreateInput & {
  documentId: string;
  storageKey: string;
  downloadUrl: string;
};

export interface FleetRepositoryPort {
  findAll(): Promise<VehicleRecord[]>;
  findMany(page?: number, pageSize?: number): Promise<{
    items: VehicleRecord[];
    total: number;
    page: number;
    pageSize: number;
  }>;
  findById(id: string): Promise<VehicleRecord | null>;
  create(payload: VehicleCreateInput): Promise<VehicleRecord>;
  update(id: string, payload: Partial<VehicleCreateInput>): Promise<VehicleRecord>;
  softDelete(id: string): Promise<VehicleRecord>;
  findExpiring(withinDays?: number): Promise<VehicleRecord[]>;
  getStats(): Promise<{
    total: number;
    active: number;
    inReview: number;
  }>;
}

export interface FleetWriteTransactionPort {
  createVehicle(payload: VehicleCreateInput): Promise<VehicleRecord>;
  updateVehicle(id: string, payload: Partial<VehicleCreateInput>): Promise<VehicleRecord>;
  addVehicleDocument(id: string, payload: VehicleStoredDocumentInput): Promise<VehicleRecord>;
  retireVehicle(id: string): Promise<VehicleRecord>;
}
