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

const shouldShowDemoCredentials = import.meta.env.VITE_SHOW_DEMO_CREDENTIALS === 'true';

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
  // The backend decides what the screen offers: demo access (never in production) and whether
  // the platform hosts several organizations, which is when the organization code matters.
  const loginOptionsQuery = useQuery({
    queryKey: ['auth', 'login-options'],
    queryFn: () => apiService.getLoginOptions(),
    staleTime: Infinity,
    retry: false,
  });
  const isDemoAvailable = Boolean(demoCredentials && loginOptionsQuery.data?.demo.admin);
  const isMultiOrganization = Boolean(loginOptionsQuery.data?.organizationCodeRequired);
  const visibleMode = isMultiOrganization ? mode : 'login';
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
  const redirectAfterLogin = () => {
    const from = (location.state as { from?: string } | null)?.from ?? getAppPagePath('dashboard');
    navigate(from, { replace: true });
  };

  return (
    <div className="login-shell">
      <div className="login-card">
        <div className="login-brand">
          <img src="/favicon.svg" alt="" width={48} height={48} />
          <div>
            <strong>RVR Taxi</strong>
            <span>Dispecerat</span>
          </div>
        </div>
        <h1>{visibleMode === 'login' ? 'Intră în cont' : 'Creează o firmă nouă'}</h1>

        {isMultiOrganization ? (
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
              Firmă nouă
            </button>
          </div>
        ) : null}

        {visibleMode === 'login' && demoCredentials && isDemoAvailable ? (
          <div className="login-demo">
            <p className="muted">Poți încerca platforma cu un cont de test.</p>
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
                  redirectAfterLogin();
                } catch (error) {
                  setErrorMessage(error instanceof Error ? error.message : 'Autentificarea demo a eșuat.');
                }
              }}
            >
              {isDemoLoggingIn ? 'Se deschide contul de test...' : 'Intră cu contul de test'}
            </Button>
          </div>
        ) : null}

        {visibleMode === 'login' ? (
          <form
            className="stack"
            onSubmit={handleSubmit(async (values) => {
              try {
                setErrorMessage('');
                await login(values);
                redirectAfterLogin();
              } catch (error) {
                setErrorMessage(error instanceof Error ? error.message : 'Autentificarea a eșuat.');
              }
            })}
          >
            {isMultiOrganization ? (
              <div className="field">
                <label htmlFor="organizationSlug">Codul firmei</label>
                <Input
                  id="organizationSlug"
                  placeholder="ex: city-cab"
                  autoCapitalize="none"
                  autoComplete="organization"
                  {...register('organizationSlug')}
                />
                <span className="field-hint">Îl primești de la administratorul firmei.</span>
                {errors.organizationSlug ? <span className="field-error">{errors.organizationSlug.message}</span> : null}
              </div>
            ) : null}

            <div className="field">
              <label htmlFor="email">Email</label>
              <Input id="email" type="email" autoComplete="username" inputMode="email" {...register('email')} />
              {errors.email ? <span className="field-error">{errors.email.message}</span> : null}
            </div>

            <div className="field">
              <label htmlFor="password">Parolă</label>
              <Input id="password" type="password" autoComplete="current-password" {...register('password')} />
              {errors.password ? <span className="field-error">{errors.password.message}</span> : null}
            </div>

            {errorMessage ? (
              <div className="field-error" role="alert">
                {errorMessage}
              </div>
            ) : null}

            <Button type="submit" disabled={isLoggingIn || isDemoLoggingIn}>
              {isLoggingIn ? 'Se verifică...' : 'Intră'}
            </Button>
            <p className="muted login-help">Ai uitat parola? Cere administratorului firmei să ți-o reseteze.</p>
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
                setErrorMessage(error instanceof Error ? error.message : 'Nu am putut crea firma.');
              }
            })}
          >
            <div className="field">
              <label htmlFor="organizationName">Numele firmei</label>
              <Input id="organizationName" placeholder="City Cab" autoComplete="organization" {...registerTenant('organizationName')} />
              {tenantErrors.organizationName ? <span className="field-error">{tenantErrors.organizationName.message}</span> : null}
            </div>

            <div className="field">
              <label htmlFor="organizationSlugRegister">Codul firmei</label>
              <Input id="organizationSlugRegister" placeholder="city-cab" autoCapitalize="none" {...registerTenant('organizationSlug')} />
              <span className="field-hint">Litere mici, cifre și cratimă. Colegii îl vor folosi la autentificare.</span>
              {tenantErrors.organizationSlug ? <span className="field-error">{tenantErrors.organizationSlug.message}</span> : null}
            </div>

            <div className="field">
              <label htmlFor="adminEmail">Emailul tău (administrator)</label>
              <Input id="adminEmail" type="email" autoComplete="email" {...registerTenant('adminEmail')} />
              {tenantErrors.adminEmail ? <span className="field-error">{tenantErrors.adminEmail.message}</span> : null}
            </div>

            <div className="field">
              <label htmlFor="billingEmail">Email pentru facturi</label>
              <Input id="billingEmail" type="email" {...registerTenant('billingEmail')} />
              {tenantErrors.billingEmail ? <span className="field-error">{tenantErrors.billingEmail.message}</span> : null}
            </div>

            <div className="field">
              <label htmlFor="plan">Abonament</label>
              <Select id="plan" {...registerTenant('plan')}>
                <option value="BASIC">Basic</option>
                <option value="PRO">Pro</option>
                <option value="ENTERPRISE">Enterprise</option>
              </Select>
              {tenantErrors.plan ? <span className="field-error">{tenantErrors.plan.message}</span> : null}
            </div>

            <div className="field">
              <label htmlFor="registerPassword">Parolă</label>
              <Input id="registerPassword" type="password" autoComplete="new-password" {...registerTenant('password')} />
              {tenantErrors.password ? <span className="field-error">{tenantErrors.password.message}</span> : null}
            </div>

            {errorMessage ? (
              <div className="field-error" role="alert">
                {errorMessage}
              </div>
            ) : null}

            <Button type="submit" disabled={isRegisteringOrganization}>
              {isRegisteringOrganization ? 'Se creează firma...' : 'Creează firma și contul'}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
};
