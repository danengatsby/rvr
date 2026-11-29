import { isRouteErrorResponse, useRouteError } from 'react-router-dom';
import { buildDocumentTitle, getAppPagePath } from '@/app/router/routeMeta';
import { Button } from '@/components/ui/Button';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

type RouteMessageProps = {
  title: string;
  message: string;
  showReload?: boolean;
};

const RouteMessage = ({ title, message, showReload = false }: RouteMessageProps) => {
  useDocumentTitle(buildDocumentTitle(title));

  return (
    <div className="route-error">
      <section className="panel route-error-card" role="alert">
        <h1>{title}</h1>
        <p className="muted">{message}</p>
        <div className="page-actions">
          {showReload ? <Button onClick={() => window.location.reload()}>Reîncarcă pagina</Button> : null}
          {/* Full navigation instead of client routing: it also recovers from a broken app state. */}
          <a className={`button ${showReload ? 'button-secondary' : 'button-primary'}`} href={getAppPagePath('dashboard')}>
            Înapoi la dashboard
          </a>
        </div>
      </section>
    </div>
  );
};

export const NotFoundPage = () => (
  <RouteMessage
    title="Pagina nu există"
    message="Adresa accesată nu corespunde niciunei pagini din platformă. Verifică link-ul sau întoarce-te la dashboard."
  />
);

// After a deploy, tabs opened on the previous version request page chunks that no longer exist.
const isStaleChunkError = (error: unknown) =>
  error instanceof Error &&
  /dynamically imported module|Importing a module script failed|error loading dynamically imported module/i.test(
    error.message
  );

export const RouteErrorPage = () => {
  const error = useRouteError();

  if (isRouteErrorResponse(error) && error.status === 404) {
    return <NotFoundPage />;
  }

  console.error('Route render failed', error);

  if (isStaleChunkError(error)) {
    return (
      <RouteMessage
        title="Aplicația a fost actualizată"
        message="A apărut o versiune nouă a platformei. Reîncarcă pagina pentru a continua."
        showReload
      />
    );
  }

  return (
    <RouteMessage
      title="Ceva nu a funcționat"
      message="Pagina a întâmpinat o eroare neașteptată. Reîncarcă pagina; dacă problema persistă, contactează administratorul."
      showReload
    />
  );
};
