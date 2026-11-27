import { useQuery } from '@tanstack/react-query';
import { Card } from '@/components/ui/Card';
import { apiService } from '@/services/api';
import { queryKeys } from '@/shared/queryKeys';
import { getErrorMessage } from '@/utils/errors';

type DriverRatingsPanelProps = {
  driverId?: string | null;
};

const renderScoreLabel = (score: number) => `${score} / 5`;

export const DriverRatingsPanel = ({ driverId }: DriverRatingsPanelProps) => {
  const summaryQuery = useQuery({
    queryKey: driverId ? queryKeys.drivers.ratingSummary(driverId) : queryKeys.drivers.all,
    queryFn: () => apiService.getDriverRatingSummary(driverId!),
    enabled: Boolean(driverId),
  });

  const ratingsQuery = useQuery({
    queryKey: driverId ? queryKeys.drivers.ratings(driverId) : queryKeys.drivers.all,
    queryFn: () => apiService.getDriverRatings(driverId!),
    enabled: Boolean(driverId),
  });

  if (!driverId) {
    return (
      <Card title="Evaluări șofer" description="Selectează un șofer pentru sumarul de rating și comentariile recente.">
        <div className="empty-state">Nu există un șofer selectat pentru evaluări.</div>
      </Card>
    );
  }

  if (summaryQuery.isPending || ratingsQuery.isPending) {
    return (
      <Card title="Evaluări șofer" description="Se încarcă distribuția scorurilor și comentariile recente.">
        <div className="empty-state">Se încarcă evaluările șoferului...</div>
      </Card>
    );
  }

  if (summaryQuery.isError) {
    return (
      <Card title="Evaluări șofer" description="Sumarul evaluărilor nu a putut fi încărcat.">
        <div className="field-error">{getErrorMessage(summaryQuery.error, 'Nu am putut încărca sumarul evaluărilor.')}</div>
      </Card>
    );
  }

  if (ratingsQuery.isError) {
    return (
      <Card title="Evaluări șofer" description="Lista comentariilor nu a putut fi încărcată.">
        <div className="field-error">{getErrorMessage(ratingsQuery.error, 'Nu am putut încărca evaluările șoferului.')}</div>
      </Card>
    );
  }

  const summary = summaryQuery.data;
  const ratings = ratingsQuery.data ?? [];

  return (
    <Card
      title="Evaluări șofer"
      description={
        summary.totalRatings > 0
          ? `Scor mediu ${summary.averageScore.toFixed(2)} din ${summary.totalRatings} evaluări salvate.`
          : 'Încă nu există evaluări înregistrate pentru acest șofer.'
      }
    >
      {summary.totalRatings > 0 ? (
        <div className="stack">
          <div className="driver-ratings-overview">
            <div className="driver-rating-score-card">
              <span className="driver-rating-score-value">{summary.averageScore.toFixed(2)}</span>
              <span className="muted">Media curentă</span>
            </div>
            <div className="driver-rating-score-card">
              <span className="driver-rating-score-value">{summary.totalRatings}</span>
              <span className="muted">Evaluări totale</span>
            </div>
          </div>

          <div className="driver-ratings-distribution">
            {summary.distribution
              .slice()
              .reverse()
              .map((entry) => {
                const width = summary.totalRatings > 0 ? `${(entry.count / summary.totalRatings) * 100}%` : '0%';

                return (
                  <div key={entry.score} className="driver-ratings-row">
                    <span className="driver-ratings-row-label">{renderScoreLabel(entry.score)}</span>
                    <div className="driver-ratings-row-bar">
                      <div className="driver-ratings-row-bar-fill" style={{ width }} />
                    </div>
                    <strong>{entry.count}</strong>
                  </div>
                );
              })}
          </div>

          <div className="stack">
            <strong>Comentarii recente</strong>
            {ratings.length ? (
              <div className="driver-rating-comment-list">
                {ratings.slice(0, 6).map((rating) => (
                  <article key={rating.id} className="driver-rating-comment-card">
                    <div className="driver-rating-comment-head">
                      <strong>{renderScoreLabel(rating.score)}</strong>
                      <span className="muted">{new Date(rating.createdAt).toLocaleString('ro-RO')}</span>
                    </div>
                    <div className="muted">
                      {rating.pickupAddress} → {rating.dropoffAddress}
                    </div>
                    <p>{rating.comment?.trim() || 'Fără comentariu textual.'}</p>
                  </article>
                ))}
              </div>
            ) : (
              <div className="empty-state">Nu există comentarii pentru acest șofer.</div>
            )}
          </div>
        </div>
      ) : (
        <div className="empty-state">Prima evaluare va apărea după închiderea unei curse și completarea scorului în detaliul cursei.</div>
      )}
    </Card>
  );
};
