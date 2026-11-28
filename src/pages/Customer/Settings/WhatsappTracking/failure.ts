import { isAxiosError } from 'axios';
import { extractError } from '@/utils/apiHelpers';

export type Failure = { kind: 'forbidden' | 'conflict' | 'invalid' | 'other'; details: string[] };

// Only the validation messages the API writes for the operator reach the screen.
export function toFailure(error: unknown): Failure {
  const response = (error as { response?: { status?: number } })?.response;
  const status = isAxiosError(error) ? error.response?.status : response?.status;
  if (status === 403) return { kind: 'forbidden', details: [] };
  if (status === 409) return { kind: 'conflict', details: [] };
  const details: unknown = status === 422 ? extractError(error).details : undefined;
  if (Array.isArray(details) && details.length) return { kind: 'invalid', details: details.map(String) };
  return { kind: 'other', details: [] };
}
