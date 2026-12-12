import axios from 'axios';

/**
 * Достаёт человекочитаемое сообщение из ошибки API.
 * Учитывает формат валидации: { error, details: [{ field, message }] }.
 */
export const getErrorMessage = (error: unknown, fallback: string): string => {
  if (axios.isAxiosError(error)) {
    const details = error.response?.data?.details;

    if (Array.isArray(details) && details.length > 0) {
      return details
        .map((detail: { message?: string }) => detail.message)
        .filter(Boolean)
        .join('; ');
    }

    const message = error.response?.data?.error;
    if (typeof message === 'string' && message) return message;
  }

  return fallback;
};