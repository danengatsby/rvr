import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AuditLogEntry, Shift, ShiftStatus } from '@taxi/shared';
import { AppPageShell } from '@/app/layout/AppPageShell';
import { getAppPageSections } from '@/app/router/routeMeta';
import { AccessNotice } from '@/components/shared/FeatureAccess';
import { SectionDataState } from '@/components/shared/SectionDataState';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { useSessionAccess } from '@/hooks/useSessionAccess';
import { apiService } from '@/services/api';
import { getRoleFeatureLockedMessage } from '@/utils/accessCopy';
import { getErrorMessage } from '@/utils/errors';

type OperationsTab = 'shifts' | 'audit';

type ShiftFormState = {
  id: string | null;
  driverId: string;
  vehicleId: string;
  templateId: string;
  startTime: string;
  endTime: string;
  notes: string;
};

type TemplateFormState = {
  name: string;
  startHour: string;
  endHour: string;
  daysOfWeek: number[];
  minDrivers: string;
};

const weekdayOptions = [
  { value: 1, label: 'Lun' },
  { value: 2, label: 'Mar' },
  { value: 3, label: 'Mie' },
  { value: 4, label: 'Joi' },
  { value: 5, label: 'Vin' },
  { value: 6, label: 'Sâm' },
  { value: 0, label: 'Dum' },
] as const;

const shiftStatusLabels: Record<ShiftStatus, string> = {
  SCHEDULED: 'Programată',
  ACTIVE: 'Activă',
  COMPLETED: 'Finalizată',
  CANCELLED: 'Anulată',
  NO_SHOW: 'No show',
};

const emptyShiftForm = (): ShiftFormState => ({
  id: null,
  driverId: '',
  vehicleId: '',
  templateId: '',
  startTime: '',
  endTime: '',
  notes: '',
});

const emptyTemplateForm = (): TemplateFormState => ({
  name: '',
  startHour: '8',
  endHour: '18',
  daysOfWeek: [1, 2, 3, 4, 5],
  minDrivers: '1',
});

const toDateTimeInputValue = (value?: string) => {
  if (!value) {
    return '';
  }

  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
};

