import PDFDocument from 'pdfkit';
import type { Driver, ReportsOverview, VehicleRecord } from '@/types/models.types';

const currencyFormatter = new Intl.NumberFormat('ro-RO', {
  style: 'currency',
  currency: 'RON',
});

const renderSection = (document: PDFKit.PDFDocument, title: string, lines: string[]) => {
  document.moveDown();
  document.fontSize(14).fillColor('#102033').text(title, { underline: true });
  document.moveDown(0.5);
  document.fontSize(11).fillColor('#243447');

  if (lines.length === 0) {
    document.text('Nu exista date disponibile pentru aceasta sectiune.');
    return;
  }

  for (const line of lines) {
    document.text(`- ${line}`);
  }
};

type FleetReportColumn = {
  label: string;
  width: number;
  align?: 'left' | 'center' | 'right';
  getValue: (vehicle: VehicleRecord) => string;
};

type DriverReportColumn = {
  label: string;
  width: number;
  align?: 'left' | 'center' | 'right';
  getValue: (driver: Driver) => string;
};

type VehicleReportImageAttachment = {
  title: string;
  fileName: string;
  mimeType: string;
  body: Buffer;
  uploadedAt?: string;
};

const fleetReportColumns: FleetReportColumn[] = [
  {
    label: 'Numar',
    width: 76,
    getValue: (vehicle) => vehicle.plateNumber,
  },
  {
    label: 'Vehicul',
    width: 126,
    getValue: (vehicle) => `${vehicle.brand} ${vehicle.model}`,
  },
  {
    label: 'Categorie',
    width: 88,
    getValue: (vehicle) => vehicle.category,
  },
  {
    label: 'Status',
    width: 76,
    getValue: (vehicle) => vehicle.status,
  },
  {
    label: 'Sofer',
    width: 120,
    getValue: (vehicle) => vehicle.assignedDriverName ?? 'Nealocat',
  },
  {
    label: 'Locuri',
    width: 45,
    align: 'center',
    getValue: (vehicle) => String(vehicle.seats),
  },
  {
    label: 'Km',
    width: 60,
    align: 'right',
    getValue: (vehicle) => vehicle.kmTotal.toLocaleString('ro-RO'),
  },
  {
    label: 'ITP',
    width: 70,
    getValue: (vehicle) => vehicle.itpExpiry,
  },
  {
    label: 'RCA',
    width: 70,
    getValue: (vehicle) => vehicle.rcaExpiry,
  },
];

const formatReportDate = (value?: string) => {
  if (!value) {
    return '-';
  }

  const parsedDate = new Date(value);

  if (Number.isNaN(parsedDate.getTime())) {
    return value;
  }

  return parsedDate.toLocaleDateString('ro-RO');
};

const driverReportColumns: DriverReportColumn[] = [
  {
    label: 'Sofer',
    width: 156,
    getValue: (driver) => driver.fullName,
  },
  {
    label: 'Status',
    width: 88,
    getValue: (driver) => driver.status,
  },
  {
    label: 'Vehicul',
    width: 90,
    getValue: (driver) => driver.currentVehiclePlate ?? 'Nealocat',
  },
  {
    label: 'Rating',
    width: 52,
    align: 'center',
    getValue: (driver) => driver.ratingAvg.toFixed(1),
  },
  {
    label: 'Curse',
    width: 52,
    align: 'right',
    getValue: (driver) => driver.totalRides.toLocaleString('ro-RO'),
  },
  {
    label: 'Km',
    width: 64,
    align: 'right',
    getValue: (driver) => driver.totalKm.toLocaleString('ro-RO'),
  },
  {
    label: 'Permis exp.',
    width: 88,
    getValue: (driver) => formatReportDate(driver.licenseExpiry),
  },
  {
    label: 'Angajat',
    width: 88,
    getValue: (driver) => formatReportDate(driver.hiredAt),
  },
  {
    label: 'Telefon',
    width: 104,
    getValue: (driver) => driver.phone,
  },
];

