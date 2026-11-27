import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Input';
import type { Vehicle } from '@/types/vehicle.types';
import { getErrorMessage } from '@/utils/errors';
import { vehicleSchema, type VehicleSchema } from '@/utils/validators';

type VehicleFormProps = {
  vehicle?: Vehicle | null;
  onSubmit: (values: VehicleSchema) => Promise<string | void>;
};

const getDefaultValues = (vehicle?: Vehicle | null): VehicleSchema => ({
  plateNumber: vehicle?.plateNumber ?? '',
  brand: vehicle?.brand ?? '',
  model: vehicle?.model ?? '',
  year: vehicle?.year ?? 2024,
  vin: vehicle?.vin ?? '',
  color: vehicle?.color ?? '',
  category: vehicle?.category ?? 'SEDAN',
  seats: vehicle?.seats ?? 4,
  kmTotal: vehicle?.kmTotal ?? 0,
  itpExpiry: vehicle?.itpExpiry ?? '',
  rcaExpiry: vehicle?.rcaExpiry ?? '',
  revizieExpiry: vehicle?.revizieExpiry ?? '',
  rovinietaExpiry: vehicle?.rovinietaExpiry ?? '',
  status: vehicle?.status ?? 'ACTIV',
});

export const VehicleForm = ({ vehicle, onSubmit }: VehicleFormProps) => {
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccessMessage, setSubmitSuccessMessage] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<VehicleSchema>({
    resolver: zodResolver(vehicleSchema),
    defaultValues: getDefaultValues(vehicle),
  });

  useEffect(() => {
    reset(getDefaultValues(vehicle));
    setSubmitError(null);
    setSubmitSuccessMessage(null);
  }, [reset, vehicle?.id]);

  return (
    <form
      className="form-grid"
      onSubmit={handleSubmit(async (values) => {
        try {
          setSubmitError(null);
          const successMessage = await onSubmit(values);
          setSubmitSuccessMessage(
            successMessage ?? (vehicle ? 'Vehiculul a fost actualizat.' : 'Vehiculul a fost adăugat în flotă.')
          );
        } catch (error) {
          setSubmitSuccessMessage(null);
          setSubmitError(getErrorMessage(error, 'Nu am putut salva vehiculul.'));
        }
      })}
    >
      <div className="field">
        <label htmlFor="plateNumber">Număr înmatriculare</label>
        <Input id="plateNumber" {...register('plateNumber')} disabled={isSubmitting} />
        {errors.plateNumber ? <span className="field-error">{errors.plateNumber.message}</span> : null}
      </div>

      <div className="field">
        <label htmlFor="vin">VIN</label>
        <Input id="vin" {...register('vin')} disabled={isSubmitting} />
        {errors.vin ? <span className="field-error">{errors.vin.message}</span> : null}
      </div>

      <div className="field">
        <label htmlFor="brand">Marcă</label>
        <Input id="brand" {...register('brand')} disabled={isSubmitting} />
        {errors.brand ? <span className="field-error">{errors.brand.message}</span> : null}
      </div>

      <div className="field">
        <label htmlFor="model">Model</label>
        <Input id="model" {...register('model')} disabled={isSubmitting} />
        {errors.model ? <span className="field-error">{errors.model.message}</span> : null}
      </div>

      <div className="field">
        <label htmlFor="year">An fabricație</label>
        <Input id="year" type="number" {...register('year')} disabled={isSubmitting} />
        {errors.year ? <span className="field-error">{errors.year.message}</span> : null}
      </div>

      <div className="field">
        <label htmlFor="color">Culoare</label>
        <Input id="color" {...register('color')} disabled={isSubmitting} />
      </div>

      <div className="field">
        <label htmlFor="category">Categorie</label>
        <Select id="category" {...register('category')} disabled={isSubmitting}>
          <option value="SEDAN">Sedan</option>
          <option value="SUV">SUV</option>
          <option value="VAN">Van</option>
          <option value="PREMIUM">Premium</option>
          <option value="ELECTRIC">Electric</option>
        </Select>
        {errors.category ? <span className="field-error">{errors.category.message}</span> : null}
      </div>

      <div className="field">
        <label htmlFor="seats">Locuri</label>
        <Input id="seats" type="number" min={2} max={8} {...register('seats')} disabled={isSubmitting} />
        {errors.seats ? <span className="field-error">{errors.seats.message}</span> : null}
      </div>

      <div className="field">
        <label htmlFor="kmTotal">Kilometri total</label>
        <Input id="kmTotal" type="number" min={0} {...register('kmTotal')} disabled={isSubmitting} />
        {errors.kmTotal ? <span className="field-error">{errors.kmTotal.message}</span> : null}
      </div>

      <div className="field">
        <label htmlFor="itpExpiry">Expirare ITP</label>
        <Input id="itpExpiry" type="date" {...register('itpExpiry')} disabled={isSubmitting} />
        {errors.itpExpiry ? <span className="field-error">{errors.itpExpiry.message}</span> : null}
      </div>

      <div className="field">
        <label htmlFor="rcaExpiry">Expirare RCA</label>
        <Input id="rcaExpiry" type="date" {...register('rcaExpiry')} disabled={isSubmitting} />
        {errors.rcaExpiry ? <span className="field-error">{errors.rcaExpiry.message}</span> : null}
      </div>

      <div className="field">
        <label htmlFor="revizieExpiry">Expirare revizie</label>
        <Input id="revizieExpiry" type="date" {...register('revizieExpiry')} disabled={isSubmitting} />
      </div>

      <div className="field">
        <label htmlFor="rovinietaExpiry">Expirare rovinietă</label>
        <Input id="rovinietaExpiry" type="date" {...register('rovinietaExpiry')} disabled={isSubmitting} />
      </div>

      <div className="field">
        <label htmlFor="status">Status</label>
        <Select id="status" {...register('status')} disabled={isSubmitting}>
          <option value="ACTIV">Activ</option>
          <option value="IN_REVIZIE">În revizie</option>
          <option value="AVARIAT">Avariat</option>
          <option value="RETRAS">Retras</option>
        </Select>
        {errors.status ? <span className="field-error">{errors.status.message}</span> : null}
      </div>

      <div className="form-grid-full">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting
            ? vehicle
              ? 'Se salvează vehiculul...'
              : 'Se adaugă vehiculul...'
            : vehicle
              ? 'Salvează vehicul'
              : 'Adaugă vehicul'}
        </Button>
      </div>
      {submitSuccessMessage ? <div className="form-grid-full muted">{submitSuccessMessage}</div> : null}
      {submitError ? <div className="form-grid-full field-error">{submitError}</div> : null}
    </form>
  );
};