const toDisplayDateTime = (value?: string) =>
  value
    ? new Intl.DateTimeFormat('ro-RO', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
    : '—';

const summarizeAuditEntry = (entry: AuditLogEntry) => {
  const oldKeys = entry.oldData ? Object.keys(entry.oldData) : [];
  const newKeys = entry.newData ? Object.keys(entry.newData) : [];

  if (!oldKeys.length && !newKeys.length) {
    return 'Fără payload salvat.';
  }

  if (!oldKeys.length) {
    return `Date noi: ${newKeys.slice(0, 4).join(', ')}${newKeys.length > 4 ? '…' : ''}`;
  }

  if (!newKeys.length) {
    return `Ștergere cu snapshot anterior (${oldKeys.length} câmpuri).`;
  }

  return `${Math.max(oldKeys.length, newKeys.length)} câmpuri capturate în audit.`;
};

const operationsSections = getAppPageSections('operations');

export const OperationsPage = () => {
  const queryClient = useQueryClient();
  const {
    canManageOperationsShifts: canManageShifts,
    canViewOperationsAudit: canViewAudit,
  } = useSessionAccess();
  const [activeTab, setActiveTab] = useState<OperationsTab>('shifts');
  const [shiftForm, setShiftForm] = useState<ShiftFormState>(emptyShiftForm);
  const [templateForm, setTemplateForm] = useState<TemplateFormState>(emptyTemplateForm);
  const [shiftFilters, setShiftFilters] = useState(() => {
    const now = new Date();
    const inSevenDays = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

    return {
      startDate: toDateTimeInputValue(now.toISOString()),
      endDate: toDateTimeInputValue(inSevenDays.toISOString()),
    };
  });
  const [auditFilters, setAuditFilters] = useState({
    action: '',
    entityType: '',
    search: '',
    page: 1,
  });

  const driversQuery = useQuery({
    queryKey: ['drivers', 'operations'],
    queryFn: () => apiService.getDrivers({ page: 1, pageSize: 100 }),
    enabled: canManageShifts,
  });

  const vehiclesQuery = useQuery({
    queryKey: ['vehicles', 'operations'],
    queryFn: () => apiService.getVehicles({ page: 1, pageSize: 100 }),
    enabled: canManageShifts,
  });

  const shiftTemplatesQuery = useQuery({
    queryKey: ['shift-templates'],
    queryFn: () => apiService.getShiftTemplates(),
  });

  const shiftsQuery = useQuery({
    queryKey: ['shifts', shiftFilters],
    queryFn: () =>
      apiService.getShifts({
        startDate: shiftFilters.startDate ? new Date(shiftFilters.startDate).toISOString() : undefined,
        endDate: shiftFilters.endDate ? new Date(shiftFilters.endDate).toISOString() : undefined,
      }),
  });

  const auditQuery = useQuery({
    queryKey: ['audit-logs', auditFilters],
    queryFn: () =>
      apiService.getAuditLogs({
        action: auditFilters.action || undefined,
        entityType: auditFilters.entityType || undefined,
        search: auditFilters.search || undefined,
        page: auditFilters.page,
        pageSize: 25,
      }),
    enabled: canViewAudit && activeTab === 'audit',
  });

  const refreshOperationsData = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['shift-templates'] }),
      queryClient.invalidateQueries({ queryKey: ['shifts'] }),
      queryClient.invalidateQueries({ queryKey: ['audit-logs'] }),
    ]);

  const createTemplateMutation = useMutation({
    mutationFn: () =>
      apiService.createShiftTemplate({
        name: templateForm.name,
        startHour: Number(templateForm.startHour),
        endHour: Number(templateForm.endHour),
        daysOfWeek: templateForm.daysOfWeek,
        minDrivers: Number(templateForm.minDrivers),
      }),
    onSuccess: async () => {
      setTemplateForm(emptyTemplateForm());
      await refreshOperationsData();
    },
  });

  const saveShiftMutation = useMutation({
    mutationFn: () => {
      const payload = {
        driverId: shiftForm.driverId,
        vehicleId: shiftForm.vehicleId || null,
        templateId: shiftForm.templateId || null,
        startTime: new Date(shiftForm.startTime).toISOString(),
        endTime: new Date(shiftForm.endTime).toISOString(),
        notes: shiftForm.notes.trim() || undefined,
      };

      return shiftForm.id ? apiService.updateShift(shiftForm.id, payload) : apiService.createShift(payload);
    },
    onSuccess: async () => {
      setShiftForm(emptyShiftForm());
      await refreshOperationsData();
    },
  });

  const deleteShiftMutation = useMutation({
    mutationFn: (shiftId: string) => apiService.deleteShift(shiftId),
    onSuccess: refreshOperationsData,
  });

  const checkInShiftMutation = useMutation({
    mutationFn: (shiftId: string) => apiService.checkInShift(shiftId),
    onSuccess: refreshOperationsData,
  });

  const checkOutShiftMutation = useMutation({
    mutationFn: (shiftId: string) => apiService.checkOutShift(shiftId),
    onSuccess: refreshOperationsData,
  });

  const operationsError =
    createTemplateMutation.isError
      ? getErrorMessage(createTemplateMutation.error, 'Template-ul de tură nu a putut fi salvat.')
      : saveShiftMutation.isError
        ? getErrorMessage(saveShiftMutation.error, 'Tura nu a putut fi salvată.')
        : deleteShiftMutation.isError
          ? getErrorMessage(deleteShiftMutation.error, 'Tura nu a putut fi ștearsă.')
          : checkInShiftMutation.isError
            ? getErrorMessage(checkInShiftMutation.error, 'Tura nu a putut fi pornită.')
            : checkOutShiftMutation.isError
              ? getErrorMessage(checkOutShiftMutation.error, 'Tura nu a putut fi închisă.')
              : null;

  const auditError = auditQuery.isError
    ? getErrorMessage(auditQuery.error, 'Jurnalul de audit nu a putut fi încărcat.')
    : null;

  const startEditingShift = (shift: Shift) => {
    setShiftForm({
      id: shift.id,
      driverId: shift.driverId,
      vehicleId: shift.vehicleId ?? '',
      templateId: shift.templateId ?? '',
      startTime: toDateTimeInputValue(shift.startTime),
      endTime: toDateTimeInputValue(shift.endTime),
      notes: shift.notes ?? '',
    });
    setActiveTab('shifts');
  };

  const handleShiftDelete = (shiftId: string) => {
    if (!window.confirm('Ștergi tura selectată?')) {
      return;
    }

    deleteShiftMutation.mutate(shiftId);
  };

  return (
    <AppPageShell
      actions={
        <>
          <div className="segmented-control" role="tablist" aria-label="Taburi operațiuni">
            <button
              type="button"
              className={`segmented-control-button ${activeTab === 'shifts' ? 'segmented-control-button-active' : ''}`.trim()}
              onClick={() => setActiveTab('shifts')}
            >
              Ture
            </button>
            {canViewAudit ? (
              <button
                type="button"
                className={`segmented-control-button ${activeTab === 'audit' ? 'segmented-control-button-active' : ''}`.trim()}
                onClick={() => setActiveTab('audit')}
              >
                Audit
              </button>
            ) : null}
          </div>
          <Button variant="secondary" onClick={() => void refreshOperationsData()}>
            Reîmprospătează
          </Button>
        </>
      }
    >
      {activeTab === 'shifts' ? (
        <div className="operations-grid">
          <div className="stack">
            {canManageShifts ? (
              <Card
                title={operationsSections.shiftTemplate.title}
                description={operationsSections.shiftTemplate.description}
              >
              <form
                className="form-grid"
                onSubmit={(event) => {
                  event.preventDefault();
                  createTemplateMutation.mutate();
                }}
              >
                <div className="field">
                  <label htmlFor="shift-template-name">Nume</label>
                  <input
                    id="shift-template-name"
                    value={templateForm.name}
                    onChange={(event) => setTemplateForm((current) => ({ ...current, name: event.target.value }))}
                    placeholder="Tura de zi"
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="shift-template-min-drivers">Șoferi minimi</label>
                  <input
                    id="shift-template-min-drivers"
                    type="number"
                    min={1}
                    max={100}
                    value={templateForm.minDrivers}
                    onChange={(event) => setTemplateForm((current) => ({ ...current, minDrivers: event.target.value }))}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="shift-template-start-hour">Start</label>
                  <input
                    id="shift-template-start-hour"
                    type="number"
                    min={0}
                    max={23}
                    value={templateForm.startHour}
                    onChange={(event) => setTemplateForm((current) => ({ ...current, startHour: event.target.value }))}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="shift-template-end-hour">Final</label>
                  <input
                    id="shift-template-end-hour"
                    type="number"
                    min={0}
                    max={23}
                    value={templateForm.endHour}
                    onChange={(event) => setTemplateForm((current) => ({ ...current, endHour: event.target.value }))}
                    required
                  />
                </div>
                <div className="field form-grid-full">
                  <label>Zile active</label>
                  <div className="checkbox-grid">
                    {weekdayOptions.map((day) => (
                      <label key={day.value} className="checkbox-chip">
                        <input
                          type="checkbox"
                          checked={templateForm.daysOfWeek.includes(day.value)}
                          onChange={(event) =>
                            setTemplateForm((current) => ({
                              ...current,
                              daysOfWeek: event.target.checked
                                ? [...current.daysOfWeek, day.value].sort((left, right) => left - right)
                                : current.daysOfWeek.filter((entry) => entry !== day.value),
                            }))
                          }
                        />
                        <span>{day.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
                <div className="form-grid-full operations-form-actions">
                  <Button type="submit" disabled={createTemplateMutation.isPending}>
                    {createTemplateMutation.isPending ? 'Se salvează...' : 'Salvează template'}
                  </Button>
                </div>
              </form>
              </Card>
            ) : null}

            <Card
              title={shiftForm.id ? operationsSections.shiftEditorEdit.title : operationsSections.shiftEditorCreate.title}
              description={
                shiftForm.id
                  ? operationsSections.shiftEditorEdit.description
                  : operationsSections.shiftEditorCreate.description
              }
              actions={
                canManageShifts && shiftForm.id ? (
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setShiftForm(emptyShiftForm());
                    }}
                  >
                    Renunță la editare
                  </Button>
                ) : null
              }
            >
              {canManageShifts ? (
                <form
                  className="form-grid"
                  onSubmit={(event) => {
                    event.preventDefault();
                    saveShiftMutation.mutate();
                  }}
                >
                  <div className="field">
                    <label htmlFor="shift-driver">Șofer</label>
                    <select
                      id="shift-driver"
                      value={shiftForm.driverId}
                      onChange={(event) => setShiftForm((current) => ({ ...current, driverId: event.target.value }))}
                      required
                    >
                      <option value="">Selectează șoferul</option>
                      {(driversQuery.data ?? []).map((driver) => (
                        <option key={driver.id} value={driver.id}>
                          {driver.fullName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="shift-vehicle">Vehicul</label>
                    <select
                      id="shift-vehicle"
                      value={shiftForm.vehicleId}
                      onChange={(event) => setShiftForm((current) => ({ ...current, vehicleId: event.target.value }))}
                    >
                      <option value="">Vehiculul curent al șoferului</option>
                      {(vehiclesQuery.data ?? []).map((vehicle) => (
                        <option key={vehicle.id} value={vehicle.id}>
                          {vehicle.plateNumber} · {vehicle.brand} {vehicle.model}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="shift-template">Template</label>
                    <select
                      id="shift-template"
                      value={shiftForm.templateId}
                      onChange={(event) => setShiftForm((current) => ({ ...current, templateId: event.target.value }))}
                    >
                      <option value="">Fără template</option>
                      {(shiftTemplatesQuery.data ?? []).map((template) => (
                        <option key={template.id} value={template.id}>
                          {template.name} · {template.startHour}:00-{template.endHour}:00
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="shift-start-time">Start tură</label>
                    <input
                      id="shift-start-time"
                      type="datetime-local"
                      value={shiftForm.startTime}
                      onChange={(event) => setShiftForm((current) => ({ ...current, startTime: event.target.value }))}
                      required
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="shift-end-time">Final tură</label>
                    <input
                      id="shift-end-time"
                      type="datetime-local"
                      value={shiftForm.endTime}
                      onChange={(event) => setShiftForm((current) => ({ ...current, endTime: event.target.value }))}
                      required
                    />
                  </div>
                  <div className="field form-grid-full">
                    <label htmlFor="shift-notes">Notițe</label>
                    <textarea
                      id="shift-notes"
                      value={shiftForm.notes}
                      onChange={(event) => setShiftForm((current) => ({ ...current, notes: event.target.value }))}
                      placeholder="Context operațional, observații, instrucțiuni..."
                      rows={3}
                    />
                  </div>
                  <div className="form-grid-full operations-form-actions">
                    <Button type="submit" disabled={saveShiftMutation.isPending}>
                      {saveShiftMutation.isPending
                        ? 'Se salvează...'
                        : shiftForm.id
                          ? 'Actualizează tura'
                          : 'Programează tura'}
                    </Button>
                  </div>
                </form>
              ) : (
                <AccessNotice tone="empty" message={getRoleFeatureLockedMessage('shiftEditing')} />
              )}
            </Card>
          </div>

          <div className="stack">
            <Card
              title={operationsSections.activeTemplates.title}
              description={operationsSections.activeTemplates.description}
            >
              <SectionDataState
                isPending={shiftTemplatesQuery.isPending}
                loadingMessage="Se încarcă template-urile de ture..."
              >
                {shiftTemplatesQuery.data?.length ? (
                  <div className="table-card operations-scroll">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Nume</th>
                          <th>Program</th>
                          <th>Zile</th>
                          <th>Minim</th>
                        </tr>
                      </thead>
                      <tbody>
                        {shiftTemplatesQuery.data.map((template) => (
                          <tr key={template.id}>
                            <td>{template.name}</td>
                            <td>
                              {template.startHour}:00 - {template.endHour}:00
                            </td>
                            <td>{template.daysOfWeek.map((day) => weekdayOptions.find((entry) => entry.value === day)?.label ?? day).join(', ')}</td>
                            <td>{template.minDrivers}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="empty-state">Nu există încă template-uri salvate.</div>
                )}
              </SectionDataState>
            </Card>

            <Card
              title={operationsSections.scheduledShifts.title}
              description={operationsSections.scheduledShifts.description}
              actions={
                <div className="operations-filter-row">
                  <input
                    type="datetime-local"
                    value={shiftFilters.startDate}
                    onChange={(event) => setShiftFilters((current) => ({ ...current, startDate: event.target.value }))}
                  />
                  <input
                    type="datetime-local"
                    value={shiftFilters.endDate}
                    onChange={(event) => setShiftFilters((current) => ({ ...current, endDate: event.target.value }))}
                  />
                </div>
              }
            >
              <SectionDataState
                isPending={shiftsQuery.isPending}
                isError={shiftsQuery.isError}
                error={shiftsQuery.error}
                loadingMessage="Se încarcă turele planificate..."
                errorFallbackMessage="Nu am putut încărca turele."
              >
                {shiftsQuery.data?.length ? (
                  <div className="table-card operations-scroll">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Șofer</th>
                          <th>Program</th>
                          <th>Status</th>
                          <th>Vehicul</th>
                          <th>Acțiuni</th>
                        </tr>
                      </thead>
                      <tbody>
                        {shiftsQuery.data.map((shift) => (
                          <tr key={shift.id}>
                            <td>
                              <strong>{shift.driverName}</strong>
                              <div className="muted">{shift.templateName ?? 'Tură manuală'}</div>
                            </td>
                            <td>
                              <div>{toDisplayDateTime(shift.startTime)}</div>
                              <div className="muted">{toDisplayDateTime(shift.endTime)}</div>
                            </td>
                            <td>
                              <span className={`status-chip status-chip-${shift.status.toLowerCase()}`.trim()}>
                                {shiftStatusLabels[shift.status]}
                              </span>
                            </td>
                            <td>{shift.vehiclePlate ?? 'Vehicul curent șofer'}</td>
                            <td>
                              <div className="action-buttons">
                                {canManageShifts ? <Button variant="ghost" onClick={() => startEditingShift(shift)}>Editează</Button> : null}
                                {canManageShifts && shift.status === 'SCHEDULED' ? (
                                  <Button
                                    variant="secondary"
                                    onClick={() => checkInShiftMutation.mutate(shift.id)}
                                    disabled={checkInShiftMutation.isPending}
                                  >
                                    Check-in
                                  </Button>
                                ) : null}
                                {canManageShifts && shift.status === 'ACTIVE' ? (
                                  <Button
                                    variant="secondary"
                                    onClick={() => checkOutShiftMutation.mutate(shift.id)}
                                    disabled={checkOutShiftMutation.isPending}
                                  >
                                    Check-out
                                  </Button>
                                ) : null}
                                {canManageShifts ? <Button variant="ghost" onClick={() => handleShiftDelete(shift.id)}>Șterge</Button> : null}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="empty-state">Nu există ture în intervalul selectat.</div>
                )}
              </SectionDataState>
            </Card>
          </div>

          {operationsError ? <div className="field-error">{operationsError}</div> : null}
        </div>
      ) : canViewAudit ? (
        <Card
          title={operationsSections.auditLog.title}
          description={operationsSections.auditLog.description}
        >
          <div className="operations-audit-filters">
            <input
              placeholder="Acțiune"
              value={auditFilters.action}
              onChange={(event) =>
                setAuditFilters((current) => ({
                  ...current,
                  action: event.target.value,
                  page: 1,
                }))
              }
            />
            <input
              placeholder="Entitate"
              value={auditFilters.entityType}
              onChange={(event) =>
                setAuditFilters((current) => ({
                  ...current,
                  entityType: event.target.value,
                  page: 1,
                }))
              }
            />
            <input
              placeholder="Caută email, acțiune, entityId"
              value={auditFilters.search}
              onChange={(event) =>
                setAuditFilters((current) => ({
                  ...current,
                  search: event.target.value,
                  page: 1,
                }))
              }
            />
          </div>

          <SectionDataState
            isPending={auditQuery.isPending}
            loadingMessage="Se încarcă jurnalul de audit..."
            errorMessage={auditError}
          >
            {auditQuery.data?.items.length ? (
              <>
                <div className="table-card operations-scroll">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Moment</th>
                        <th>Acțiune</th>
                        <th>Entitate</th>
                        <th>Actor</th>
                        <th>Payload</th>
                      </tr>
                    </thead>
                    <tbody>
                      {auditQuery.data.items.map((entry) => (
                        <tr key={entry.id}>
                          <td>{toDisplayDateTime(entry.createdAt)}</td>
                          <td>{entry.action}</td>
                          <td>
                            <strong>{entry.entityType ?? '—'}</strong>
                            <div className="muted operations-entity-id">{entry.entityId ?? 'Fără entityId'}</div>
                          </td>
                          <td>
                            <div>{entry.userEmail ?? 'Sistem'}</div>
                            <div className="muted">{entry.ipAddress ?? entry.userId ?? '—'}</div>
                          </td>
                          <td>
                            <details className="operations-audit-details">
                              <summary>{summarizeAuditEntry(entry)}</summary>
                              <pre>{JSON.stringify({ oldData: entry.oldData, newData: entry.newData }, null, 2)}</pre>
                            </details>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="operations-pagination">
                  <span className="muted">
                    {auditQuery.data.total} înregistrări, pagina {auditQuery.data.page}
                  </span>
                  <div className="action-buttons">
                    <Button
                      variant="ghost"
                      disabled={auditFilters.page <= 1}
                      onClick={() =>
                        setAuditFilters((current) => ({
                          ...current,
                          page: Math.max(1, current.page - 1),
                        }))
                      }
                    >
                      Anterioară
                    </Button>
                    <Button
                      variant="ghost"
                      disabled={auditQuery.data.page * auditQuery.data.pageSize >= auditQuery.data.total}
                      onClick={() =>
                        setAuditFilters((current) => ({
                          ...current,
                          page: current.page + 1,
                        }))
                      }
                    >
                      Următoarea
                    </Button>
                  </div>
                </div>
              </>
            ) : (
              <div className="empty-state">Nu există înregistrări de audit pentru filtrele curente.</div>
            )}
          </SectionDataState>
        </Card>
      ) : (
        <Card
          title={operationsSections.auditLocked.title}
          description={operationsSections.auditLocked.description}
        >
          <AccessNotice tone="empty" message={getRoleFeatureLockedMessage('auditLog')} />
        </Card>
      )}
    </AppPageShell>
  );
};
