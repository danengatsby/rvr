import { Prisma } from '@prisma/client';
import { prisma } from '@/config/database';
import { smartbillService } from '@/modules/billing/smartbill.service';
import { ConflictError, NotFoundError } from '@/shared/domain/domain.error';
import { emailService } from '@/services/email.service';

const toNumber = (value: Prisma.Decimal | number | null | undefined) => Number(value ?? 0);
const toTimestamp = (value?: Date | null) => value?.toISOString();

const invoiceInclude = Prisma.validator<Prisma.InvoiceInclude>()({
  rides: {
    select: {
      id: true,
      pickupAddress: true,
      dropoffAddress: true,
      price: true,
      completedAt: true,
    },
    orderBy: {
      createdAt: 'desc',
    },
  },
});

type InvoiceEntity = Prisma.InvoiceGetPayload<{ include: typeof invoiceInclude }>;

const mapCorporateAccountRecord = (account: {
  id: string;
  name: string;
  vatNumber: string;
  address: string;
  email: string;
  invoiceEmail: string;
  paymentTerms: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}) => ({
  id: account.id,
  name: account.name,
  vatNumber: account.vatNumber,
  address: account.address,
  email: account.email,
  invoiceEmail: account.invoiceEmail,
  paymentTerms: account.paymentTerms,
  isActive: account.isActive,
  createdAt: account.createdAt.toISOString(),
  updatedAt: account.updatedAt.toISOString(),
});

const mapInvoiceRecord = (invoice: InvoiceEntity) => ({
  id: invoice.id,
  invoiceNumber: invoice.invoiceNumber,
  clientId: invoice.clientId ?? undefined,
  corporateAccountId: invoice.corporateAccountId ?? undefined,
  subtotal: toNumber(invoice.subtotal),
  vatAmount: toNumber(invoice.vatAmount),
  total: toNumber(invoice.total),
  currency: invoice.currency,
  status: invoice.status,
  issuedAt: toTimestamp(invoice.issuedAt),
  dueAt: toTimestamp(invoice.dueAt),
  paidAt: toTimestamp(invoice.paidAt),
  pdfUrl: invoice.pdfUrl ?? undefined,
  smartbillId: invoice.smartbillId ?? undefined,
  rides: invoice.rides.map((ride) => ({
    id: ride.id,
    pickupAddress: ride.pickupAddress,
    dropoffAddress: ride.dropoffAddress,
    price: toNumber(ride.price),
    completedAt: toTimestamp(ride.completedAt),
  })),
  createdAt: invoice.createdAt.toISOString(),
  updatedAt: invoice.updatedAt.toISOString(),
});

const addDays = (date: Date, days: number) => {
  const nextDate = new Date(date);
  nextDate.setUTCDate(nextDate.getUTCDate() + days);
  return nextDate;
};

