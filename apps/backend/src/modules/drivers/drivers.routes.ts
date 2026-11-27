import { Router } from 'express';
import multer from 'multer';
import { requirePlan } from '@/middleware/plan-guard.middleware';
import { requireRoles } from '@/modules/auth/rbac.middleware';
import { driversController } from '@/modules/drivers/presentation/drivers.controller';

export const driversRouter = Router();
const driverUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 8 * 1024 * 1024,
  },
});

driversRouter.get('/', driversController.list);
driversRouter.get('/available', driversController.available);
driversRouter.post('/onboard', driversController.onboard);
driversRouter.get('/:id/onboarding-status', driversController.onboardingStatus);
driversRouter.patch('/:id/onboarding', driversController.updateOnboarding);
driversRouter.get('/pending-review', requireRoles('SUPER_ADMIN', 'ADMIN'), driversController.pendingReview);
driversRouter.get('/report/pdf', requirePlan('PRO', 'ENTERPRISE'), driversController.reportPdf);
driversRouter.get('/:id/report/pdf', requirePlan('PRO', 'ENTERPRISE'), driversController.driverReportPdf);
driversRouter.post('/:id/activate', requireRoles('SUPER_ADMIN', 'ADMIN'), driversController.activate);
driversRouter.post('/:id/deactivate', requireRoles('SUPER_ADMIN', 'ADMIN'), driversController.deactivate);
driversRouter.delete('/:id', requireRoles('SUPER_ADMIN', 'ADMIN'), driversController.remove);
driversRouter.get('/:id', driversController.getById);
driversRouter.get('/:id/ratings', driversController.ratings);
driversRouter.get('/:id/rating-summary', driversController.ratingSummary);
driversRouter.get('/:id/avatar/file', driversController.downloadAvatar);
driversRouter.get('/:id/documents/:documentId/preview', driversController.previewDocument);
driversRouter.get('/:id/documents/:documentId/file', driversController.downloadDocument);
driversRouter.post('/:id/avatar', driverUpload.single('file'), driversController.setAvatar);
driversRouter.post('/:id/documents', driverUpload.single('file'), driversController.addDocument);
driversRouter.put('/:id', driversController.update);
driversRouter.get('/:id/rides', driversController.rides);
driversRouter.get('/:id/stats', driversController.stats);
driversRouter.post('/:id/vehicle', requireRoles('SUPER_ADMIN', 'ADMIN'), driversController.assignVehicleForOnboarding);
driversRouter.put('/:id/vehicle', driversController.setVehicle);
driversRouter.post('/:id/review', requireRoles('SUPER_ADMIN', 'ADMIN'), driversController.review);
driversRouter.post('/:id/availability', driversController.setAvailability);
driversRouter.put('/:id/availability', driversController.setAvailability);
