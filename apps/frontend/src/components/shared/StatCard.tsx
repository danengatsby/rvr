import { formatCurrency } from '@/utils/formatters';

type StatCardProps = {
  label: string;
  value: number;
  detail: string;
  kind?: 'currency' | 'number';
};

export const StatCard = ({ label, value, detail, kind = 'number' }: StatCardProps) => (
  <article className="stat-card">
    <span className="stat-card-label">{label}</span>
    <div className="stat-card-value">{kind === 'currency' ? formatCurrency(value) : value}</div>
    <span className="detail-text">{detail}</span>
  </article>
);