const renderFleetTableHeader = (document: PDFKit.PDFDocument, startX: number, startY: number) => {
  let currentX = startX;

  for (const column of fleetReportColumns) {
    document.save();
    document.fillColor('#0f766e').strokeColor('#cbd5e1').lineWidth(0.7).rect(currentX, startY, column.width, 24).fillAndStroke();
    document
      .fillColor('#f8fafc')
      .fontSize(8.5)
      .text(column.label, currentX + 6, startY + 7, {
        width: column.width - 12,
        align: column.align ?? 'left',
      });
    document.restore();
    currentX += column.width;
  }

  return startY + 24;
};

const getFleetTableRowHeight = (document: PDFKit.PDFDocument, vehicle: VehicleRecord) => {
  document.fontSize(8.6);

  const tallestCell = Math.max(
    ...fleetReportColumns.map((column) =>
      document.heightOfString(column.getValue(vehicle), {
        width: column.width - 12,
        align: column.align ?? 'left',
      })
    )
  );

  return Math.max(26, tallestCell + 12);
};

const renderFleetTableRow = (document: PDFKit.PDFDocument, startX: number, startY: number, rowHeight: number, vehicle: VehicleRecord, rowIndex: number) => {
  let currentX = startX;
  const backgroundColor = rowIndex % 2 === 0 ? '#ffffff' : '#f8fafc';

  for (const column of fleetReportColumns) {
    document.save();
    document.fillColor(backgroundColor).strokeColor('#dbe4ee').lineWidth(0.7).rect(currentX, startY, column.width, rowHeight).fillAndStroke();
    document
      .fillColor('#102033')
      .fontSize(8.6)
      .text(column.getValue(vehicle), currentX + 6, startY + 6, {
        width: column.width - 12,
        align: column.align ?? 'left',
      });
    document.restore();
    currentX += column.width;
  }
};

const renderDriverTableHeader = (document: PDFKit.PDFDocument, startX: number, startY: number) => {
  let currentX = startX;

  for (const column of driverReportColumns) {
    document.save();
    document.fillColor('#0f766e').strokeColor('#cbd5e1').lineWidth(0.7).rect(currentX, startY, column.width, 24).fillAndStroke();
    document
      .fillColor('#f8fafc')
      .fontSize(8.5)
      .text(column.label, currentX + 6, startY + 7, {
        width: column.width - 12,
        align: column.align ?? 'left',
      });
    document.restore();
    currentX += column.width;
  }

  return startY + 24;
};

const getDriverTableRowHeight = (document: PDFKit.PDFDocument, driver: Driver) => {
  document.fontSize(8.6);

  const tallestCell = Math.max(
    ...driverReportColumns.map((column) =>
      document.heightOfString(column.getValue(driver), {
        width: column.width - 12,
        align: column.align ?? 'left',
      })
    )
  );

  return Math.max(26, tallestCell + 12);
};

const renderDriverTableRow = (document: PDFKit.PDFDocument, startX: number, startY: number, rowHeight: number, driver: Driver, rowIndex: number) => {
  let currentX = startX;
  const backgroundColor = rowIndex % 2 === 0 ? '#ffffff' : '#f8fafc';

  for (const column of driverReportColumns) {
    document.save();
    document.fillColor(backgroundColor).strokeColor('#dbe4ee').lineWidth(0.7).rect(currentX, startY, column.width, rowHeight).fillAndStroke();
    document
      .fillColor('#102033')
      .fontSize(8.6)
      .text(column.getValue(driver), currentX + 6, startY + 6, {
        width: column.width - 12,
        align: column.align ?? 'left',
      });
    document.restore();
    currentX += column.width;
  }
};

const renderSubsectionTitle = (document: PDFKit.PDFDocument, title: string, x: number, y: number) => {
  document.fontSize(14).fillColor('#102033').text(title, x, y);
  document
    .moveTo(x, y + 18)
    .lineTo(document.page.width - x, y + 18)
    .lineWidth(1)
    .strokeColor('#cbd5e1')
    .stroke();

  return y + 28;
};

const openPdfImage = (document: PDFKit.PDFDocument, body: Buffer) =>
  (document as PDFKit.PDFDocument & { openImage: (src: Buffer) => { width: number; height: number } }).openImage(body);

