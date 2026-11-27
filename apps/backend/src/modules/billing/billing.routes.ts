import { Router } from 'express';
import { requireRoles } from '@/modules/auth/rbac.middleware';
import { billingController } from '@/modules/billing/presentation/billing.controller';

export const billingRouter = Router();

billingRouter.get('/corporate-accounts', requireRoles('SUPER_ADMIN', 'ADMIN', 'ORG_ADMIN', 'READ_ONLY'), billingController.listCorporateAccounts);
billingRouter.post('/corporate-accounts', requireRoles('SUPER_ADMIN', 'ADMIN', 'ORG_ADMIN'), billingController.createCorporateAccount);
billingRouter.get('/invoices', requireRoles('SUPER_ADMIN', 'ADMIN', 'ORG_ADMIN', 'READ_ONLY'), billingController.listInvoices);
billingRouter.post('/invoices/issue', requireRoles('SUPER_ADMIN', 'ADMIN', 'ORG_ADMIN', 'DISPATCHER'), billingController.issueInvoice);
