import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { apiService } from '@/services/api';
import { useAuthStore } from '@/store/authStore';

export const LoginScreen = () => {
  const setSession = useAuthStore((state) => state.setSession);
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [debugCode, setDebugCode] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');

  const sendOtpMutation = useMutation({
    mutationFn: () => apiService.sendOtp(phone),
    onSuccess: (result) => {
      setStep('code');
      setDebugCode(result.debugCode ?? null);
      setFeedback(`Cod trimis. Expiră în ${result.ttlSeconds} secunde.`);
    },
  });

  const verifyOtpMutation = useMutation({
    mutationFn: () =>
      apiService.verifyOtp({
        phone,
        code,
        name: name.trim() || undefined,
        email: email.trim() || undefined,
      }),
    onSuccess: (session) => {
      setSession(session);
    },
  });

  const errorMessage =
    (sendOtpMutation.error instanceof Error && sendOtpMutation.error.message) ||
    (verifyOtpMutation.error instanceof Error && verifyOtpMutation.error.message) ||
    '';

  return (
    <main className="login-shell">
      <section className="login-card">
        <span className="eyebrow">Taxi Client</span>
        <h1>Intră cu OTP</h1>
        <p className="muted">Primești codul prin SMS și poți comanda imediat o cursă.</p>

        <div className="field">
          <label htmlFor="phone">Telefon</label>
          <input id="phone" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+40 7xx xxx xxx" />
        </div>

        {step === 'code' ? (
          <>
            <div className="field">
              <label htmlFor="code">Cod OTP</label>
              <input id="code" value={code} onChange={(event) => setCode(event.target.value)} placeholder="123456" />
            </div>
            <div className="field">
              <label htmlFor="name">Nume</label>
              <input id="name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Numele tău" />
            </div>
            <div className="field">
              <label htmlFor="email">Email</label>
              <input id="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="email@exemplu.ro" />
            </div>
          </>
        ) : null}

        {errorMessage ? <div className="error-box">{errorMessage}</div> : null}
        {feedback ? <div className="info-box">{feedback}</div> : null}
        {debugCode ? <div className="debug-box">Cod test: {debugCode}</div> : null}

        {step === 'phone' ? (
          <button className="primary-button" disabled={sendOtpMutation.isPending || phone.trim().length < 10} onClick={() => sendOtpMutation.mutate()}>
            {sendOtpMutation.isPending ? 'Se trimite...' : 'Trimite codul'}
          </button>
        ) : (
          <div className="actions-row">
            <button className="secondary-button" onClick={() => setStep('phone')}>
              Înapoi
            </button>
            <button
              className="primary-button"
              disabled={verifyOtpMutation.isPending || code.trim().length !== 6}
              onClick={() => verifyOtpMutation.mutate()}
            >
              {verifyOtpMutation.isPending ? 'Se verifică...' : 'Verifică și intră'}
            </button>
          </div>
        )}
      </section>
    </main>
  );
};
