/** What the form did, for the popup or the dialog around it (docs/extension/pages/downloads.md, section 0.1). */
export type FormResult =
  | { action: 'video'; folder: string }
  | { action: 'channel' | 'subscribed' | 'saved' | 'unsubscribed' };
