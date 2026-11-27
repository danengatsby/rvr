import { env } from '@/config/env';

type SmartbillInvoiceDraft = {
  invoiceNumber: string;
  smartbillId?: string;
  pdfUrl?: string;
};

const buildFallbackInvoiceNumber = () => {
  const now = new Date();
  const year = now.getUTCFullYear();
  const sequence = now.getTime().toString();

  return `${env.SMARTBILL_SERIES}-${year}-${sequence}`;
};

export const smartbillService = {
  async issueInvoice(payload: {
    clientName: string;
    total: number;
    currency: string;
    description: string;
  }): Promise<SmartbillInvoiceDraft> {
    if (!env.FEATURE_SMARTBILL || !env.SMARTBILL_USERNAME || !env.SMARTBILL_TOKEN || !env.SMARTBILL_CIF) {
      return {
        invoiceNumber: buildFallbackInvoiceNumber(),
      };
    }

    const authorization = Buffer.from(`${env.SMARTBILL_USERNAME}:${env.SMARTBILL_TOKEN}`).toString('base64');
    const response = await fetch('https://ws.smartbill.ro/SBORO/api/invoice', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authorization}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        companyVatCode: env.SMARTBILL_CIF,
        seriesName: env.SMARTBILL_SERIES,
        client: {
          name: payload.clientName,
        },
        issueDate: new Date().toISOString().slice(0, 10),
        currency: payload.currency,
        products: [
          {
            name: payload.description,
            quantity: 1,
            price: payload.total,
            isTaxIncluded: true,
            vatPercentage: 19,
          },
        ],
      }),
    });

    if (!response.ok) {
      return {
        invoiceNumber: buildFallbackInvoiceNumber(),
      };
    }

    const data = (await response.json()) as {
      number?: string;
      series?: string;
      documentUrl?: string;
      id?: string;
    };

    return {
      invoiceNumber: data.number ? `${data.series ?? env.SMARTBILL_SERIES}-${data.number}` : buildFallbackInvoiceNumber(),
      smartbillId: data.id,
      pdfUrl: data.documentUrl,
    };
  },
};
