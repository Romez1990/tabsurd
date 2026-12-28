import { useEffect, useRef, useState } from 'react';
import { connectedClient, serviceErrorText } from '@/shared/api';
import { errorText } from '@/shared/lib';
import { withPageSize } from '@/shared/ui';
import { type QueueState, queueStateOfHash, writeQueueState } from '../model/address';

/**
 * Queue filters and page live in the section address (`#downloads?…`): a change is a new browser
 * history entry, "Back" restores the previous one (docs/extension/queues.md, section 5).
 */
export function useQueueAddress(section: string): [QueueState, (next: QueueState) => void] {
  const [state, setState] = useState(() => queueStateOfHash(location.hash));
  useEffect(() => {
    const onAddress = () => {
      if (location.hash.split('?')[0] === `#${section}`) setState(queueStateOfHash(location.hash));
    };
    window.addEventListener('popstate', onAddress);
    window.addEventListener('hashchange', onAddress);
    return () => {
      window.removeEventListener('popstate', onAddress);
      window.removeEventListener('hashchange', onAddress);
    };
  }, [section]);
  const push = (next: QueueState) => {
    const hash = withPageSize(`#${section}${writeQueueState(next)}`, location.hash);
    if (location.hash !== hash) history.pushState(history.state, '', hash);
    setState(next);
  };
  return [state, push];
}

/** Counter click: id of the video to scroll to once it appears on the page. */
export function useScrollTarget(
  ids: readonly number[],
  queue: 'downloads' | 'recompress',
  job: number | undefined,
  online: boolean,
  show: (index: number, linked: boolean) => void,
) {
  const [notice, setNotice] = useState('');
  const showRef = useRef(show);
  showRef.current = show;
  const [target, setTarget] = useState<number | null>(null);
  const done = useRef<number | null>(null);
  useEffect(() => {
    setNotice('');
    setTarget(null);
    done.current = null;
    if (!job || !online) return;
    const controller = new AbortController();
    const { signal } = controller;
    async function locate(id: number) {
      const client = await connectedClient();
      if (!client || signal.aborted) return;
      const { data, response, error } = await client.POST('/api/{queue}/selection', {
        params: { path: { queue } },
        body: { jobs: [id], groups: [], filters: [], actions: false, locate: true },
        signal,
      });
      if (signal.aborted) return;
      if (!response.ok) return setNotice(serviceErrorText(response.status, error));
      const index = data?.positions?.[id];
      if (index == null) return setNotice('Задание больше не находится в очереди');
      showRef.current(index, true);
      setTarget(id);
    }
    void locate(job).catch((error) => {
      if (!signal.aborted) setNotice(errorText(error));
    });
    return () => controller.abort();
  }, [queue, job, online]);
  useEffect(() => {
    if (target === null || done.current === target || !ids.includes(target)) return;
    const element = document.getElementById(`queue-item-${target}`);
    if (!element) return;
    done.current = target;
    element.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [target, ids]);
  return {
    target,
    notice,
    setTarget: (id: number) => {
      done.current = null;
      setTarget(id);
    },
  };
}
