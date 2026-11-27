import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import type { Driver } from '@/types/driver.types';
import { getErrorMessage } from '@/utils/errors';
import { driverSchema, type DriverSchema } from '@/utils/validators';

type DriverFormProps = {
  driver?: Driver | null;
  onSubmit: (values: DriverFormValues) => Promise<string | void>;
  onNewDriver?: () => void;
  onCancel?: () => void;
  isCreatingNewDriver?: boolean;
};

type DriverFormValues = Pick<
  DriverSchema,
  'fullName' | 'phone' | 'cnp' | 'address' | 'licenseNumber' | 'licenseCategory' | 'licenseExpiry' | 'hiredAt'
>;

const driverFormSchema = driverSchema.pick({
  fullName: true,
  phone: true,
  cnp: true,
  address: true,
  licenseNumber: true,
  licenseCategory: true,
  licenseExpiry: true,
  hiredAt: true,
});

const getDefaultValues = (driver?: Driver | null): DriverFormValues => ({
  fullName: driver?.fullName ?? '',
  phone: driver?.phone ?? '',
  cnp: '',
  address: driver?.address ?? '',
  licenseNumber: driver?.licenseNumber ?? '',
  licenseCategory: driver?.licenseCategory ?? '',
  licenseExpiry: driver?.licenseExpiry ?? '',
  hiredAt: driver?.hiredAt ?? '',
});

export const DriverForm = ({ driver, onSubmit, onNewDriver, onCancel, isCreatingNewDriver }: DriverFormProps) => {
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccessMessage, setSubmitSuccessMessage] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<DriverFormValues>({
    resolver: zodResolver(driverFormSchema),
    defaultValues: getDefaultValues(driver),
  });

  useEffect(() => {
    reset(getDefaultValues(driver));
    setSubmitError(null);
    setSubmitSuccessMessage(null);
  }, [driver?.id, reset]);

  if (!driver && !isCreatingNewDriver) {
    return <div className="empty-state">Selectează un șofer existent pentru a-i actualiza profilul.</div>;
  }

  return (
    <form
      className="form-grid"
      onSubmit={handleSubmit(async (values) => {
        try {
          setSubmitError(null);
          const successMessage = await onSubmit(values);
          setSubmitSuccessMessage(successMessage ?? 'Profilul șoferului a fost actualizat.');
        } catch (error) {
          setSubmitSuccessMessage(null);
          setSubmitError(getErrorMessage(error, 'Nu am putut salva profilul șoferului.'));
        }
      })}
    >
      <div className="field">
        <label htmlFor="fullName">Nume complet</label>
        <Input id="fullName" {...register('fullName')} disabled={isSubmitting} />
        {errors.fullName ? <span className="field-error">{errors.fullName.message}</span> : null}
      </div>
      <div className="field">
        <label htmlFor="phone">Telefon</label>
        <Input id="phone" {...register('phone')} disabled={isSubmitting} />
        {errors.phone ? <span className="field-error">{errors.phone.message}</span> : null}
      </div>
      <div className="field">
        <label htmlFor="cnp">CNP</label>
        <Input
          id="cnp"
          placeholder={driver?.cnp ? `Actual: ${driver.cnp}` : 'Introdu CNP nou doar dacă trebuie actualizat'}
          {...register('cnp')}
          disabled={isSubmitting}
        />
        {errors.cnp ? <span className="field-error">{errors.cnp.message}</span> : null}
      </div>
      <div className="field">
        <label htmlFor="address">Adresă</label>
        <Input id="address" {...register('address')} disabled={isSubmitting} />
      </div>
      <div className="field">
        <label htmlFor="licenseNumber">Număr permis</label>
        <Input id="licenseNumber" {...register('licenseNumber')} disabled={isSubmitting} />
        {errors.licenseNumber ? <span className="field-error">{errors.licenseNumber.message}</span> : null}
      </div>
      <div className="field">
        <label htmlFor="licenseCategory">Categorie</label>
        <Input id="licenseCategory" {...register('licenseCategory')} disabled={isSubmitting} />
        {errors.licenseCategory ? <span className="field-error">{errors.licenseCategory.message}</span> : null}
      </div>
      <div className="field">
        <label htmlFor="licenseExpiry">Expirare permis</label>
        <Input id="licenseExpiry" type="date" {...register('licenseExpiry')} disabled={isSubmitting} />
        {errors.licenseExpiry ? <span className="field-error">{errors.licenseExpiry.message}</span> : null}
      </div>
      <div className="field">
        <label htmlFor="hiredAt">Data angajării</label>
        <Input id="hiredAt" type="date" {...register('hiredAt')} disabled={isSubmitting} />
      </div>
      <div className="form-grid-full">
        <div className="panel-actions">
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? (isCreatingNewDriver ? 'Se creează șoferul...' : 'Se salvează profilul...') : (isCreatingNewDriver ? 'Creează șofer' : 'Salvează șofer')}
          </Button>
          {isCreatingNewDriver ? (
            <Button type="button" variant="secondary" onClick={onCancel} disabled={isSubmitting}>
              Renunta
            </Button>
          ) : (
            <Button type="button" variant="secondary" onClick={onNewDriver} disabled={isSubmitting}>
              Șofer nou
            </Button>
          )}
        </div>
      </div>
      {submitSuccessMessage ? <div className="form-grid-full muted">{submitSuccessMessage}</div> : null}
      {submitError ? <div className="form-grid-full field-error">{submitError}</div> : null}
    </form>
  );
};

export type { DriverFormValues };
