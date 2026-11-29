import { Card } from '@/components/ui/Card';
import { labelFor, vehicleCategoryLabel } from '@/utils/labels';

type FleetReportProps = {
  data: Array<{ name: string; utilization: number }>;
};

export const FleetReport = ({ data }: FleetReportProps) => (
  <Card title="Utilizare flotă" description="În câte din ultimele 30 de zile au lucrat mașinile, pe categorii">
    <div className="stack">
      {data.map((item) => (
        <div key={item.name} className="hero-kpi">
          <strong>{labelFor(vehicleCategoryLabel, item.name)}</strong>
          <div className="muted">{item.utilization}% din zile cu curse</div>
        </div>
      ))}
    </div>
  </Card>
);
