import { Router } from 'express';
import { superAdminController } from '@/modules/super-admin/presentation/super-admin.controller';

export const superAdminRouter = Router();

superAdminRouter.get('/billing', superAdminController.billing);
superAdminRouter.get('/commercial-overview', superAdminController.commercialOverview);
superAdminRouter.get('/organizations/:id/commercial-profile', superAdminController.commercialProfile);
superAdminRouter.post('/organizations/:id/subscription/preview', superAdminController.previewSubscription);
superAdminRouter.put('/organizations/:id/commercial-profile', superAdminController.updateCommercialProfile);
superAdminRouter.post('/organizations/:id/subscription/checkout-session', superAdminController.createStripeCheckoutSession);
superAdminRouter.post('/organizations/:id/subscription/billing-portal', superAdminController.createStripeBillingPortalSession);
superAdminRouter.post('/organizations/:id/subscription/sync', superAdminController.syncStripeSubscription);
superAdminRouter.get('/system-health', superAdminController.systemHealth);
