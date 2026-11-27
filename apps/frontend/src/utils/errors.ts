import axios from 'axios';

type ErrorPayload = {
  message?: string;
  code?: string;
};

export const getErrorMessage = (error: unknown, fallback = 'A apărut o eroare neașteptată.') => {
  if (axios.isAxiosError<ErrorPayload>(error)) {
    return error.response?.data?.message ?? error.response?.data?.code ?? error.message ?? fallback;
  }

  if (error instanceof Error) {
    return error.message;
  }

  return fallback;
};
