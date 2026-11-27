import type { PropsWithChildren } from 'react';

type ModalProps = PropsWithChildren<{
  title: string;
  open: boolean;
  onClose: () => void;
}>;

export const Modal = ({ title, open, onClose, children }: ModalProps) => {
  if (!open) {
    return null;
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.38)',
        display: 'grid',
        placeItems: 'center',
        zIndex: 40,
        padding: 16,
      }}
      role="presentation"
      onClick={onClose}
    >
      <div
        className="panel"
        style={{ maxWidth: 760, width: '100%' }}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="panel-header">
          <h3>{title}</h3>
          <button className="button button-ghost" onClick={onClose} type="button">
            Închide
          </button>
        </div>
        {children}
      </div>
    </div>
  );
};
