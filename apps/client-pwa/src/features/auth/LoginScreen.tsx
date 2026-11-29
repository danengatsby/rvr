import { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { apiService } from '@/services/api';
import { useAuthStore } from '@/store/authStore';

const RESEND_AFTER_SECONDS = 30;

export const LoginScreen = () => {
  const setSession = useAuthStore((state) => state.setSession);
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [debugCode, setDebugCode] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);

  useEffect(() => {
    if (resendIn <= 0) {
      return;
    }

    const timer = window.setTimeout(() => setResendIn((seconds) => seconds - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [resendIn]);

  const sendOtpMutation = useMutation({
    mutationFn: () => apiService.sendOtp(phone),
    onSuccess: (result) => {
      setStep('code');
      setCode('');
      setDebugCode(result.debugCode ?? null);
      setResendIn(RESEND_AFTER_SECONDS);
    },
  });

  const verifyOtpMutation = useMutation({
    mutationFn: () => apiService.verifyOtp({ phone, code, name: name.trim() || undefined }),
    onSuccess: (session) => setSession(session),
  });

  const phoneDigits = phone.replace(/\D/g, '');
  const errorMessage =
    (sendOtpMutation.error instanceof Error && sendOtpMutation.error.message) ||
    (verifyOtpMutation.error instanceof Error && verifyOtpMutation.error.message) ||
    '';

  return (
    <main className="login">
      <div className="login-brand">
        <img src="/favicon.svg" alt="" width={56} height={56} />
        <strong>RVR Taxi</strong>
      </div>

      <section className="card login-card">
        {step === 'phone' ? (
          <form
            className="stack"
            onSubmit={(event) => {
              event.preventDefault();
              sendOtpMutation.mutate();
            }}
          >
            <h1>Comandă un taxi în câteva secunde</h1>
            <p className="muted">Intri cu numărul de telefon. Îți trimitem un cod prin SMS, fără parolă.</p>
            <div className="field">
              <label htmlFor="phone">Numărul de telefon</label>
              <input
                id="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                placeholder="07xx xxx xxx"
                autoFocus
              />
            </div>
            {errorMessage ? <div className="error-box">{errorMessage}</div> : null}
            <button type="submit" className="primary-button" disabled={sendOtpMutation.isPending || phoneDigits.length < 10}>
              {sendOtpMutation.isPending ? 'Se trimite codul...' : 'Trimite codul'}
            </button>
          </form>
        ) : (
          <form
            className="stack"
            onSubmit={(event) => {
              event.preventDefault();
              verifyOtpMutation.mutate();
            }}
          >
            <h1>Introdu codul</h1>
            <p className="muted">
              L-am trimis prin SMS la <strong>{phone}</strong>.{' '}
              <button type="button" className="text-button" onClick={() => setStep('phone')}>
                Schimbă numărul
              </button>
            </p>
            <div className="field">
              <label htmlFor="code">Cod din SMS</label>
              <input
                id="code"
                className="code-input"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]*"
                maxLength={6}
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="••••••"
                autoFocus
              />
            </div>
            <div className="field">
              <label htmlFor="name">Cum te numești? (opțional)</label>
              <input id="name" autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} />
              <span className="hint">Îl vede șoferul, ca să te recunoască.</span>
            </div>
            {debugCode ? <div className="info-box">Cod de test: {debugCode}</div> : null}
            {errorMessage ? <div className="error-box">{errorMessage}</div> : null}
            <button type="submit" className="primary-button" disabled={verifyOtpMutation.isPending || code.length !== 6}>
              {verifyOtpMutation.isPending ? 'Se verifică...' : 'Intră'}
            </button>
            <button
              type="button"
              className="ghost-button"
              disabled={resendIn > 0 || sendOtpMutation.isPending}
              onClick={() => sendOtpMutation.mutate()}
            >
              {resendIn > 0 ? `Retrimite codul în ${resendIn}s` : 'Retrimite codul'}
            </button>
          </form>
        )}
      </section>
    </main>
  );
};
