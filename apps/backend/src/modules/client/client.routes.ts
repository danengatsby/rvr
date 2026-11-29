import { Router } from 'express';
import { authenticateClient } from '@/modules/client/client.auth.middleware';
import { clientController } from '@/modules/client/presentation/client.controller';
import { otpSendRateLimiter, otpVerifyRateLimiter } from '@/middleware/rate-limit.middleware';

export const clientRouter = Router();

clientRouter.post('/auth/send-otp', otpSendRateLimiter, clientController.sendOtp);
clientRouter.post('/auth/verify-otp', otpVerifyRateLimiter, clientController.verifyOtp);
clientRouter.get('/price-estimate', clientController.priceEstimate);
clientRouter.get('/profile', authenticateClient, clientController.profile);
clientRouter.get('/saved-addresses', authenticateClient, clientController.savedAddresses);
clientRouter.post('/saved-addresses', authenticateClient, clientController.createSavedAddress);
clientRouter.post('/saved-addresses/:id/use', authenticateClient, clientController.useSavedAddress);
clientRouter.delete('/saved-addresses/:id', authenticateClient, clientController.deleteSavedAddress);
clientRouter.get('/rides/history', authenticateClient, clientController.history);
clientRouter.get('/rides/:id/payment', authenticateClient, clientController.paymentDetails);
clientRouter.post('/rides/:id/payment-intent', authenticateClient, clientController.createPaymentIntent);
clientRouter.post('/rides/:id/payment/sync', authenticateClient, clientController.syncPayment);
clientRouter.get('/rides/:id/tracking', authenticateClient, clientController.trackingState);
clientRouter.get('/rides/:id', authenticateClient, clientController.getRide);
clientRouter.post('/rides', authenticateClient, clientController.createRide);
clientRouter.post('/rides/:id/cancel', authenticateClient, clientController.cancelRide);
clientRouter.post('/rides/:id/rating', authenticateClient, clientController.rateRide);
clientRouter.get('/invoices', authenticateClient, clientController.invoices);
