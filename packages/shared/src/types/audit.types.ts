export type AuditLogEntry = {
  id: string;
  action: string;
  entityType?: string;
  entityId?: string;
  userId?: string;
  userEmail?: string;
  ipAddress?: string;
  userAgent?: string;
  createdAt: string;
  oldData?: Record<string, unknown>;
  newData?: Record<string, unknown>;
};
