import { StatCard } from '@/components/shared/StatCard';

type StatsWidgetsProps = {
  activeRides: number;
  availableDrivers: number;
  dailyRevenue: number;
  pendingRequests: number;
};

export const StatsWidgets = ({
  activeRides,
  availableDrivers,
  dailyRevenue,
  pendingRequests,
}: StatsWidgetsProps) => (
  <section className="kpi-grid">
    <StatCard label="Curse active" value={activeRides} detail="Monitorizare live în dispecerat" />
    <StatCard
      label="Șoferi disponibili"
      value={availableDrivers}
      detail="Alocează automat pe baza distanței"
    />
    <StatCard label="Venit zilnic" value={dailyRevenue} detail="Încasări cash și card" kind="currency" />
    <StatCard label="Comenzi în așteptare" value={pendingRequests} detail="Necesită alocare rapidă" />
  </section>
);
