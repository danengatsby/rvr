import type { PropsWithChildren, ReactNode } from 'react';

type CardProps = PropsWithChildren<{
  title?: string;
  description?: string;
  actions?: ReactNode;
}>;

export const Card = ({ title, description, actions, children }: CardProps) => (
  <section className="panel">
    {(title || description || actions) && (
      <div className="panel-header">
        <div>
          {title ? <h3>{title}</h3> : null}
          {description ? <p className="muted">{description}</p> : null}
        </div>
        {actions}
      </div>
    )}
    {children}
  </section>
);
