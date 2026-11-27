import type { RideRepositoryPort, RideWriteTransactionPort } from '@/modules/rides/domain/ports';
import { RideEntity } from '@/modules/rides/domain/entities/ride.entity';
import { RideNotFoundError } from '@/modules/rides/domain/errors/domain.error';
import { err, ok, type Result } from '@/modules/rides/domain/result';
import type { UpdateRideStatusCommand } from '@/modules/rides/application/commands/update-ride-status.command';
import type { RideRecord } from '@/types/models.types';

type UpdateRideStatusUseCaseDependencies = {
  rideRepository: RideRepositoryPort;
  rideWriter: RideWriteTransactionPort;
};

export const createUpdateRideStatusUseCase = ({
  rideRepository,
  rideWriter,
}: UpdateRideStatusUseCaseDependencies) => ({
  async execute(command: UpdateRideStatusCommand): Promise<Result<RideRecord, Error>> {
    const ride = await rideRepository.findById(command.rideId);

    if (!ride) {
      return err(new RideNotFoundError(command.rideId));
    }

    const rideEntity = RideEntity.rehydrate(ride);
    const transitionResult = rideEntity.transitionTo(command.status, command.cancelReason);

    if (!transitionResult.ok) {
      return transitionResult;
    }

    const updatedRide = await rideWriter.updateRide(
      command.rideId,
      rideEntity.toPersistencePayload(),
      rideEntity.pullDomainEvents()
    );

    return ok(updatedRide);
  },
});
