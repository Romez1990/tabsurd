import { startWatchTracking } from '@/features/watch-tracking';

// Watch tracking in every frame. Not in the manifest: the background script registers it while the setting is on
// (features/watch-tracking, docs/extension/technologies.md, section 2.7).
export default defineContentScript({
  registration: 'runtime',
  main() {
    startWatchTracking();
  },
});
