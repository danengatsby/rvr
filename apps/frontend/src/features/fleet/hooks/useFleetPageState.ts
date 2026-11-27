import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSessionAccess } from '@/hooks/useSessionAccess';
import type { VehicleSchema } from '@/utils/validators';
import { apiService } from '@/services/api';
import { queryKeys } from '@/shared/queryKeys';
import type { VehicleDocumentType } from '@/types/vehicle.types';
import { getPremiumFeatureLockedMessage } from '@/utils/accessCopy';
import { getErrorMessage } from '@/utils/errors';
import { syncVehicleInListCache } from '../vehicleQueryUtils';

const renderPopupHtml = (popup: Window, title: string, message: string) => {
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

export const useFleetPageState = () => {
  const { hasPremiumReportsAccess } = useSessionAccess();
  const queryClient = useQueryClient();
  const fleetReportPopupRef = useRef<Window | null>(null);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);
  const [selectedDocumentType, setSelectedDocumentType] = useState<VehicleDocumentType>('CARTE');
  const [fleetReportUrl, setFleetReportUrl] = useState<string | null>(null);
  const [fleetReportFileName, setFleetReportFileName] = useState<string | null>(null);
  const [fleetReportMessage, setFleetReportMessage] = useState<string | null>(null);

  const vehiclesQuery = useQuery({
    queryKey: queryKeys.vehicles.list(),
    queryFn: () => apiService.getVehicles(),
  });

  const fleetReportMutation = useMutation({
    mutationFn: () => apiService.generateFleetReportPdf(),
    onSuccess: (pdfBlob) => {
      const nextFileName = `raport-flota-${new Date().toISOString().slice(0, 19).replaceAll(':', '-')}.pdf`;
      const nextUrl = URL.createObjectURL(pdfBlob);
      setFleetReportUrl((currentUrl) => {
        if (currentUrl) {
          URL.revokeObjectURL(currentUrl);
        }

        return nextUrl;
      });
      setFleetReportFileName(nextFileName);
      setFleetReportMessage('Raportul PDF al flotei a fost generat și deschis în popup. Apasă Salvează.');

      if (fleetReportPopupRef.current && !fleetReportPopupRef.current.closed) {
        fleetReportPopupRef.current.location.replace(nextUrl);
        fleetReportPopupRef.current.focus();
      }
    },
    onError: () => {
      const popup = fleetReportPopupRef.current;

      if (!popup || popup.closed) {
        return;
      }

      renderPopupHtml(popup, 'Raport flotă auto', 'Raportul PDF nu a putut fi generat.');
    },
  });

  const saveVehicleMutation = useMutation({
    mutationFn: ({ vehicleId, payload }: { vehicleId?: string; payload: VehicleSchema }) =>
      vehicleId ? apiService.updateVehicle(vehicleId, payload) : apiService.createVehicle(payload),
    onSuccess: (savedVehicle) => {
      syncVehicleInListCache(queryClient, savedVehicle);
      setSelectedVehicleId(savedVehicle.id);
      setSelectedDocumentType('CARTE');
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.vehicles.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.summary() }),
      ]);
    },
  });

  const selectedVehicle =
    selectedVehicleId && vehiclesQuery.data ? vehiclesQuery.data.find((vehicle) => vehicle.id === selectedVehicleId) ?? null : null;
  const activeVehicle = selectedVehicle ?? vehiclesQuery.data?.[0] ?? null;

  useEffect(
    () => () => {
      if (fleetReportUrl) {
        URL.revokeObjectURL(fleetReportUrl);
      }
    },
    [fleetReportUrl]
  );

  const handleVehicleSelect = (vehicleId: string | null) => {
    setSelectedVehicleId(vehicleId);
    setSelectedDocumentType('CARTE');
  };

  const handleVehicleSubmit = async (payload: VehicleSchema) => {
    const savedVehicle = await saveVehicleMutation.mutateAsync({
      vehicleId: selectedVehicle?.id ?? undefined,
      payload,
    });

    return selectedVehicle
      ? `Vehiculul ${savedVehicle.plateNumber} a fost actualizat.`
      : `Vehiculul ${savedVehicle.plateNumber} a fost adăugat în flotă.`;
  };

  const handleDocumentUploaded = (vehicleId: string, documentType: VehicleDocumentType) => {
    setSelectedVehicleId(vehicleId);
    setSelectedDocumentType(documentType);
  };

  const handleGenerateFleetReport = () => {
    if (!hasPremiumReportsAccess) {
      setFleetReportMessage(getPremiumFeatureLockedMessage('fleetPdfExport'));
      return;
    }

    const vehicles = vehiclesQuery.data ?? [];

    if (!vehicles.length) {
      setFleetReportMessage('Nu există vehicule în listă pentru raport.');
      return;
    }

    fleetReportPopupRef.current = window.open('', 'fleet-report-preview', 'popup=yes,width=1080,height=820');

    if (!fleetReportPopupRef.current) {
      setFleetReportMessage('Browserul a blocat popup-ul raportului. Permite popup-uri și încearcă din nou.');
      return;
    }

    renderPopupHtml(fleetReportPopupRef.current, 'Raport flotă auto', 'Se generează raportul PDF al flotei...');
    fleetReportMutation.mutate();
  };

  const handleSaveFleetReport = () => {
    if (!fleetReportUrl || !fleetReportFileName) {
      return;
    }

    const link = document.createElement('a');
    link.href = fleetReportUrl;
    link.download = fleetReportFileName;
    link.click();
    setFleetReportMessage(`Raportul PDF ${fleetReportFileName} a fost salvat local.`);
  };

  return {
    activeVehicle,
    fleetReportErrorMessage: fleetReportMutation.isError
      ? getErrorMessage(fleetReportMutation.error, 'Nu am putut genera raportul PDF al flotei.')
      : null,
    fleetReportFileName,
    fleetReportMessage,
    fleetReportMutation,
    fleetReportUrl,
    handleDocumentUploaded,
    handleGenerateFleetReport,
    handleSaveFleetReport,
    handleVehicleSelect,
    handleVehicleSubmit,
    selectedDocumentType,
    selectedVehicle,
    setSelectedDocumentType,
    vehiclesQuery,
  };
};
