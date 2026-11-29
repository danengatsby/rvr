import type { NextFunction, Request, Response } from 'express';
import { changePasswordSchema, loginSchema, tenantRegistrationSchema, type DemoLoginOptions, type LoginOptions } from '@taxi/shared';
import { createChangePasswordUseCase } from '@/modules/auth/application/use-cases/change-password.use-case';
import { createDemoLoginUseCase } from '@/modules/auth/application/use-cases/demo-login.use-case';
import { createLoginUseCase } from '@/modules/auth/application/use-cases/login.use-case';
import { createLogoutUseCase } from '@/modules/auth/application/use-cases/logout.use-case';
import { createRefreshSessionUseCase } from '@/modules/auth/application/use-cases/refresh-session.use-case';
import { createGetCurrentUserQuery } from '@/modules/auth/application/queries/get-current-user.query';
import { authUserRepositoryAdapter } from '@/modules/auth/infrastructure/repositories/users.repository.adapter';
import { bcryptPasswordHasherAdapter } from '@/modules/auth/infrastructure/security/bcrypt-password-hasher.adapter';
import { jwtAccessTokenService } from '@/modules/auth/infrastructure/security/jwt-access-token.service';
import { getRefreshTokenTtlMilliseconds } from '@/modules/auth/infrastructure/security/refresh-token-ttl';
import { redisRefreshTokenStoreAdapter } from '@/modules/auth/infrastructure/security/redis-refresh-token-store.adapter';
import { organizationsService } from '@/modules/organizations/organizations.service';
import { env } from '@/config/env';

const refreshCookieName = 'refresh_token';
const refreshCookieOptions = {
  httpOnly: true,
  sameSite: 'lax' as const,
};
const refreshCookieMaxAgeMs = getRefreshTokenTtlMilliseconds();

const shouldUseSecureCookies = (request: Request) => {
  const forwardedProto = request.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();

  return env.NODE_ENV === 'production' && (request.secure || forwardedProto === 'https');
};

const resolveRefreshCookieOptions = (request: Request) => ({
  ...refreshCookieOptions,
  secure: shouldUseSecureCookies(request),
});

const loginUseCase = createLoginUseCase({
  userRepository: authUserRepositoryAdapter,
  passwordHasher: bcryptPasswordHasherAdapter,
  accessTokenService: jwtAccessTokenService,
  refreshTokenStore: redisRefreshTokenStoreAdapter,
});
const demoLoginUseCase = createDemoLoginUseCase({
  userRepository: authUserRepositoryAdapter,
  accessTokenService: jwtAccessTokenService,
  refreshTokenStore: redisRefreshTokenStoreAdapter,
});
const refreshSessionUseCase = createRefreshSessionUseCase({
  userRepository: authUserRepositoryAdapter,
  accessTokenService: jwtAccessTokenService,
  refreshTokenStore: redisRefreshTokenStoreAdapter,
});
const logoutUseCase = createLogoutUseCase(redisRefreshTokenStoreAdapter);
const changePasswordUseCase = createChangePasswordUseCase({
  userRepository: authUserRepositoryAdapter,
  passwordHasher: bcryptPasswordHasherAdapter,
  refreshTokenStore: redisRefreshTokenStoreAdapter,
});
const getCurrentUserQuery = createGetCurrentUserQuery(authUserRepositoryAdapter);

const unwrap = <T>(result: { ok: boolean; value?: T; error?: Error }) => {
  if (!result.ok) {
    throw result.error;
  }

  return result.value as T;
};

const resolveDemoLoginOptions = (): DemoLoginOptions => ({
  admin: env.DEMO_ADMIN_LOGIN_ENABLED ?? false,
  driver: env.DEMO_DRIVER_LOGIN_ENABLED ?? false,
  superAdmin: env.DEMO_SUPER_ADMIN_LOGIN_ENABLED ?? false,
});

