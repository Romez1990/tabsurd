import { startWatchTracking } from '@/app/watch-tracking-site';

// Watch tracking in every frame. Not in the manifest: the background script registers it while the setting is on
// (features/watch-tracking-site, docs/extension/technologies.md, section 2.7).
export default defineContentScript({
  registration: 'runtime',
  main() {
    startWatchTracking();
  },
});
