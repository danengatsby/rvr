import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { ClientAppConfig, ClientRecord, ClientSavedAddressRecord } from '@taxi/shared';
import { AddressAutocomplete, type AddressValue } from '@/components/AddressAutocomplete';
import { isIosBrowserTab, useClientPush } from '@/features/push/useClientPush';
import { apiService } from '@/services/api';

type AccountScreenProps = {
  config: ClientAppConfig;
  profile?: ClientRecord;
  savedAddresses: ClientSavedAddressRecord[];
  onLogout: () => void;
};

type InstallPromptEvent = Event & { prompt: () => Promise<void> };

const useInstallPrompt = () => {
  const [promptEvent, setPromptEvent] = useState<InstallPromptEvent | null>(null);

  useEffect(() => {
    const capture = (event: Event) => {
      event.preventDefault();
      setPromptEvent(event as InstallPromptEvent);
    };

    window.addEventListener('beforeinstallprompt', capture);
    return () => window.removeEventListener('beforeinstallprompt', capture);
  }, []);

  return promptEvent;
};

export const AccountScreen = ({ config, profile, savedAddresses, onLogout }: AccountScreenProps) => {
  const queryClient = useQueryClient();
  const push = useClientPush(config);
  const installPrompt = useInstallPrompt();
  const [label, setLabel] = useState('');
  const [address, setAddress] = useState<AddressValue>({ address: '' });

  const refreshSaved = () => queryClient.invalidateQueries({ queryKey: ['client-saved-addresses'] });
  const createMutation = useMutation({
    mutationFn: () =>
      apiService.createSavedAddress({ label: label.trim(), address: address.address.trim(), lat: address.lat, lng: address.lng }),
    onSuccess: () => {
      setLabel('');
      setAddress({ address: '' });
      void refreshSaved();
    },
  });
  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiService.deleteSavedAddress(id),
    onSuccess: () => void refreshSaved(),
  });

  return (
    <div className="stack">
      <section className="card">
        <h2>{profile?.name ?? 'Contul tău'}</h2>
        <p className="muted">{profile?.phone}</p>
        {profile?.email ? <p className="muted">{profile.email}</p> : null}
      </section>

      <section className="card">
        <h2>Notificări</h2>
        {push.supported ? (
          <>
            <p className="muted">Află când vine șoferul și când a ajuns, chiar dacă aplicația e închisă.</p>
            {push.enabled ? (
              <button type="button" className="secondary-button" onClick={() => void push.disable()} disabled={push.busy}>
                Oprește notificările
              </button>
            ) : (
              <button type="button" className="primary-button" onClick={() => void push.enable()} disabled={push.busy}>
                {push.busy ? 'Se activează...' : 'Activează notificările'}
              </button>
            )}
            {push.error ? <div className="error-box">{push.error}</div> : null}
          </>
        ) : isIosBrowserTab() ? (
          <p className="muted">
            Pe iPhone, notificările merg după ce adaugi aplicația pe ecranul principal: butonul Share, apoi „Adaugă pe
            ecranul principal”.
          </p>
        ) : (
          <p className="muted">Notificările nu sunt disponibile în acest browser.</p>
        )}
        {installPrompt ? (
          <button type="button" className="ghost-button" onClick={() => void installPrompt.prompt()}>
            Instalează aplicația pe telefon
          </button>
        ) : null}
      </section>

      <section className="card">
        <h2>Adrese salvate</h2>
        {savedAddresses.length === 0 ? <p className="muted">Salvează adresele folosite des, ca să comanzi mai repede.</p> : null}
        <ul className="list">
          {savedAddresses.map((saved) => (
            <li key={saved.id} className="list-item">
              <div>
                <strong>★ {saved.label}</strong>
                <span className="muted">{saved.address}</span>
              </div>
              <button
                type="button"
                className="text-button text-button-danger"
                onClick={() => deleteMutation.mutate(saved.id)}
                disabled={deleteMutation.isPending}
              >
                Șterge
              </button>
            </li>
          ))}
        </ul>
        <form
          className="stack"
          onSubmit={(event) => {
            event.preventDefault();
            createMutation.mutate();
          }}
        >
          <div className="field">
            <label htmlFor="saved-label">Nume</label>
            <input id="saved-label" value={label} onChange={(event) => setLabel(event.target.value)} placeholder="Ex: Acasă, Serviciu" />
          </div>
          <div className="field">
            <label htmlFor="saved-address">Adresa</label>
            <AddressAutocomplete
              id="saved-address"
              value={address}
              onChange={setAddress}
              search={apiService.searchPlaces}
              resolve={apiService.resolvePlace}
              placeholder="Caută adresa"
            />
          </div>
          {createMutation.error instanceof Error ? <div className="error-box">{createMutation.error.message}</div> : null}
          <button
            type="submit"
            className="secondary-button"
            disabled={createMutation.isPending || label.trim().length < 2 || address.address.trim().length < 5}
          >
            Salvează adresa
          </button>
        </form>
      </section>

      <button type="button" className="ghost-button" onClick={onLogout}>
        Ieși din cont
      </button>
    </div>
  );
};
