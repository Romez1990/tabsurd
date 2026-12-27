import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { buildTree, queueFileReason, type TreeFile } from '../model/tree';
import { FolderTree } from './FolderTree';

vi.mock('@/entities/download', () => ({ pickFolder: vi.fn() }));
vi.mock('../api/tree', () => ({ treeAction: vi.fn() }));

it('keeps file actions outside selection and renders settings only under checked videos', () => {
  const files: TreeFile[] = ['a', 'b', 'copy'].map((name) => ({
    path: `D:/Test/Folder/${name}.mp4`,
    token: name,
    compressed_copy: name === 'copy',
    modified_ms: null,
    censored: false,
    error: null,
  }));
  const html = renderToStaticMarkup(
    <FolderTree
      tree={buildTree('D:/Test', files)}
      checked={new Set(['D:/Test/Folder/a.mp4'])}
      onChange={vi.fn()}
      reasonOf={queueFileReason}
      details={(file) => <span>link:{file.path}</span>}
    />,
  );
  expect(html).toContain('1 из 2');
  expect(html).toContain('link:D:/Test/Folder/a.mp4');
  expect(html.match(/link:D:/g)).toHaveLength(1);
  for (const label of ['Воспроизвести', 'Показать в папке'])
    expect(html.match(new RegExp(`<button[^>]*aria-label="${label}"`, 'g'))).toHaveLength(3);
});
