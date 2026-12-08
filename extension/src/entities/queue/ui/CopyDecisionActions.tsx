import Button from '@mui/material/Button';
import { chooseCompressedCopy, type QueueName } from '@/shared/api';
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
  if (message.code !== 'compressed_copy_occupied' || message.done) return null;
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
      <Button size="small" onClick={() => choose(true)}>
        Использовать этот файл
      </Button>
      <Button size="small" onClick={() => choose(false)}>
        В корзину и перекодировать
      </Button>
    </>
  );
}
