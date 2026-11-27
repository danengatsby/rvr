import type { PropsWithChildren } from 'react';
import { useLocation } from 'react-router-dom';
import { findAppPageRouteMeta } from '@/app/router/routeMeta';
import { Card } from '@/components/ui/Card';
import { getErrorMessage } from '@/utils/errors';

type AppPageDataStateProps = PropsWithChildren<{
  isPending: boolean;
  isError: boolean;
  error: unknown;
}>;

export const AppPageDataState = ({ isPending, isError, error, children }: AppPageDataStateProps) => {
  const location = useLocation();
  const pageMeta = findAppPageRouteMeta(location.pathname);

  if (!pageMeta) {
    throw new Error(`App page metadata missing for current path: ${location.pathname}`);
  }

  if (!pageMeta.stateCopy) {
    return <>{children}</>;
  }

  if (isPending) {
    return <div className="empty-state">{pageMeta.stateCopy.loadingMessage}</div>;
  }

  if (isError) {
    return (
      <Card title={pageMeta.stateCopy.errorCardTitle} description={pageMeta.stateCopy.errorCardDescription}>
        <div className="field-error">{getErrorMessage(error, pageMeta.stateCopy.errorFallbackMessage)}</div>
      </Card>
    );
  }

  return <>{children}</>;
};
