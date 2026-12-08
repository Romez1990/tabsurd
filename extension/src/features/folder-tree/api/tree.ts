import { connectedClient, serviceErrorText } from '@/shared/api';
import type { TreeFile } from '../model/tree';

/** The videos of the folder and of its folders inside (tidy-reel/docs/local_service/local_service.md, 7.4.1). */
export async function folderTree(
  folder: string,
): Promise<{ files: TreeFile[]; folders_modified_ms: Record<string, number | null> }> {
  const c = await connectedClient();
  if (!c) throw new Error('Профиль не подключён к Tidy Reel (Настройки)');
  const result = await c.POST('/api/library/tree', { body: { folder } });
  if (!result.data) throw new Error(serviceErrorText(result.response.status, result.error));
  return result.data;
}
