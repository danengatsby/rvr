import { Router } from 'express';
import { authController } from '@/modules/auth/presentation/auth.controller';
import { authenticate } from '@/modules/auth/auth.middleware';
import {
  loginAccountRateLimiter,
  loginIpRateLimiter,
  registrationRateLimiter,
} from '@/middleware/rate-limit.middleware';

export const authRouter = Router();

authRouter.post('/login', loginIpRateLimiter, loginAccountRateLimiter, authController.login);
authRouter.post('/register-organization', registrationRateLimiter, authController.registerOrganization);
authRouter.get('/demo-options', authController.demoOptions);
authRouter.get('/login-options', authController.loginOptions);
authRouter.post('/demo-login', loginIpRateLimiter, authController.demoLogin);
authRouter.post('/demo-super-admin-login', loginIpRateLimiter, authController.demoSuperAdminLogin);
authRouter.post('/demo-driver-login', loginIpRateLimiter, authController.demoDriverLogin);
authRouter.post('/logout', authController.logout);
authRouter.post('/refresh', authController.refresh);
authRouter.post('/change-password', authenticate, authController.changePassword);
authRouter.get('/me', authenticate, authController.me);
