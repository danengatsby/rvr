import type { DriverRepositoryPort, RideRepositoryPort, RideWriteTransactionPort } from '@/modules/rides/domain/ports';
import { RideEntity } from '@/modules/rides/domain/entities/ride.entity';
import { DriverUnavailableError, RideNotFoundError } from '@/modules/rides/domain/errors/domain.error';
import { err, ok, type Result } from '@/modules/rides/domain/result';
import type { AssignDriverCommand } from '@/modules/rides/application/commands/assign-driver.command';
import type { RideRecord } from '@/types/models.types';

type AssignDriverUseCaseDependencies = {
  rideRepository: RideRepositoryPort;
  driverRepository: DriverRepositoryPort;
  rideWriter: RideWriteTransactionPort;
};

export const createAssignDriverUseCase = ({
  rideRepository,
  driverRepository,
  rideWriter,
}: AssignDriverUseCaseDependencies) => ({
  async execute(command: AssignDriverCommand): Promise<Result<RideRecord, Error>> {
    const [ride, driver] = await Promise.all([
      rideRepository.findById(command.rideId),
      driverRepository.findAvailableDriver
        ? driverRepository.findAvailableDriver(command.driverId)
        : driverRepository.findById(command.driverId),
    ]);

    if (!ride) {
      return err(new RideNotFoundError(command.rideId));
    }

    if (!driver) {
      return err(new DriverUnavailableError(command.driverId));
    }

    const rideEntity = RideEntity.rehydrate(ride);
    const assignResult = rideEntity.assign(driver.id, driver.currentVehicleId, {
      source: 'MANUAL_ASSIGN',
      requestedByUserId: command.requestedByUserId,
    });

    if (!assignResult.ok) {
      return assignResult;
    }

    const updatedRide = await rideWriter.updateRide(
      command.rideId,
      rideEntity.toPersistencePayload(),
      rideEntity.pullDomainEvents()
    );

    return ok(updatedRide);
  },
});
