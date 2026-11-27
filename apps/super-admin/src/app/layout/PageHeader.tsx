import type { PropsWithChildren, ReactNode } from 'react';

type PageHeaderProps = PropsWithChildren<{
  title: string;
  description: string;
  actions?: ReactNode;
}>;

export const PageHeader = ({ title, description, actions, children }: PageHeaderProps) => (
  <section className="page-shell">
    <div className="page-header">
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {actions ? <div className="page-actions">{actions}</div> : null}
    </div>
    {children}
  </section>
);
