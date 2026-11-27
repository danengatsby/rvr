import { prismaBaseClient } from '../src/prisma/client';
import { decryptSensitiveValue, hashSensitiveValue } from '../src/shared/security/sensitive-data';

const run = async () => {
  const drivers = await prismaBaseClient.driver.findMany({
    where: { cnp: { not: null }, cnpHash: { not: null } },
    select: { id: true, cnp: true },
  });

  let updated = 0;
  for (const driver of drivers) {
    const cnp = decryptSensitiveValue(driver.cnp);
    if (!cnp) {
      throw new Error(`Cannot decrypt CNP for driver ${driver.id}; refusing to start with incomplete lookup hashes.`);
    }

    const cnpHash = hashSensitiveValue(cnp);
    if (!cnpHash) {
      throw new Error(`Cannot calculate CNP lookup hash for driver ${driver.id}.`);
    }

    const result = await prismaBaseClient.driver.updateMany({
      where: { id: driver.id, cnpHash: { not: cnpHash } },
      data: { cnpHash },
    });
    updated += result.count;
  }

  console.info(`Rekeyed ${updated} driver CNP lookup hashes.`);
};

run()
  .catch((error) => {
    console.error('Failed to rekey driver CNP lookup hashes.', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prismaBaseClient.$disconnect();
  });