export const authController = {
  async login(request: Request, response: Response, next: NextFunction) {
    try {
      const payload = loginSchema.parse(request.body);
      const session = unwrap(await loginUseCase.execute(payload));

      response.cookie(refreshCookieName, session.refreshToken, {
        ...resolveRefreshCookieOptions(request),
        maxAge: refreshCookieMaxAgeMs,
      });

      response.json({
        data: {
          accessToken: session.accessToken,
          user: session.user,
        },
      });
    } catch (error) {
      next(error);
    }
  },

  async registerOrganization(request: Request, response: Response, next: NextFunction) {
    try {
      const payload = tenantRegistrationSchema.parse(request.body);
      const passwordHash = await bcryptPasswordHasherAdapter.hash(payload.password);
      const registration = await organizationsService.registerSelfServiceOrganization({
        name: payload.organizationName,
        slug: payload.organizationSlug,
        plan: payload.plan,
        billingEmail: payload.billingEmail,
        adminEmail: payload.adminEmail,
        passwordHash,
      });
      const refreshToken = await redisRefreshTokenStoreAdapter.issue(registration.user.id);
      const authenticatedUser = {
        id: registration.user.id,
        email: registration.user.email,
        role: registration.user.role,
        organizationId: registration.user.organizationId,
        organizationName: registration.user.organizationName,
        organizationSlug: registration.user.organizationSlug,
        organizationPlan: registration.user.organizationPlan,
      };

      response.cookie(refreshCookieName, refreshToken, {
        ...resolveRefreshCookieOptions(request),
        maxAge: refreshCookieMaxAgeMs,
      });

      response.status(201).json({
        data: {
          accessToken: jwtAccessTokenService.sign(authenticatedUser),
          user: authenticatedUser,
        },
      });
    } catch (error) {
      next(error);
    }
  },

  demoOptions(_request: Request, response: Response) {
    response.json({ data: resolveDemoLoginOptions() });
  },

  loginOptions(_request: Request, response: Response) {
    const data: LoginOptions = {
      demo: resolveDemoLoginOptions(),
      organizationCodeRequired: env.FEATURE_MULTI_TENANT,
    };

    response.json({ data });
  },


  async demoLogin(request: Request, response: Response, next: NextFunction) {
    try {
      const session = unwrap(
        await demoLoginUseCase.execute({
          enabled: env.DEMO_ADMIN_LOGIN_ENABLED ?? false,
          demoEmail: env.DEMO_ADMIN_EMAIL,
        })
      );

      response.cookie(refreshCookieName, session.refreshToken, {
        ...resolveRefreshCookieOptions(request),
        maxAge: refreshCookieMaxAgeMs,
      });

      response.json({
        data: {
          accessToken: session.accessToken,
          user: session.user,
        },
      });
    } catch (error) {
      next(error);
    }
  },

  async demoDriverLogin(request: Request, response: Response, next: NextFunction) {
    try {
      const session = unwrap(
        await demoLoginUseCase.execute({
          enabled: env.DEMO_DRIVER_LOGIN_ENABLED ?? false,
          demoEmail: env.DEMO_DRIVER_EMAIL,
        })
      );

      response.cookie(refreshCookieName, session.refreshToken, {
        ...resolveRefreshCookieOptions(request),
        maxAge: refreshCookieMaxAgeMs,
      });

      response.json({
        data: {
          accessToken: session.accessToken,
          user: session.user,
        },
      });
    } catch (error) {
      next(error);
    }
  },

  async demoSuperAdminLogin(request: Request, response: Response, next: NextFunction) {
    try {
      const session = unwrap(
        await demoLoginUseCase.execute({
          enabled: env.DEMO_SUPER_ADMIN_LOGIN_ENABLED ?? false,
          demoEmail: env.DEMO_SUPER_ADMIN_EMAIL,
        })
      );

      response.cookie(refreshCookieName, session.refreshToken, {
        ...resolveRefreshCookieOptions(request),
        maxAge: refreshCookieMaxAgeMs,
      });

      response.json({
        data: {
          accessToken: session.accessToken,
          user: session.user,
        },
      });
    } catch (error) {
      next(error);
    }
  },

  async logout(request: Request, response: Response, next: NextFunction) {
    try {
      const result = await logoutUseCase.execute(request.cookies[refreshCookieName]);
      response.clearCookie(refreshCookieName, resolveRefreshCookieOptions(request));
      response.json({ data: result });
    } catch (error) {
      next(error);
    }
  },

  async refresh(request: Request, response: Response, next: NextFunction) {
    try {
      const session = unwrap(await refreshSessionUseCase.execute(request.cookies[refreshCookieName]));
      response.cookie(refreshCookieName, session.refreshToken, {
        ...resolveRefreshCookieOptions(request),
        maxAge: refreshCookieMaxAgeMs,
      });
      response.json({
        data: {
          accessToken: session.accessToken,
          user: session.user,
        },
      });
    } catch (error) {
      next(error);
    }
  },

  async changePassword(request: Request, response: Response, next: NextFunction) {
    try {
      const payload = changePasswordSchema.parse(request.body);
      const result = unwrap(await changePasswordUseCase.execute(request.user!.id, payload));
      response.clearCookie(refreshCookieName, resolveRefreshCookieOptions(request));
      response.json({ data: result });
    } catch (error) {
      next(error);
    }
  },

  async me(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: unwrap(await getCurrentUserQuery.execute(request.user!.id)),
      });
    } catch (error) {
      next(error);
    }
  },
};
