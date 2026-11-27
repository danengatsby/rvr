import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card } from '@/components/ui/Card';
import type { Driver } from '@/types/driver.types';

type DriverStatsProps = {
  driver?: Driver | null;
};

export const DriverStats = ({ driver }: DriverStatsProps) => {
  if (!driver) {
    return <div className="empty-state">Selectează un șofer pentru grafice de performanță.</div>;
  }

  const data = [
    { label: 'Ore', value: driver.hoursWorked ?? 0 },
    { label: 'Venit', value: (driver.revenueToday ?? 0) / 10 },
    { label: 'Rating', value: Number((driver.ratingAvg * 10).toFixed(2)) },
  ];

  return (
    <Card title="Performanță șofer" description="Ore lucrate, venit și rating curent">
      <div style={{ width: '100%', height: 260 }}>
        <ResponsiveContainer>
          <BarChart data={data}>
            <CartesianGrid strokeDasharray="3 3" stroke="#dbe4ee" />
            <XAxis dataKey="label" tickLine={false} axisLine={false} />
            <YAxis tickLine={false} axisLine={false} />
            <Tooltip />
            <Bar dataKey="value" fill="#0f766e" radius={[12, 12, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
};
