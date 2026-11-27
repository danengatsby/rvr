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

  revenueSeries(organizationId: string, windowStart: Date, nextDay: Date) {
    return Prisma.sql`
      SELECT
        DATE_TRUNC('day', created_at)::date AS "day",
        COALESCE(SUM(price)::double precision, 0) AS "revenue"
      FROM rides
      WHERE organization_id = ${organizationId}::uuid AND created_at >= ${windowStart} AND created_at < ${nextDay}
      GROUP BY DATE_TRUNC('day', created_at)::date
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

  fleetUtilization(organizationId: string) {
    return Prisma.sql`
      WITH categories AS (
        SELECT UNNEST(${fleetCategories}) AS category
      ),
      vehicle_counts AS (
        SELECT category::text AS category, COUNT(*)::int AS vehicle_count
        FROM vehicles
        WHERE organization_id = ${organizationId}::uuid AND category IS NOT NULL
        GROUP BY category::text
      ),
      ride_counts AS (
        SELECT v.category::text AS category, COUNT(r.id)::int AS ride_count
        FROM vehicles v
        LEFT JOIN rides r ON r.vehicle_id = v.id AND r.organization_id = ${organizationId}::uuid
        WHERE v.organization_id = ${organizationId}::uuid AND v.category IS NOT NULL
        GROUP BY v.category::text
      )
      SELECT
        c.category AS "name",
        CASE
          WHEN COALESCE(vc.vehicle_count, 0) = 0 THEN 0
          ELSE ROUND((COALESCE(rc.ride_count, 0)::numeric / vc.vehicle_count) * 10, 0)::double precision
        END AS "utilization"
      FROM categories c
      LEFT JOIN vehicle_counts vc ON vc.category = c.category
      LEFT JOIN ride_counts rc ON rc.category = c.category
      ORDER BY ARRAY_POSITION(${fleetCategories}, c.category)
    `;
  },
};
