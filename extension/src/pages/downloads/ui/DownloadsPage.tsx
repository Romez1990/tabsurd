import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import { useBrowserTabTitle } from '@/shared/ui';
import { QueuePage } from './QueuePage';
import { SubscriptionsPage } from './SubscriptionsPage';

/** "Downloads": queue and subscriptions (docs/extension/pages/downloads.md). */
export function DownloadsPage() {
  const tab = location.hash.split('?')[0] === '#downloads/subscriptions' ? 'subscriptions' : 'queue';
  return (
    <>
      <Tabs value={tab} sx={{ mb: 2 }}>
        <Tab component="a" href="#downloads" value="queue" label="Очередь" />
        <Tab component="a" href="#downloads/subscriptions" value="subscriptions" label="Подписки" />
      </Tabs>
      {tab === 'queue' ? <QueuePage /> : <SubscriptionsTab />}
    </>
  );
}

function SubscriptionsTab() {
  useBrowserTabTitle({ detail: 'Подписки' });
  return <SubscriptionsPage />;
}
