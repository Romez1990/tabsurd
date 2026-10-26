import createClient from 'openapi-fetch';
import { reportServerFailure, ServerUnreachableError } from '../server-status';
import type { components, paths } from './schema';

/**
 * Client of the local Tidy Reel service (docs/extension/technologies.md, section 2.6). The service listens
 * only on 127.0.0.1; the port is set in settings. Types come from the contract copy `api/local-service.openapi.yaml`.
 */
export type LocalServiceSchemas = components['schemas'];
export type LocalServiceClient = ReturnType<typeof localServiceClient>;

/** The address of the local service: addresses it gives without the host (the thumbnails) continue it. */
export function serviceOrigin(port: number): string {
  return `http://127.0.0.1:${port}`;
}

export function localServiceClient(port: number, key?: string) {
  return createClient<paths>({
    baseUrl: serviceOrigin(port),
    headers: key ? { Authorization: `Bearer ${key}` } : {},
    fetch: fetchService,
  });
}

/** `fetch` rejects with a `TypeError` only when there is no response at all; the background script learns it. */
async function fetchService(request: Request): Promise<Response> {
  try {
    return await fetch(request);
  } catch (error) {
    if (error instanceof TypeError) {
      // A request that never arrived tells the server tracker, wherever it was caught (section 2.6.1).
      reportServerFailure('local');
      throw new ServerUnreachableError('local', error);
    }
    throw error;
  }
}
