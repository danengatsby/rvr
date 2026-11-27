import type { PropsWithChildren } from 'react';
import { Card } from '@/components/ui/Card';
import { getErrorMessage } from '@/utils/errors';

type SectionDataStateProps = PropsWithChildren<{
  isPending: boolean;
  loadingMessage: string;
  isError?: boolean;
  error?: unknown;
  errorMessage?: string | null;
  errorFallbackMessage?: string;
  errorCardTitle?: string;
  errorCardDescription?: string;
}>;

export const SectionDataState = ({
  isPending,
  loadingMessage,
  isError = false,
  error,
  errorMessage,
  errorFallbackMessage = 'Nu am putut încărca datele pentru această secțiune.',
  errorCardTitle,
  errorCardDescription,
  children,
}: SectionDataStateProps) => {
  if (isPending) {
    return <div className="empty-state">{loadingMessage}</div>;
  }

  const resolvedError = errorMessage ?? (isError ? getErrorMessage(error, errorFallbackMessage) : null);

  if (resolvedError) {
    if (errorCardTitle || errorCardDescription) {
      return (
        <Card title={errorCardTitle} description={errorCardDescription}>
          <div className="field-error">{resolvedError}</div>
        </Card>
      );
    }

    return <div className="field-error">{resolvedError}</div>;
  }

  return <>{children}</>;
};
