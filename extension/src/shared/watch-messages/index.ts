/** Messages of the script on sites to the background script. */
export const OBSERVATION_MESSAGE = 'tabsurd:watch-observation';
export const SEEK_TAKE_MESSAGE = 'tabsurd:watch-seek-take';
export const SEEK_DONE_MESSAGE = 'tabsurd:watch-seek-done';
/** The player of the extension pages to the script in an open tab: seek now. */
export const SEEK_NOW_MESSAGE = 'tabsurd:watch-seek-now';

/** How long the page looks for its player to seek it (docs/extension/technologies.md, section 2.7). */
export const SEEK_WAIT_MS = 30_000;
