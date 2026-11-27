import { Router } from 'express';
import { authController } from '@/modules/auth/presentation/auth.controller';
import { authenticate } from '@/modules/auth/auth.middleware';

export const authRouter = Router();

authRouter.post('/login', authController.login);
authRouter.post('/register-organization', authController.registerOrganization);
authRouter.post('/demo-login', authController.demoLogin);
authRouter.post('/demo-super-admin-login', authController.demoSuperAdminLogin);
authRouter.post('/demo-driver-login', authController.demoDriverLogin);
authRouter.post('/logout', authController.logout);
authRouter.post('/refresh', authController.refresh);
authRouter.post('/change-password', authenticate, authController.changePassword);
authRouter.get('/me', authenticate, authController.me);
