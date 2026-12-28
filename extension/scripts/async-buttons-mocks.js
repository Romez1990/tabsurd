export { AsyncButton } from '../src/shared/ui/AsyncButton';
export { useSharedAction } from '../src/shared/ui/shared-action';
export const calls = [];
function defer(...args) {
  const task = Promise.withResolvers();
  calls.push({ ...task, args });
  return task.promise;
}
export const chooseCompressedCopy = defer,
  pickFolder = defer;
export const displayPath = (path) => path.replaceAll('\\', '/'),
  errorText = String;
export const folderHints = async () => [],
  useSelection = () => null;
export const OverrideField = () => null,
  PresetSection = () => null,
  FramePicker = () => null;
export function unexpected() {
  throw Error('unexpected API');
}
export {
  unexpected as createModel,
  unexpected as libraryRoots,
  unexpected as listFolders,
  unexpected as searchModels,
  unexpected as serviceErrorText,
  unexpected as continueTransfer,
  unexpected as boundaryIndex,
};
export const connectedClient = async () => ({
  async POST(path) {
    const response = { ok: true };
    if (path.endsWith('/pick-original')) return { response, data: await defer() };
    if (!path.endsWith('/edit')) unexpected();
    return {
      response,
      data: {
        confirmation: 'preview',
        items: [1, 2].map((id) => ({ id, path: `Item ${id}`, original_required: true })),
      },
    };
  },
});
