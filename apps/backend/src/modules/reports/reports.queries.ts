import { Prisma } from '@prisma/client';

const fleetCategories = Prisma.sql`ARRAY['SEDAN', 'SUV', 'VAN', 'PREMIUM', 'ELECTRIC']`;

export const reportsQueries = {
  dashboardKpis(organizationId: string, startOfDay: Date, nextDay: Date, expiringThreshold: Date) {
    return Prisma.sql`
      SELECT
        (SELECT COUNT(*) FROM rides WHERE organization_id = ${organizationId}::uuid AND status IN ('ASSIGNED', 'DRIVER_ON_WAY', 'IN_PROGRESS'))::int AS "activeRides",
        (SELECT COUNT(*) FROM drivers WHERE organization_id = ${organizationId}::uuid AND status = 'DISPONIBIL')::int AS "availableDrivers",
        COALESCE(
          (
            SELECT SUM(price)::double precision
            FROM rides
            WHERE organization_id = ${organizationId}::uuid AND created_at >= ${startOfDay} AND created_at < ${nextDay}
          ),
          0
        ) AS "dailyRevenue",
        (SELECT COUNT(*) FROM rides WHERE organization_id = ${organizationId}::uuid AND status = 'PENDING')::int AS "pendingRequests",
        (
          (SELECT COUNT(*) FROM vehicles WHERE organization_id = ${organizationId}::uuid AND (itp_expiry <= ${expiringThreshold} OR rca_expiry <= ${expiringThreshold}))
          +
          (SELECT COUNT(*) FROM drivers WHERE organization_id = ${organizationId}::uuid AND license_expiry <= ${expiringThreshold})
        )::int AS "expiringDocuments"
    `;
  },

  revenueSeries(organizationId: string, windowStart: Date, nextDay: Date, timeZone = 'Europe/Bucharest') {
    return Prisma.sql`
      SELECT
        DATE_TRUNC('day', created_at AT TIME ZONE ${timeZone})::date AS "day",
        COALESCE(SUM(price)::double precision, 0) AS "revenue"
      FROM rides
      WHERE organization_id = ${organizationId}::uuid AND created_at >= ${windowStart} AND created_at < ${nextDay}
      GROUP BY DATE_TRUNC('day', created_at AT TIME ZONE ${timeZone})::date
      ORDER BY "day" ASC
    `;
  },

  driverDailyMetrics(organizationId: string, startOfDay: Date, nextDay: Date) {
    return Prisma.sql`
      SELECT
        d.id AS "driverId",
        COALESCE(SUM(r.price)::double precision, 0) AS "revenueToday",
        COALESCE((SUM(COALESCE(r.duration_min, 0))::numeric / 60.0)::double precision, 0) AS "hoursWorked"
      FROM drivers d
      LEFT JOIN rides r
        ON r.driver_id = d.id
       AND r.organization_id = ${organizationId}::uuid
       AND r.created_at >= ${startOfDay}
       AND r.created_at < ${nextDay}
      WHERE d.organization_id = ${organizationId}::uuid
      GROUP BY d.id, d.full_name
      ORDER BY "revenueToday" DESC, d.full_name ASC
    `;
  },

  revenueByZone(organizationId: string) {
    return Prisma.sql`
      SELECT
        COALESCE(tz.name, 'Necategorizat') AS "name",
        COALESCE(SUM(r.price)::double precision, 0) AS "value"
      FROM rides r
      LEFT JOIN tariff_zones tz ON tz.id = r.tariff_zone_id AND tz.organization_id = r.organization_id
      WHERE r.organization_id = ${organizationId}::uuid
      GROUP BY COALESCE(tz.name, 'Necategorizat')
      ORDER BY "value" DESC, "name" ASC
    `;
  },

  driverPerformance(organizationId: string) {
    return Prisma.sql`
      SELECT
        d.full_name AS "name",
        COALESCE(
          SUM(CASE WHEN r.status = 'COMPLETED' THEN r.price ELSE 0 END)::double precision,
          0
        ) AS "revenue"
      FROM drivers d
      LEFT JOIN rides r ON r.driver_id = d.id AND r.organization_id = ${organizationId}::uuid
      WHERE d.organization_id = ${organizationId}::uuid
      GROUP BY d.id, d.full_name
      ORDER BY "revenue" DESC, d.full_name ASC
    `;
  },

  /**
   * Share of the last 30 days in which a category's vehicles did at least one completed ride:
   * vehicle-days with a ride ÷ (vehicles × 30). Bounded 0–100 and readable as "how many days
   * the cars actually worked". Retired vehicles are left out.
   */
  fleetUtilization(organizationId: string) {
    return Prisma.sql`
      WITH categories AS (
        SELECT UNNEST(${fleetCategories}) AS category
      ),
      vehicle_counts AS (
        SELECT category::text AS category, COUNT(*)::int AS vehicle_count
        FROM vehicles
        WHERE organization_id = ${organizationId}::uuid AND category IS NOT NULL AND status <> 'RETRAS'
        GROUP BY category::text
      ),
      working_days AS (
        SELECT
          v.category::text AS category,
          COUNT(DISTINCT v.id::text || ':' || (r.completed_at AT TIME ZONE 'Europe/Bucharest')::date::text)::int AS vehicle_days
        FROM rides r
        JOIN vehicles v ON v.id = r.vehicle_id
        WHERE r.organization_id = ${organizationId}::uuid
          AND r.status = 'COMPLETED'
          AND r.completed_at >= NOW() - INTERVAL '30 days'
          AND v.category IS NOT NULL
          AND v.status <> 'RETRAS'
        GROUP BY v.category::text
      )
      SELECT
        c.category AS "name",
        CASE
          WHEN COALESCE(vc.vehicle_count, 0) = 0 THEN 0
          ELSE LEAST(100, ROUND(COALESCE(wd.vehicle_days, 0)::numeric * 100 / (vc.vehicle_count * 30), 0))::double precision
        END AS "utilization"
      FROM categories c
      LEFT JOIN vehicle_counts vc ON vc.category = c.category
      LEFT JOIN working_days wd ON wd.category = c.category
      ORDER BY ARRAY_POSITION(${fleetCategories}, c.category)
    `;
  },
};
