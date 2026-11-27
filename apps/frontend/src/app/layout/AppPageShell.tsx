import type { PropsWithChildren, ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { buildDocumentTitle, findAppPageRouteMeta } from '@/app/router/routeMeta';
import { PageHeader } from '@/app/layout/PageHeader';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

type AppPageShellProps = PropsWithChildren<{
  actions?: ReactNode;
}>;

export const AppPageShell = ({ actions, children }: AppPageShellProps) => {
  const location = useLocation();
  const pageMeta = findAppPageRouteMeta(location.pathname);

  if (!pageMeta) {
    throw new Error(`App page metadata missing for current path: ${location.pathname}`);
  }

  useDocumentTitle(buildDocumentTitle(pageMeta.title));

  return (
    <PageHeader
      title={pageMeta.title}
      description={pageMeta.description}
      actions={actions}
    >
      {children}
    </PageHeader>
  );
};
