import { Card } from '@/components/ui/Card';
import { formatCurrency } from '@/utils/formatters';

type DriverReportProps = {
  data: Array<{ name: string; revenue: number }>;
};

export const DriverReport = ({ data }: DriverReportProps) => (
  <Card title="Performanță șoferi" description="Venit comparativ pentru top șoferi">
    <div className="stack">
      {data.map((item) => (
        <div key={item.name} className="hero-kpi">
          <strong>{item.name}</strong>
          <div className="muted">{formatCurrency(item.revenue)}</div>
        </div>
      ))}
    </div>
  </Card>
);
