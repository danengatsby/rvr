import type { DriverRepositoryPort } from '@/modules/drivers/domain/ports';

export const createListDriversQuery = (driverRepository: DriverRepositoryPort) => ({
  execute(page = 1, pageSize = 10) {
    return driverRepository.findMany(page, pageSize);
  },
});
