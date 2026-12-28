import { chooseCompressedCopy, continueTransfer, type QueueName } from '@/shared/api';
import { AsyncButton } from '@/shared/ui';
import type { QueueMessage } from './MessageLine';

/** Actions available for an occupied compression path (docs/extension/queues.md, section 5). */
export function CopyDecisionActions({
  queue,
  id,
  message,
  run,
}: {
  queue: QueueName;
  id: number;
  message: QueueMessage;
  run: (action: () => Promise<void>) => void;
}) {
  if (message.done) return null;
  if (message.code === 'queue_transfer') {
    const data = message.data && 'missing' in message.data ? message.data : null;
    const candidate = data?.candidate;
    const send = (action: 'continue' | 'deleted' | 'locate' | 'approve', path = '') =>
      run(() => continueTransfer(queue, id, message.id, action, path));
    if (!data?.missing)
      return (
        <AsyncButton size="small" onClick={() => send('continue')}>
          Продолжить
        </AsyncButton>
      );
    return (
      <>
        {candidate ? (
          <AsyncButton
            size="small"
            onClick={() => {
              if (window.confirm(`Переместить в корзину?\n${candidate}`)) return send('approve', candidate);
              return;
            }}
          >
            Переместить в корзину
          </AsyncButton>
        ) : (
          <AsyncButton size="small" onClick={() => send('deleted')}>
            Файл удалён
          </AsyncButton>
        )}
        <AsyncButton size="small" onClick={() => send('locate')}>
          Указать новый путь
        </AsyncButton>
      </>
    );
  }
  if (message.code !== 'compressed_copy_occupied') return null;
  const choose = (useCopy: boolean) => {
    if (
      !useCopy &&
      !window.confirm(`Отправить найденную копию в корзину и заново сжать исходник?\n\n${message.detail ?? ''}`)
    ) {
      return;
    }
    run(() => chooseCompressedCopy(queue, id, message.id, useCopy));
  };
  return (
    <>
      <AsyncButton size="small" onClick={() => choose(true)}>
        Использовать этот файл
      </AsyncButton>
      <AsyncButton size="small" onClick={() => choose(false)}>
        В корзину и перекодировать
      </AsyncButton>
    </>
  );
}
