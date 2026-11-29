import { Router } from 'express';
import { driverAppController } from '@/modules/driver-app/presentation/driver-app.controller';

export const driverAppRouter = Router();

driverAppRouter.get('/me', driverAppController.me);
driverAppRouter.get('/active-ride', driverAppController.activeRide);
driverAppRouter.post('/location', driverAppController.publishLocation);
driverAppRouter.post('/location/batch', driverAppController.publishLocationBatch);
driverAppRouter.put('/availability', driverAppController.setAvailability);
driverAppRouter.get('/push/config', driverAppController.pushConfig);
driverAppRouter.post('/push/subscriptions', driverAppController.savePushSubscription);
driverAppRouter.delete('/push/subscriptions', driverAppController.deletePushSubscription);
driverAppRouter.post('/rides/:id/accept', driverAppController.acceptRide);
driverAppRouter.post('/rides/:id/reject', driverAppController.rejectRide);
driverAppRouter.post('/rides/:id/arrived', driverAppController.markArrived);
driverAppRouter.post('/rides/:id/start', driverAppController.startRide);
driverAppRouter.post('/rides/:id/complete', driverAppController.completeRide);
