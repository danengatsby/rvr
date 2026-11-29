import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useLocation, useNavigate } from 'react-router-dom';
import { buildDocumentTitle, getAppPagePath, getPublicRouteMeta } from '@/app/router/routeMeta';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Input';
import { useAuth } from '@/hooks/useAuth';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import {
  loginSchema,
  tenantRegistrationSchema,
  type LoginSchema,
  type TenantRegistrationSchema,
} from '@/utils/validators';
import { apiService } from '@/services/api';

const shouldShowDemoCredentials =
  import.meta.env.VITE_SHOW_DEMO_CREDENTIALS === 'true';

const demoCredentials = shouldShowDemoCredentials
  ? {
      email: import.meta.env.VITE_DEMO_EMAIL || 'admin@taxi.local',
    }
  : undefined;

export const LoginPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const loginRoute = getPublicRouteMeta('login');
  const { login, demoLogin, registerOrganization, isLoggingIn, isDemoLoggingIn, isRegisteringOrganization } = useAuth();
  const [errorMessage, setErrorMessage] = useState('');
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const persistedTenantSlug = apiService.getPersistedTenantSlug() ?? '';
  // The build flag only allows the button; the backend decides whether demo login actually works.
  const demoOptionsQuery = useQuery({
    queryKey: ['auth', 'demo-options'],
    queryFn: () => apiService.getDemoOptions(),
    enabled: Boolean(demoCredentials),
    staleTime: Infinity,
    retry: false,
  });
  const isDemoAvailable = Boolean(demoCredentials && demoOptionsQuery.data?.admin);
  useDocumentTitle(buildDocumentTitle(loginRoute.title));
  const loginForm = useForm<LoginSchema>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
      organizationSlug: persistedTenantSlug,
    },
  });
  const registrationForm = useForm<TenantRegistrationSchema>({
    resolver: zodResolver(tenantRegistrationSchema),
    defaultValues: {
      organizationName: '',
      organizationSlug: persistedTenantSlug,
      adminEmail: '',
      password: '',
      billingEmail: '',
      plan: 'PRO',
    },
  });
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = loginForm;
  const {
    register: registerTenant,
    handleSubmit: handleTenantSubmit,
    formState: { errors: tenantErrors },
  } = registrationForm;

  return (
    <div className="login-shell">
      <div className="login-card">
        <h1>{loginRoute.title}</h1>
        <div className="login-mode-switch">
          <button
            type="button"
            className={`login-mode-button ${mode === 'login' ? 'login-mode-button-active' : ''}`.trim()}
            onClick={() => {
              setMode('login');
              setErrorMessage('');
            }}
          >
            Intră în cont
          </button>
          <button
            type="button"
            className={`login-mode-button ${mode === 'register' ? 'login-mode-button-active' : ''}`.trim()}
            onClick={() => {
              setMode('register');
              setErrorMessage('');
            }}
          >
            Creează organizație
          </button>
        </div>
        {mode === 'login' && demoCredentials && isDemoAvailable ? (
          <div className="login-demo">
            <p className="muted">Ai acces rapid la contul admin de demo.</p>
            <Button
              type="button"
              variant="secondary"
              disabled={isDemoLoggingIn || isLoggingIn}
              onClick={async () => {
                try {
                  reset({
                    email: demoCredentials.email,
                    password: '',
                  });
                  setErrorMessage('');
                  await demoLogin();
                  const from = (location.state as { from?: string } | null)?.from ?? getAppPagePath('dashboard');
                  navigate(from, { replace: true });
                } catch (error) {
                  setErrorMessage(error instanceof Error ? error.message : 'Autentificarea demo a eșuat.');
                }
              }}
            >
              {isDemoLoggingIn ? 'Se autentifică demo...' : 'Demo'}
            </Button>
          </div>
        ) : null}
        {mode === 'login' ? (
          <form
            className="stack"
            onSubmit={handleSubmit(async (values) => {
              try {
                setErrorMessage('');
                await login(values);
                const from = (location.state as { from?: string } | null)?.from ?? getAppPagePath('dashboard');
                navigate(from, { replace: true });
              } catch (error) {
                setErrorMessage(error instanceof Error ? error.message : 'Autentificarea a eșuat.');
              }
            })}
          >
            <div className="field">
              <label htmlFor="organizationSlug">Slug organizație</label>
              <Input id="organizationSlug" placeholder="ex: city-cab" {...register('organizationSlug')} />
              {errors.organizationSlug ? <span className="field-error">{errors.organizationSlug.message}</span> : null}
            </div>

            <div className="field">
              <label htmlFor="email">Email</label>
              <Input id="email" {...register('email')} />
              {errors.email ? <span className="field-error">{errors.email.message}</span> : null}
            </div>

            <div className="field">
              <label htmlFor="password">Parolă</label>
              <Input id="password" type="password" {...register('password')} />
              {errors.password ? <span className="field-error">{errors.password.message}</span> : null}
            </div>

            {errorMessage ? <div className="field-error">{errorMessage}</div> : null}

            <Button type="submit" disabled={isLoggingIn || isDemoLoggingIn}>
              {isLoggingIn ? 'Se autentifică...' : 'Intră în platformă'}
            </Button>
          </form>
        ) : (
          <form
            className="stack"
            onSubmit={handleTenantSubmit(async (values) => {
              try {
                setErrorMessage('');
                await registerOrganization(values);
                navigate(getAppPagePath('dashboard'), { replace: true });
              } catch (error) {
                setErrorMessage(error instanceof Error ? error.message : 'Nu am putut crea organizația.');
              }
            })}
          >
            <div className="field">
              <label htmlFor="organizationName">Nume organizație</label>
              <Input id="organizationName" placeholder="City Cab" {...registerTenant('organizationName')} />
              {tenantErrors.organizationName ? <span className="field-error">{tenantErrors.organizationName.message}</span> : null}
            </div>

            <div className="field">
              <label htmlFor="organizationSlugRegister">Slug organizație</label>
              <Input id="organizationSlugRegister" placeholder="city-cab" {...registerTenant('organizationSlug')} />
              {tenantErrors.organizationSlug ? <span className="field-error">{tenantErrors.organizationSlug.message}</span> : null}
            </div>

            <div className="field">
              <label htmlFor="adminEmail">Email administrator</label>
              <Input id="adminEmail" {...registerTenant('adminEmail')} />
              {tenantErrors.adminEmail ? <span className="field-error">{tenantErrors.adminEmail.message}</span> : null}
            </div>

            <div className="field">
              <label htmlFor="billingEmail">Email billing</label>
              <Input id="billingEmail" {...registerTenant('billingEmail')} />
              {tenantErrors.billingEmail ? <span className="field-error">{tenantErrors.billingEmail.message}</span> : null}
            </div>

            <div className="field">
              <label htmlFor="plan">Plan</label>
              <Select id="plan" {...registerTenant('plan')}>
                <option value="BASIC">Basic</option>
                <option value="PRO">Pro</option>
                <option value="ENTERPRISE">Enterprise</option>
              </Select>
              {tenantErrors.plan ? <span className="field-error">{tenantErrors.plan.message}</span> : null}
            </div>

            <div className="field">
              <label htmlFor="registerPassword">Parolă</label>
              <Input id="registerPassword" type="password" {...registerTenant('password')} />
              {tenantErrors.password ? <span className="field-error">{tenantErrors.password.message}</span> : null}
            </div>

            {errorMessage ? <div className="field-error">{errorMessage}</div> : null}

            <Button type="submit" disabled={isRegisteringOrganization}>
              {isRegisteringOrganization ? 'Se creează tenantul...' : 'Creează tenant și cont admin'}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
};
