import { Router } from 'express';
import multer from 'multer';
import { requirePlan } from '@/middleware/plan-guard.middleware';
import { fleetController } from '@/modules/fleet/presentation/fleet.controller';

export const fleetRouter = Router();
const documentUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 8 * 1024 * 1024,
    fieldSize: 64 * 1024,
    fields: 10,
    parts: 12,
  },
});

fleetRouter.get('/', fleetController.list);
fleetRouter.post('/', fleetController.create);
fleetRouter.get('/report/pdf', requirePlan('PRO', 'ENTERPRISE'), fleetController.reportPdf);
fleetRouter.get('/expiring', fleetController.expiring);
fleetRouter.get('/stats', fleetController.stats);
fleetRouter.get('/:id/report/pdf', requirePlan('PRO', 'ENTERPRISE'), fleetController.vehicleReportPdf);
fleetRouter.get('/:id', fleetController.getById);
fleetRouter.get('/:id/documents/:documentId/file', fleetController.downloadDocument);
fleetRouter.post('/:id/documents', documentUpload.single('file'), fleetController.addDocument);
fleetRouter.put('/:id', fleetController.update);
fleetRouter.delete('/:id', fleetController.remove);