const formatDriverDocumentLine = (driver: Driver) => {
  if (!driver.documents?.length) {
    return ['Nu exista documente incarcate in recordul soferului.'];
  }

  return driver.documents.map(
    (document, index) =>
      `${index + 1}. ${document.type} • ${document.fileName} • status ${document.status ?? 'nedefinit'} • emis ${formatReportDate(
        document.issuedAt
      )} • expira ${formatReportDate(document.expiresAt)} • incarcat ${formatReportDate(document.uploadedAt)}`
  );
};

const formatDriverCoordinates = (driver: Driver) => {
  if (driver.currentLat === undefined || driver.currentLng === undefined) {
    return 'Nespecificata';
  }

  return `${driver.currentLat.toFixed(6)}, ${driver.currentLng.toFixed(6)}`;
};

export const pdfService = {
  async generateReport(title: string, payload: ReportsOverview) {
    return new Promise<Buffer>((resolve, reject) => {
      const document = new PDFDocument({
        margin: 48,
      });
      const chunks: Buffer[] = [];

      document.on('data', (chunk: Buffer) => {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      });
      document.on('end', () => {
        resolve(Buffer.concat(chunks));
      });
      document.on('error', (error) => {
        reject(error);
      });

      document.fontSize(20).fillColor('#0f172a').text(title);
      document.moveDown(0.25);
      document.fontSize(10).fillColor('#5f7188').text(`Generat la ${new Date().toISOString()}`);

      renderSection(
        document,
        'Venit pe zone',
        payload.revenueByZone.map((entry) => `${entry.name}: ${currencyFormatter.format(entry.value)}`)
      );
      renderSection(
        document,
        'Utilizare flota',
        payload.fleetUtilization.map((entry) => `${entry.name}: ${entry.utilization}% utilizare`)
      );
      renderSection(
        document,
        'Performanta soferi',
        payload.driverPerformance.map((entry) => `${entry.name}: ${currencyFormatter.format(entry.revenue)}`)
      );

      document.end();
    });
  },

  async generateFleetReport(title: string, vehicles: VehicleRecord[]) {
    return new Promise<Buffer>((resolve, reject) => {
      const pageMargin = 30;
      const document = new PDFDocument({
        margin: pageMargin,
        size: 'A4',
        layout: 'landscape',
      });
      const chunks: Buffer[] = [];

      document.on('data', (chunk: Buffer) => {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      });
      document.on('end', () => {
        resolve(Buffer.concat(chunks));
      });
      document.on('error', (error) => {
        reject(error);
      });

      document.fontSize(20).fillColor('#0f172a').text(title);
      document.moveDown(0.25);
      document.fontSize(10).fillColor('#5f7188').text(`Generat la ${new Date().toISOString()}`);
      document.text(`Total vehicule: ${vehicles.length}`);
      let currentY = document.y + 16;
      const pageBottom = () => document.page.height - pageMargin;

      if (vehicles.length === 0) {
        document.fontSize(12).fillColor('#243447').text('Nu exista vehicule disponibile pentru raport.');
        document.end();
        return;
      }

      currentY = renderFleetTableHeader(document, pageMargin, currentY);

      for (const [index, vehicle] of vehicles.entries()) {
        const rowHeight = getFleetTableRowHeight(document, vehicle);

        if (currentY + rowHeight > pageBottom()) {
          document.addPage({
            margin: pageMargin,
            size: 'A4',
            layout: 'landscape',
          });
          document.fontSize(14).fillColor('#0f172a').text(`${title} (continuare)`, pageMargin, pageMargin);
          currentY = document.y + 12;
          currentY = renderFleetTableHeader(document, pageMargin, currentY);
        }

        renderFleetTableRow(document, pageMargin, currentY, rowHeight, vehicle, index);
        currentY += rowHeight;
      }

      document.end();
    });
  },

  async generateDriversReport(title: string, drivers: Driver[]) {
    return new Promise<Buffer>((resolve, reject) => {
      const pageMargin = 30;
      const document = new PDFDocument({
        margin: pageMargin,
        size: 'A4',
        layout: 'landscape',
      });
      const chunks: Buffer[] = [];

      document.on('data', (chunk: Buffer) => {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      });
      document.on('end', () => {
        resolve(Buffer.concat(chunks));
      });
      document.on('error', (error) => {
        reject(error);
      });

      document.fontSize(20).fillColor('#0f172a').text(title);
      document.moveDown(0.25);
      document.fontSize(10).fillColor('#5f7188').text(`Generat la ${new Date().toISOString()}`);
      document.text(`Total soferi: ${drivers.length}`);
      let currentY = document.y + 16;
      const pageBottom = () => document.page.height - pageMargin;

      if (drivers.length === 0) {
        document.fontSize(12).fillColor('#243447').text('Nu exista soferi disponibili pentru raport.');
        document.end();
        return;
      }

      currentY = renderDriverTableHeader(document, pageMargin, currentY);

      for (const [index, driver] of drivers.entries()) {
        const rowHeight = getDriverTableRowHeight(document, driver);

        if (currentY + rowHeight > pageBottom()) {
          document.addPage({
            margin: pageMargin,
            size: 'A4',
            layout: 'landscape',
          });
          document.fontSize(14).fillColor('#0f172a').text(`${title} (continuare)`, pageMargin, pageMargin);
          currentY = document.y + 12;
          currentY = renderDriverTableHeader(document, pageMargin, currentY);
        }

        renderDriverTableRow(document, pageMargin, currentY, rowHeight, driver, index);
        currentY += rowHeight;
      }

      document.end();
    });
  },

  async generateDriverProfileReport(title: string, driver: Driver) {
    return new Promise<Buffer>((resolve, reject) => {
      const document = new PDFDocument({
        margin: 48,
        size: 'A4',
      });
      const chunks: Buffer[] = [];

      document.on('data', (chunk: Buffer) => {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      });
      document.on('end', () => {
        resolve(Buffer.concat(chunks));
      });
      document.on('error', (error) => {
        reject(error);
      });

      document.fontSize(22).fillColor('#0f172a').text(title);
      document.moveDown(0.3);
      document.fontSize(10).fillColor('#5f7188').text(`Generat la ${new Date().toISOString()}`);
      document.moveDown();

      renderSection(document, 'Identificare', [
        `Nume complet: ${driver.fullName}`,
        `Email: ${driver.email ?? 'Nespecificat'}`,
        `Telefon: ${driver.phone || 'Nespecificat'}`,
        `Adresa: ${driver.address || 'Nespecificata'}`,
        `CNP mascat: ${driver.cnp || 'Nespecificat'}`,
      ]);

      renderSection(document, 'Statut operational', [
        `Status sofer: ${driver.status}`,
        `Cont activ: ${driver.isActive ? 'Da' : 'Nu'}`,
        `Vehicul curent: ${driver.currentVehiclePlate ?? 'Nealocat'}`,
        `Onboarding: ${driver.onboardingStatus ?? 'Nespecificat'} (pas ${driver.onboardingStep ?? '-'})`,
        `Data angajare: ${formatReportDate(driver.hiredAt)}`,
        `Ultima sincronizare GPS: ${formatReportDate(driver.lastSeenAt)}`,
        `Coordonate curente: ${formatDriverCoordinates(driver)}`,
      ]);

      renderSection(document, 'Permis si performanta', [
        `Permis: ${driver.licenseNumber} • categoria ${driver.licenseCategory || '-'}`,
        `Expirare permis: ${formatReportDate(driver.licenseExpiry)}`,
        `Rating mediu: ${driver.ratingAvg.toFixed(2)}`,
        `Curse totale: ${driver.totalRides.toLocaleString('ro-RO')}`,
        `Kilometri parcursi: ${driver.totalKm.toLocaleString('ro-RO')} km`,
        `Venit astazi: ${currencyFormatter.format(driver.revenueToday ?? 0)}`,
      ]);

      renderSection(document, 'Avatar si documente', [
        `Avatar: ${driver.avatar?.fileName ?? 'Neincarcat'}`,
        `Avatar incarcat la: ${formatReportDate(driver.avatar?.uploadedAt)}`,
        `Numar documente: ${driver.documents?.length ?? 0}`,
      ]);

      renderSection(document, 'Lista documente', formatDriverDocumentLine(driver));

      document.end();
    });
  },

  async generateVehicleReport(
    title: string,
    vehicle: VehicleRecord,
    imageAttachments: VehicleReportImageAttachment[],
    attachmentNotes: string[]
  ) {
    return new Promise<Buffer>((resolve, reject) => {
      const pageMargin = 30;
      const document = new PDFDocument({
        margin: pageMargin,
        size: 'A4',
        layout: 'landscape',
      });
      const chunks: Buffer[] = [];

      document.on('data', (chunk: Buffer) => {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      });
      document.on('end', () => {
        resolve(Buffer.concat(chunks));
      });
      document.on('error', (error) => {
        reject(error);
      });

      const pageBottom = () => document.page.height - pageMargin;
      const startNewPage = (heading: string) => {
        document.addPage({
          margin: pageMargin,
          size: 'A4',
          layout: 'landscape',
        });
        document.fontSize(14).fillColor('#0f172a').text(heading, pageMargin, pageMargin);
        return document.y + 12;
      };

      document.fontSize(20).fillColor('#0f172a').text(title);
      document.moveDown(0.25);
      document.fontSize(10).fillColor('#5f7188').text(`Generat la ${new Date().toISOString()}`);
      document.text(`Vehicul: ${vehicle.plateNumber} • ${vehicle.brand} ${vehicle.model}`);
      document.text(`Documente in record: ${vehicle.documents?.length ?? 0} | Imagini randate: ${imageAttachments.length}`);

      let currentY = document.y + 16;
      currentY = renderFleetTableHeader(document, pageMargin, currentY);
      const rowHeight = getFleetTableRowHeight(document, vehicle);
      renderFleetTableRow(document, pageMargin, currentY, rowHeight, vehicle, 0);
      currentY += rowHeight + 22;

      currentY = renderSubsectionTitle(document, 'Imagini documente atasate', pageMargin, currentY);

      if (imageAttachments.length === 0) {
        document.fontSize(11).fillColor('#475569').text(
          'Nu exista imagini de document atasate care pot fi randate direct in raportul PDF.',
          pageMargin,
          currentY
        );
        currentY = document.y + 18;
      } else {
        for (const attachment of imageAttachments) {
          const image = openPdfImage(document, attachment.body);
          const maxWidth = document.page.width - pageMargin * 2;
          const maxHeight = 220;
          const scale = Math.min(maxWidth / image.width, maxHeight / image.height, 1);
          const renderedWidth = image.width * scale;
          const renderedHeight = image.height * scale;
          const blockHeight = 26 + renderedHeight + 20;

          if (currentY + blockHeight > pageBottom()) {
            currentY = startNewPage('Imagini documente atasate (continuare)');
            currentY = renderSubsectionTitle(document, 'Imagini documente atasate', pageMargin, currentY);
          }

          document
            .fontSize(11)
            .fillColor('#102033')
            .text(`${attachment.title} • ${attachment.fileName}`, pageMargin, currentY);
          if (attachment.uploadedAt) {
            document
              .fontSize(9)
              .fillColor('#5f7188')
              .text(`Incarcat la ${attachment.uploadedAt}`, pageMargin, currentY + 14);
          }

          const imageX = pageMargin + (maxWidth - renderedWidth) / 2;
          const imageY = currentY + 30;
          document
            .rect(pageMargin, imageY - 6, maxWidth, renderedHeight + 12)
            .lineWidth(0.8)
            .strokeColor('#dbe4ee')
            .stroke();
          document.image(attachment.body, imageX, imageY, {
            fit: [maxWidth, maxHeight],
          });
          currentY = imageY + renderedHeight + 20;
        }
      }

      if (attachmentNotes.length > 0) {
        if (currentY + 120 > pageBottom()) {
          currentY = startNewPage('Documente atasate (continuare)');
        }

        currentY = renderSubsectionTitle(document, 'Documente fara preview direct in PDF', pageMargin, currentY);
        document.fontSize(10).fillColor('#243447');

        for (const note of attachmentNotes) {
          if (currentY + 26 > pageBottom()) {
            currentY = startNewPage('Documente atasate (continuare)');
            currentY = renderSubsectionTitle(document, 'Documente fara preview direct in PDF', pageMargin, currentY);
            document.fontSize(10).fillColor('#243447');
          }

          document.text(`- ${note}`, pageMargin, currentY, {
            width: document.page.width - pageMargin * 2,
          });
          currentY = document.y + 6;
        }
      }

      document.end();
    });
  },
};
