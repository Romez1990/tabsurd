import { connectedClient, type LocalServiceSchemas, serviceErrorText } from '@/shared/api';
import { db } from '@/shared/db';

/**
 * Observations of players on sites, kept in the extension until the local service took them
 * (docs/extension/specification.md, section 3.4; tidy-reel/docs/Prime Time/watch_stats.md, section 3.6).
 * While the service does not answer they pile up and go later in order: the service counts them by the time on
 * the clock, not by the time they came.
 */
export type Observation = LocalServiceSchemas['ObservationModel'];

/** What one request takes at most (`MAX_OBSERVATIONS` of the service). */
export const BATCH_SIZE = 2000;

interface QueuedObservation {
  id?: number;
  playerId: string;
  seq: number;
  observation: Observation;
}

export async function queueObservation(observation: Observation): Promise<void> {
  const row: QueuedObservation = { playerId: observation.player_id, seq: observation.seq, observation };
  await db.observations.add(row as unknown as QueuedObservation & { [field: string]: unknown });
}

export async function countQueuedObservations(): Promise<number> {
  return db.observations.count();
}

/**
 * Sends the queued observations in batches, oldest first, and forgets what the service took. A batch that may not
 * have arrived in full is sent again: the service skips the numbers it has seen. Throws `ServerUnreachableError`
 * when the service does not answer; the rest waits for the next try. Returns how many were taken.
 */
export async function sendQueuedObservations(): Promise<number> {
  const client = await connectedClient();
  if (!client) return 0;
  let sent = 0;
  for (;;) {
    const rows = (await db.observations.orderBy('id').limit(BATCH_SIZE).toArray()) as unknown as QueuedObservation[];
    if (rows.length === 0) return sent;
    const { data, error, response } = await client.POST('/api/watch/observations', {
      body: { observations: rows.map((row) => row.observation) },
    });
    if (!data) throw new ObservationsRejectedError(serviceErrorText(response.status, error));
    const taken = rows.filter((row) => row.seq <= (data.accepted?.[row.playerId] ?? -1));
    // Whatever the service did not take of this batch is not taken later either: dropped, so the queue moves on.
    await db.observations.bulkDelete(rows.map((row) => row.id as number));
    sent += taken.length;
  }
}

/** The service answered, but not with an acceptance (a wrong key, a broken observation). */
export class ObservationsRejectedError extends Error {}
