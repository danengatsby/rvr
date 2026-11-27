import { Prisma } from '@prisma/client';
import type { DriverRatingSummary, RideRating } from '@taxi/shared';
import { prisma, runInTransaction } from '@/config/database';
import { NotFoundError, ConflictError } from '@/shared/domain/domain.error';

const rideRatingInclude = Prisma.validator<Prisma.RideRatingInclude>()({
  ride: {
    select: {
      pickupAddress: true,
      dropoffAddress: true,
      status: true,
    },
  },
});

type RideRatingEntity = Prisma.RideRatingGetPayload<{ include: typeof rideRatingInclude }>;

const toTimestamp = (value?: Date | null) => value?.toISOString();

const roundScore = (value: number) => Number(value.toFixed(2));

const toRideRatingRecord = (rating: RideRatingEntity): RideRating => ({
  id: rating.id,
  rideId: rating.rideId,
  driverId: rating.driverId,
  score: rating.score as RideRating['score'],
  comment: rating.comment ?? undefined,
  ratedBy: rating.ratedBy ?? undefined,
  createdAt: toTimestamp(rating.createdAt) ?? '',
  pickupAddress: rating.ride.pickupAddress,
  dropoffAddress: rating.ride.dropoffAddress,
  rideStatus: rating.ride.status,
});

export const rideRatingService = {
  async submitRideRating(rideId: string, ratedBy: string, payload: { score: number; comment?: string }) {
    return runInTransaction(async (tx) => {
      const ride = await tx.ride.findUnique({
        where: { id: rideId },
        select: {
          id: true,
          driverId: true,
          status: true,
        },
      });

      if (!ride) {
        throw new NotFoundError('Cursa pentru evaluare nu a fost găsită.', 'RIDE_NOT_FOUND');
      }

      if (ride.status !== 'COMPLETED') {
        throw new ConflictError('Poți evalua doar curse finalizate.', 'RIDE_RATING_NOT_ALLOWED');
      }

      if (!ride.driverId) {
        throw new ConflictError('Cursa nu are un șofer asociat pentru evaluare.', 'RIDE_DRIVER_MISSING');
      }

      const rating = await tx.rideRating.upsert({
        where: { rideId },
        update: {
          score: payload.score,
          comment: payload.comment?.trim() || null,
          ratedBy,
        },
        create: {
          rideId,
          driverId: ride.driverId,
          score: payload.score,
          comment: payload.comment?.trim() || null,
          ratedBy,
        },
        include: rideRatingInclude,
      });

      const aggregate = await tx.rideRating.aggregate({
        where: { driverId: ride.driverId },
        _avg: {
          score: true,
        },
      });

      await tx.driver.update({
        where: { id: ride.driverId },
        data: {
          ratingAvg: roundScore(aggregate._avg.score ?? 5),
        },
      });

      await tx.auditLog.create({
        data: {
          userId: ratedBy,
          action: 'RIDE_RATED',
          entityType: 'Ride',
          entityId: rideId,
          newData: {
            score: payload.score,
            comment: payload.comment?.trim() || null,
            driverId: ride.driverId,
          } as Prisma.InputJsonValue,
        },
      });

      return toRideRatingRecord(rating);
    });
  },

  async listDriverRatings(driverId: string) {
    const driver = await prisma.driver.findUnique({
      where: { id: driverId },
      select: { id: true },
    });

    if (!driver) {
      throw new NotFoundError('Șoferul pentru evaluări nu a fost găsit.', 'DRIVER_NOT_FOUND');
    }

    const ratings = await prisma.rideRating.findMany({
      where: { driverId },
      orderBy: { createdAt: 'desc' },
      include: rideRatingInclude,
    });

    return ratings.map(toRideRatingRecord);
  },

  async getDriverRatingSummary(driverId: string): Promise<DriverRatingSummary> {
    const ratings = await this.listDriverRatings(driverId);

    const distribution = [1, 2, 3, 4, 5].map((score) => ({
      score: score as DriverRatingSummary['distribution'][number]['score'],
      count: ratings.filter((rating) => rating.score === score).length,
    }));

    const monthlyAccumulator = new Map<string, { totalScore: number; totalRatings: number }>();

    for (const rating of ratings) {
      const month = rating.createdAt.slice(0, 7);
      const currentMonth = monthlyAccumulator.get(month) ?? { totalScore: 0, totalRatings: 0 };
      currentMonth.totalScore += rating.score;
      currentMonth.totalRatings += 1;
      monthlyAccumulator.set(month, currentMonth);
    }

    const monthlyTrend = [...monthlyAccumulator.entries()]
      .sort(([leftMonth], [rightMonth]) => leftMonth.localeCompare(rightMonth))
      .map(([month, entry]) => ({
        month,
        averageScore: roundScore(entry.totalScore / entry.totalRatings),
        totalRatings: entry.totalRatings,
      }));

    const totalRatings = ratings.length;
    const averageScore = totalRatings > 0 ? roundScore(ratings.reduce((sum, rating) => sum + rating.score, 0) / totalRatings) : 0;

    return {
      driverId,
      averageScore,
      totalRatings,
      distribution,
      monthlyTrend,
      latestRatings: ratings.slice(0, 5),
    };
  },
};
