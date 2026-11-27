import { useEffect, useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useSessionAccess } from '@/hooks/useSessionAccess';
import { apiService } from '@/services/api';
import type { Driver } from '@/types/driver.types';
import { getPremiumFeatureLockedMessage } from '@/utils/accessCopy';
import { getErrorMessage } from '@/utils/errors';

type UseDriverReportsOptions = {
  drivers?: Driver[];
  activeDriver?: Driver | null;
};

const DRIVER_REPORT_POPUP_NAME = 'driver-profile-report-preview';

const renderReportPopupStatus = (popup: Window | null, title: string, message: string) => {
  if (!popup || popup.closed) {
    return;
  }

  popup.document.open();
  popup.document.write(`
    <!doctype html>
    <html lang="ro">
      <head>
        <meta charset="utf-8" />
        <title>${title}</title>
        <style>
          body {
            margin: 0;
            min-height: 100vh;
            display: grid;
            place-items: center;
            background: #e2e8f0;
            color: #0f172a;
            font-family: Georgia, "Times New Roman", serif;
          }
          .sheet {
            width: min(560px, calc(100% - 48px));
            padding: 32px;
            border-radius: 24px;
            background: #fffdf2;
            box-shadow: 0 24px 80px rgba(15, 23, 42, 0.18);
            border: 2px solid #d4af37;
          }
          h1 {
            margin: 0 0 12px;
            font-size: 1.5rem;
          }
          p {
            margin: 0;
            color: #475569;
            line-height: 1.6;
          }
        </style>
      </head>
      <body>
        <div class="sheet">
          <h1>${title}</h1>
          <p>${message}</p>
        </div>
      </body>
    </html>
  `);
  popup.document.close();
};

const getDriverReportFileName = (driver?: Driver | null) => {
  const driverLabel = driver?.fullName?.trim().replaceAll(/\s+/g, '-').toLowerCase() ?? 'sofer';
  return `fisa-sofer-${driverLabel}-${new Date().toISOString().slice(0, 19).replaceAll(':', '-')}.pdf`;
};

const getDriversReportFileName = () => `lista-soferi-${new Date().toISOString().slice(0, 19).replaceAll(':', '-')}.pdf`;

export const useDriverReports = ({ drivers, activeDriver }: UseDriverReportsOptions) => {
  const { hasPremiumReportsAccess } = useSessionAccess();
  const popupRef = useRef<Window | null>(null);
  const [reportUrl, setReportUrl] = useState<string | null>(null);
  const [reportFileName, setReportFileName] = useState<string | null>(null);
  const [reportMessage, setReportMessage] = useState<string | null>(null);

  const updateReportBlob = (pdfBlob: Blob, nextFileName: string, successMessage: string) => {
    const nextUrl = URL.createObjectURL(pdfBlob);

    setReportUrl((currentUrl) => {
      if (currentUrl) {
        URL.revokeObjectURL(currentUrl);
      }

      return nextUrl;
    });
    setReportFileName(nextFileName);
    setReportMessage(successMessage);

    if (popupRef.current && !popupRef.current.closed) {
      popupRef.current.location.replace(nextUrl);
      popupRef.current.focus();
    }
  };

  const driversReportMutation = useMutation({
    mutationFn: () => apiService.generateDriversReportPdf(),
    onSuccess: (pdfBlob) => {
      updateReportBlob(
        pdfBlob,
        getDriversReportFileName(),
        'Lista PDF cu toți șoferii a fost generată și deschisă în popup. Apasă Salvează.'
      );
    },
    onError: () => {
      renderReportPopupStatus(popupRef.current, 'Lista șoferi', 'Lista PDF cu șoferii nu a putut fi generată.');
    },
  });

  const singleDriverReportMutation = useMutation({
    mutationFn: (driverId: string) => apiService.generateDriverReportPdf(driverId),
    onSuccess: (pdfBlob, driverId) => {
      const reportDriver = drivers?.find((driver) => driver.id === driverId) ?? activeDriver;

      updateReportBlob(
        pdfBlob,
        getDriverReportFileName(reportDriver),
        'Fișa PDF a șoferului selectat a fost generată și deschisă în popup. Apasă Salvează.'
      );
    },
    onError: () => {
      renderReportPopupStatus(popupRef.current, 'Fișă șofer', 'Fișa PDF a șoferului nu a putut fi generată.');
    },
  });

  useEffect(
    () => () => {
      if (reportUrl) {
        URL.revokeObjectURL(reportUrl);
      }
    },
    [reportUrl]
  );

  const openPopup = () => {
    popupRef.current = window.open('', DRIVER_REPORT_POPUP_NAME, 'popup=yes,width=1080,height=820');
    return popupRef.current;
  };

  const generateDriversReport = () => {
    if (!hasPremiumReportsAccess) {
      setReportMessage(getPremiumFeatureLockedMessage('driversPdfExport'));
      return;
    }

    const popup = openPopup();

    if (!popup) {
      setReportMessage('Browserul a blocat popup-ul fișei. Permite popup-uri și încearcă din nou.');
      return;
    }

    renderReportPopupStatus(popup, 'Lista șoferi', 'Se generează lista PDF cu toți șoferii...');
    driversReportMutation.mutate();
  };

  const generateDriverReport = (driverId?: string) => {
    if (!hasPremiumReportsAccess) {
      setReportMessage(getPremiumFeatureLockedMessage('driverPdfReport'));
      return;
    }

    const reportDriver = activeDriver;

    if (!driverId || !reportDriver) {
      setReportMessage('Selectează un șofer înainte să generezi fișa PDF.');
      return;
    }

    const popup = openPopup();

    if (!popup) {
      setReportMessage('Browserul a blocat popup-ul fișei. Permite popup-uri și încearcă din nou.');
      return;
    }

    renderReportPopupStatus(popup, 'Fișă șofer', `Se generează fișa PDF pentru ${reportDriver.fullName}...`);
    singleDriverReportMutation.mutate(driverId);
  };

  const saveReport = () => {
    if (!reportUrl || !reportFileName) {
      return;
    }

    const link = document.createElement('a');
    link.href = reportUrl;
    link.download = reportFileName;
    link.click();
    setReportMessage(`Raportul PDF ${reportFileName} a fost salvat local.`);
  };

  return {
    generateDriversReport,
    generateDriverReport,
    saveReport,
    reportUrl,
    reportFileName,
    reportMessage,
    reportErrorMessage: driversReportMutation.isError
      ? getErrorMessage(driversReportMutation.error, 'Nu am putut genera raportul PDF al șoferilor.')
      : singleDriverReportMutation.isError
        ? getErrorMessage(singleDriverReportMutation.error, 'Nu am putut genera fișa PDF a șoferului.')
        : null,
    isGeneratingDriversReport: driversReportMutation.isPending,
    isGeneratingDriverReport: singleDriverReportMutation.isPending,
  };
};
