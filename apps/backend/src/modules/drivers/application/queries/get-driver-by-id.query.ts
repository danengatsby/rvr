import type { DriverRepositoryPort } from '@/modules/drivers/domain/ports';

export const createGetDriverByIdQuery = (driverRepository: DriverRepositoryPort) => ({
  execute(id: string) {
    return driverRepository.findById(id);
  },
});
