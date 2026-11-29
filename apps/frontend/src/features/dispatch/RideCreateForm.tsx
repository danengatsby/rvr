import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/Button';
import { Input, Textarea } from '@/components/ui/Input';
import { rideCreateSchema, type RideCreateSchema } from '@/utils/validators';

type RideCreateFormProps = {
  onCreate: (payload: RideCreateSchema) => Promise<void>;
};

export const RideCreateForm = ({ onCreate }: RideCreateFormProps) => {
  const [errorMessage, setErrorMessage] = useState('');
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<RideCreateSchema>({
    resolver: zodResolver(rideCreateSchema),
  });

  return (
    <form
      className="form-grid"
      onSubmit={handleSubmit(async (values) => {
        try {
          setErrorMessage('');
          await onCreate(values);
          reset();
        } catch (error) {
          setErrorMessage(error instanceof Error ? error.message : 'Nu am putut crea cursa.');
        }
      })}
    >
      <div className="field">
        <label htmlFor="pickupAddress">Ridicare</label>
        <Input id="pickupAddress" {...register('pickupAddress')} />
        {errors.pickupAddress ? <span className="field-error">{errors.pickupAddress.message}</span> : null}
      </div>
      <div className="field">
        <label htmlFor="dropoffAddress">Destinație</label>
        <Input id="dropoffAddress" {...register('dropoffAddress')} />
        {errors.dropoffAddress ? <span className="field-error">{errors.dropoffAddress.message}</span> : null}
      </div>
      <div className="field">
        <label htmlFor="promoCode">Cod promoțional</label>
        <Input id="promoCode" placeholder="ex. WELCOME10 (opțional)" {...register('promoCode')} />
        {errors.promoCode ? <span className="field-error">{errors.promoCode.message}</span> : null}
      </div>
      <div className="field form-grid-full">
        <label htmlFor="notes">Note dispecer</label>
        <Textarea id="notes" {...register('notes')} />
        {errors.notes ? <span className="field-error">{errors.notes.message}</span> : null}
      </div>
      {errorMessage ? <div className="field-error form-grid-full">{errorMessage}</div> : null}
      <div className="form-grid-full">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Se creează...' : 'Creează cursă'}
        </Button>
      </div>
    </form>
  );
};
