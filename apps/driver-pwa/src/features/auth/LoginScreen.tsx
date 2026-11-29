import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { loginSchema, type LoginSchema } from '@taxi/shared';
import { useForm } from 'react-hook-form';
import { useAuth } from '@/hooks/useAuth';
import { apiService } from '@/services/api';

export const LoginScreen = () => {
  const { login, demoDriverLogin, isLoggingIn, isDemoDriverLoggingIn } = useAuth();
  const [errorMessage, setErrorMessage] = useState('');
  // Show the demo shortcut only when the backend accepts demo driver logins (never in production).
  const demoOptionsQuery = useQuery({
    queryKey: ['auth', 'demo-options'],
    queryFn: () => apiService.getDemoOptions(),
    staleTime: Infinity,
    retry: false,
  });
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<LoginSchema>({
    resolver: zodResolver(loginSchema),
  });

  return (
    <main className="auth-shell">
      <section className="auth-card">
        <span className="eyebrow">RVR Taxi Șofer</span>
        <h1>Intră în tura de lucru</h1>
        <p className="muted">Autentificarea se face cu același cont de șofer folosit în platforma centrală.</p>
        {demoOptionsQuery.data?.driver ? (
          <div className="auth-demo">
            <p className="muted">Ai acces rapid la contul demo de șofer.</p>
            <button
              className="secondary-button"
              type="button"
              disabled={isLoggingIn || isDemoDriverLoggingIn}
              onClick={async () => {
                try {
                  reset({
                    email: 'mihai@taxi.local',
                    password: '',
                  });
                  setErrorMessage('');
                  await demoDriverLogin();
                } catch (error) {
                  setErrorMessage(error instanceof Error ? error.message : 'Autentificarea demo pentru șofer a eșuat.');
                }
              }}
            >
              {isDemoDriverLoggingIn ? 'Se autentifică șoferul...' : 'Intră ca șofer'}
            </button>
          </div>
        ) : null}
        <form
          className="stack"
          onSubmit={handleSubmit(async (values) => {
            try {
              setErrorMessage('');
              await login(values);
            } catch (error) {
              setErrorMessage(error instanceof Error ? error.message : 'Autentificarea a eșuat.');
            }
          })}
        >
          <label className="field">
            <span>Email</span>
            <input {...register('email')} autoComplete="username" placeholder="sofer@taxi.local" />
            {errors.email ? <small className="field-error">{errors.email.message}</small> : null}
          </label>

          <label className="field">
            <span>Parolă</span>
            <input {...register('password')} type="password" autoComplete="current-password" placeholder="••••••••" />
            {errors.password ? <small className="field-error">{errors.password.message}</small> : null}
          </label>

          {errorMessage ? <div className="field-error">{errorMessage}</div> : null}

          <button className="primary-button" type="submit" disabled={isLoggingIn}>
            {isLoggingIn ? 'Se verifică...' : 'Intră în cont'}
          </button>
        </form>
      </section>
    </main>
  );
};