export const billingService = {
  async listCorporateAccounts() {
    const accounts = await prisma.corporateAccount.findMany({
      orderBy: {
        createdAt: 'desc',
      },
    });

    return accounts.map(mapCorporateAccountRecord);
  },

  async createCorporateAccount(input: {
    name: string;
    vatNumber: string;
    address: string;
    email: string;
    invoiceEmail: string;
    paymentTerms?: number;
  }) {
    const account = await prisma.corporateAccount.create({
      data: {
        name: input.name,
        vatNumber: input.vatNumber,
        address: input.address,
        email: input.email,
        invoiceEmail: input.invoiceEmail,
        paymentTerms: input.paymentTerms ?? 30,
      },
    });

    return mapCorporateAccountRecord(account);
  },

  async listInvoices() {
    const invoices = await prisma.invoice.findMany({
      include: invoiceInclude,
      orderBy: {
        createdAt: 'desc',
      },
    });

    return invoices.map(mapInvoiceRecord);
  },

  async listInvoicesForClient(clientId: string) {
    const invoices = await prisma.invoice.findMany({
      where: {
        clientId,
      },
      include: invoiceInclude,
      orderBy: {
        createdAt: 'desc',
      },
    });

    return invoices.map(mapInvoiceRecord);
  },

  async issueInvoiceForRide(rideId: string) {
    const ride = await prisma.ride.findUnique({
      where: {
        id: rideId,
      },
      include: {
        client: true,
        corporateAccount: true,
        payment: true,
        invoice: {
          include: invoiceInclude,
        },
      },
    });

    if (!ride) {
      throw new NotFoundError('Cursa nu există.', 'RIDE_NOT_FOUND');
    }

    if (ride.invoice) {
      return mapInvoiceRecord(ride.invoice);
    }

    if (ride.status !== 'COMPLETED') {
      throw new ConflictError('Factura poate fi emisă doar pentru curse finalizate.', 'RIDE_NOT_COMPLETED');
    }

    if (!ride.clientId && !ride.corporateAccountId) {
      throw new ConflictError('Factura necesită un client sau un cont corporate asociat.', 'INVOICE_SUBJECT_MISSING');
    }

    const total = toNumber(ride.price);

    if (total <= 0) {
      throw new ConflictError('Cursa nu are o valoare facturabilă.', 'INVOICE_TOTAL_INVALID');
    }

    const subtotal = Number((total / 1.19).toFixed(2));
    const vatAmount = Number((total - subtotal).toFixed(2));
    const issuedAt = new Date();
    const dueAt = addDays(issuedAt, ride.corporateAccount?.paymentTerms ?? 0);

    const claim = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw(Prisma.sql`SELECT id FROM rides WHERE id = ${rideId}::uuid FOR UPDATE`);
      const currentRide = await tx.ride.findUnique({
        where: { id: rideId },
        include: { invoice: { include: invoiceInclude } },
      });
      if (!currentRide) {
        throw new NotFoundError('Cursa nu există.', 'RIDE_NOT_FOUND');
      }
      if (currentRide.invoice) {
        return { claimed: false as const, invoice: currentRide.invoice };
      }

      const placeholder = await tx.invoice.create({
        data: {
          invoiceNumber: `PENDING-${rideId}`,
          clientId: ride.clientId,
          corporateAccountId: ride.corporateAccountId,
          subtotal,
          vatAmount,
          total,
          currency: 'RON',
          status: 'DRAFT',
        },
      });
      await tx.ride.update({
        where: { id: rideId },
        data: { invoiceId: placeholder.id },
      });

      const claimedInvoice = await tx.invoice.findUniqueOrThrow({
        where: { id: placeholder.id },
        include: invoiceInclude,
      });
      return { claimed: true as const, invoice: claimedInvoice };
    });

    if (!claim.claimed) {
      return mapInvoiceRecord(claim.invoice);
    }

    const smartbillDraft = await smartbillService.issueInvoice({
      clientName: ride.corporateAccount?.name ?? ride.client?.name ?? ride.client?.phone ?? 'Client Taxi',
      total,
      currency: 'RON',
      description: `Cursă taxi ${rideId.slice(-6).toUpperCase()}`,
    });

    const invoice = await prisma.$transaction(async (tx) => {
      const createdInvoice = await tx.invoice.update({
        where: { id: claim.invoice.id },
        data: {
          invoiceNumber: smartbillDraft.invoiceNumber,
          status: 'ISSUED',
          issuedAt,
          dueAt: ride.corporateAccount ? dueAt : issuedAt,
          pdfUrl: smartbillDraft.pdfUrl,
          smartbillId: smartbillDraft.smartbillId,
        },
        include: invoiceInclude,
      });

      await tx.ride.update({
        where: {
          id: rideId,
        },
        data: {
          invoiceId: createdInvoice.id,
        },
      });

      if (ride.payment) {
        await tx.payment.update({
          where: {
            rideId,
          },
          data: {
            invoiceNumber: smartbillDraft.invoiceNumber,
          },
        });
      }

      return createdInvoice;
    });

    const recipientEmail = ride.corporateAccount?.invoiceEmail ?? ride.client?.email;

    if (recipientEmail) {
      await emailService.send({
        to: recipientEmail,
        template: 'operational-message',
        vars: {
          subject: `Factura ${invoice.invoiceNumber}`,
          body: `Factura pentru cursa ${rideId.slice(-6).toUpperCase()} a fost emisă cu total ${total.toFixed(2)} RON.${
            invoice.pdfUrl ? ` Link descărcare: ${invoice.pdfUrl}` : ''
          }`,
        },
      });
    }

    return mapInvoiceRecord(invoice);
  },
};
