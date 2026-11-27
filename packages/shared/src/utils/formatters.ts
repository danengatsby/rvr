export const currencyFormatter = new Intl.NumberFormat('ro-RO', {
  style: 'currency',
  currency: 'RON',
  maximumFractionDigits: 2,
});

export const dateFormatter = new Intl.DateTimeFormat('ro-RO', {
  dateStyle: 'medium',
});

export const formatCurrency = (value: number) => currencyFormatter.format(value);
export const formatDate = (value: string) => dateFormatter.format(new Date(value));
export const formatDistance = (value: number) => `${value.toFixed(1)} km`;
export const formatDuration = (minutes: number) => `${minutes} min`;
