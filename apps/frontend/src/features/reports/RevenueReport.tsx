import { Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { Card } from '@/components/ui/Card';

type RevenueReportProps = {
  data: Array<{ name: string; value: number }>;
};

export const RevenueReport = ({ data }: RevenueReportProps) => (
  <Card title="Venituri per zonă" description="Distribuție pe zone tarifare">
    <div style={{ width: '100%', height: 280 }}>
      <ResponsiveContainer>
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" innerRadius={55} outerRadius={92} fill="#0f766e" />
          <Tooltip />
        </PieChart>
      </ResponsiveContainer>
    </div>
  </Card>
);
