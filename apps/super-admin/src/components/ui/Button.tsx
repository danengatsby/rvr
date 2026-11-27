import type { ButtonHTMLAttributes, PropsWithChildren } from 'react';

type ButtonProps = PropsWithChildren<
  ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: 'primary' | 'secondary' | 'ghost';
  }
>;

export const Button = ({ children, className = '', variant = 'primary', ...props }: ButtonProps) => (
  <button className={`button button-${variant} ${className}`.trim()} {...props}>
    {children}
  </button>
);
