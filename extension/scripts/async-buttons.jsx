import { createRoot } from 'react-dom/client';
import { CopyDecisionActions } from '../src/entities/queue/ui/CopyDecisionActions';
import { FolderChoice } from '../src/widgets/download-form/ui/FolderChoice';
import { QueueEditor } from '../src/widgets/queue-editor/ui/QueueEditor';
import { calls } from './async-buttons-mocks';

const root = createRoot(document.querySelector('main'));
const tick = (ms = 60) => new Promise((resolve) => setTimeout(resolve, ms));
const buttons = (text) => [...document.querySelectorAll('button')].filter((b) => b.textContent.trim() === text);
function check(ok, reason) {
  if (!ok) throw Error(reason);
}
async function folders() {
  let destination;
  root.render(
    <FolderChoice
      folders={{ roots: [], history: { recent: [], last: () => null } }}
      previousModel={null}
      found={{ models: ['A', 'B'], found_by: null }}
      channelUrl=""
      channelName=""
      linkable={false}
      onChange={(v) => {
        destination = v;
      }}
    />,
  );
  await tick();
  const pick = () => buttons('Выбрать папку')[0];
  pick().click();
  document.querySelector('input[value="B"]').click();
  await tick(300);
  pick().click();
  check(pick().disabled && calls.length === 1, 'second folder dialog');
  calls.shift().resolve('A/old');
  await tick();
  check(destination.model === 'B' && !pick().disabled, 'obsolete A replaced B');
  pick().click();
  calls.shift().resolve('B/new');
  await tick();
  check(destination.folder === 'B\\new', 'fresh B ignored');
  pick().click();
  calls.shift().resolve(null);
  await tick();
  check(!pick().disabled && destination.folder === 'B\\new', 'cancel changed destination');
  pick().click();
  root.render(null);
  await tick();
  calls.shift().resolve('A/stale');
  await tick();
  check(destination.model === 'B', 'unmounted picker');
}
async function copies(queue) {
  const run = (action) => action().catch(() => {});
  const decision = (id) => (
    <CopyDecisionActions key={id} queue={queue} id={7} message={{ id, code: 'compressed_copy_occupied' }} run={run} />
  );
  root.render(
    <>
      {decision(1)}
      {decision(2)}
    </>,
  );
  await tick();
  const yes = buttons('Использовать этот файл'),
    no = buttons('В корзину и перекодировать');
  yes[0].click();
  no[0].click();
  await tick(300);
  check(
    yes[0].disabled && no[0].disabled && yes[0].ariaBusy === 'true' && yes[0].querySelector('[role=progressbar]'),
    'decision not pending',
  );
  check(calls.length === 1 && calls[0].args.join() === [queue, 7, 1, true].join(), 'opposite decisions');
  yes[1].click();
  check(calls.length === 2, 'independent decision blocked');
  calls.shift().reject(Error('offline'));
  calls.shift().resolve();
  await tick();
  no[0].click();
  check(calls[0]?.args[3] === false, 'retry after failure');
  calls.shift().resolve();
  await tick();
  check(!yes[0].disabled && !no[0].disabled, 'decision stuck');
}
async function editor(queue) {
  root.render(<QueueEditor queue={queue} target={{ jobs: [1, 2], groups: [] }} close={() => {}} />);
  await tick(150);
  buttons('Проверить изменения')[0].click();
  await tick();
  const choose = () => buttons('Выбрать оригинал…');
  const reset = () => buttons('Оставить как есть');
  choose()[0].click();
  await tick();
  calls.shift().resolve('Source-A');
  await tick();
  check(document.body.textContent.includes('Source-A'), 'missing A');
  choose()[1].click();
  await tick();
  reset()[0].click();
  await tick();
  calls.shift().resolve('Source-B');
  await tick();
  check(
    !document.body.textContent.includes('Source-A') && document.body.textContent.includes('Source-B'),
    'late B restored A',
  );
  choose()[1].click();
  await tick();
  reset()[1].click();
  calls.shift().resolve('Stale-B');
  await tick();
  check(!document.body.textContent.includes('Stale-B'), 'late B undid reset');
}
async function test() {
  window.confirm = () => true;
  await folders();
  for (const queue of ['downloads', 'recompress']) {
    await copies(queue);
    await editor(queue);
  }
  document.body.textContent = 'ASYNC_BUTTONS_OK';
}
test().catch((error) => {
  document.body.textContent = `FAILED ${error.message} ${error.stack}`;
});
