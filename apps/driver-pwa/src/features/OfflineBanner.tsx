type OfflineBannerProps = {
  isOnline: boolean;
  wasOffline: boolean;
  offlineSince: string | null;
  pendingLocationCount: number;
};

const getOfflineMinutes = (offlineSince: string | null) => {
  if (!offlineSince) {
    return 0;
  }

  const elapsedMs = Date.now() - new Date(offlineSince).getTime();
  return Math.max(0, Math.floor(elapsedMs / 60_000));
};

export const OfflineBanner = ({
  isOnline,
  wasOffline,
  offlineSince,
  pendingLocationCount,
}: OfflineBannerProps) => {
  if (isOnline && !wasOffline) {
    return null;
  }

  const offlineMinutes = getOfflineMinutes(offlineSince);

  if (!isOnline) {
    return (
      <div className="offline-banner offline-banner-warning" role="status">
        <span className="offline-banner-dot" />
        <span>
          Fără conexiune
          {offlineMinutes > 0 ? ` de ${offlineMinutes} min` : ''}
          {pendingLocationCount > 0 ? ` • ${pendingLocationCount} locații în așteptare` : ''}
        </span>
      </div>
    );
  }

  return (
    <div className="offline-banner offline-banner-success" role="status">
      <span className="offline-banner-dot" />
      <span>
        Conexiune restabilită
        {pendingLocationCount > 0 ? ` • ${pendingLocationCount} locații în curs de sincronizare` : ''}
      </span>
    </div>
  );
};
