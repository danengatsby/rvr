import axios from 'axios';
import { NETWORK_ERROR_MESSAGE_RO, resolveApiErrorMessage } from '@taxi/shared';

type ErrorPayload = {
  message?: string;
  code?: string;
};

export const getErrorMessage = (error: unknown, fallback = 'A apărut o eroare neașteptată.') => {
  if (axios.isAxiosError<ErrorPayload>(error)) {
    if (!error.response) {
      return NETWORK_ERROR_MESSAGE_RO;
    }

    return resolveApiErrorMessage(error.response.data, error.response.status) ?? fallback;
  }

  if (error instanceof Error) {
    return error.message;
  }

  return fallback;
};
