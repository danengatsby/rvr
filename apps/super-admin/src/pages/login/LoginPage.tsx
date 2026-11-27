import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useAuth } from '@/hooks/useAuth';

export const LoginPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, demoLogin, isLoggingIn, isDemoLoggingIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  return (
    <div className="login-shell">
      <div className="login-card">
        <p className="login-kicker">Cross-tenant control plane</p>
        <h1>Autentificare super-admin</h1>
        <p className="muted">Acces global la organizații, billing și starea sistemului.</p>

        <div className="login-actions">
          <Button
            variant="secondary"
            disabled={isDemoLoggingIn || isLoggingIn}
            onClick={async () => {
              try {
                setErrorMessage('');
                await demoLogin();
                const from = (location.state as { from?: string } | null)?.from ?? '/organizations';
                navigate(from, { replace: true });
              } catch (error) {
                setErrorMessage(error instanceof Error ? error.message : 'Autentificarea demo a eșuat.');
              }
            }}
          >
            {isDemoLoggingIn ? 'Se autentifică demo...' : 'Demo SUPER_ADMIN'}
          </Button>
        </div>

        <form
          className="stack"
          onSubmit={async (event) => {
            event.preventDefault();

            try {
              setErrorMessage('');
              await login({ email, password });
              const from = (location.state as { from?: string } | null)?.from ?? '/organizations';
              navigate(from, { replace: true });
            } catch (error) {
              setErrorMessage(error instanceof Error ? error.message : 'Autentificarea a eșuat.');
            }
          }}
        >
          <div className="field">
            <label htmlFor="email">Email</label>
            <Input id="email" value={email} onChange={(event) => setEmail(event.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="password">Parolă</label>
            <Input
              id="password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </div>
          {errorMessage ? <div className="field-error">{errorMessage}</div> : null}
          <Button type="submit" disabled={isLoggingIn || isDemoLoggingIn}>
            {isLoggingIn ? 'Se autentifică...' : 'Intră în control plane'}
          </Button>
        </form>
      </div>
    </div>
  );
};
