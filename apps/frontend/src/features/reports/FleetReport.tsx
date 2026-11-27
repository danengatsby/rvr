import { Card } from '@/components/ui/Card';

type FleetReportProps = {
  data: Array<{ name: string; utilization: number }>;
};

export const FleetReport = ({ data }: FleetReportProps) => (
  <Card title="Utilizare flotă" description="Grad de utilizare pe categorie de vehicul">
    <div className="stack">
      {data.map((item) => (
        <div key={item.name} className="hero-kpi">
          <strong>{item.name}</strong>
          <div className="muted">{item.utilization}% utilizare</div>
        </div>
      ))}
    </div>
  </Card>
);
