import { Router } from 'express';
import { reportsController } from '@/modules/reports/presentation/reports.controller';

export const reportsRouter = Router();

reportsRouter.get('/overview', reportsController.overview);
reportsRouter.get('/revenue', reportsController.revenue);
reportsRouter.get('/drivers', reportsController.drivers);
reportsRouter.get('/fleet', reportsController.fleet);
reportsRouter.post('/export', reportsController.export);
reportsRouter.get('/export/:jobId', reportsController.exportStatus);
