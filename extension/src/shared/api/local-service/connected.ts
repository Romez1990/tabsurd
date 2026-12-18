import { getSettings } from '@/shared/config';
import { type LocalServiceClient, localServiceClient } from './client';

/** Client with the port and key from settings; `undefined` means the profile is not connected to Tidy Reel. */
export async function connectedClient(): Promise<LocalServiceClient | undefined> {
  const { localServicePort, localServiceKey } = await getSettings();
  return localServiceKey ? localServiceClient(localServicePort, localServiceKey) : undefined;
}

/** Error text of a service response: FastAPI `detail` with the `system_error` (the real reason) or the code. */
export function serviceErrorText(status: number, error: unknown, options?: { showStatus: boolean }): string {
  const description = serviceDescription(error);
  if (options?.showStatus) return description ? `HTTP ${status}: ${description}` : `HTTP ${status}`;
  return description || `Ошибка ${status}`;
}

function serviceDescription(error: unknown): string {
  const { detail, system_error: systemError } =
    (error as { detail?: unknown; system_error?: unknown } | undefined) ?? {};
  if (typeof detail === 'string')
    return typeof systemError === 'string' && systemError ? `${detail} (${systemError})` : detail;
  if (Array.isArray(detail)) return detail.map((d) => (d as { msg?: string }).msg ?? JSON.stringify(d)).join('; ');
  return '';
}
