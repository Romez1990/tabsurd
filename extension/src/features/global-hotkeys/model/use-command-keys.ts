import { useEffect, useState } from 'react';
import { getCommandKeys } from './commands';

/** The keys of the global commands as the user set them, for the hints in the popup. */
export function useCommandKeys(): Record<string, string> {
  const [keys, setKeys] = useState<Record<string, string>>({});
  useEffect(() => {
    void getCommandKeys()
      .then(setKeys)
      .catch((e: unknown) => console.error(e));
  }, []);
  return keys;
}
