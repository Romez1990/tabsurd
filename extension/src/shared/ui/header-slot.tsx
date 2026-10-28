import { createContext, type ReactNode, useContext } from 'react';
import { createPortal } from 'react-dom';

/**
 * The place at the right of the common header where a page puts its own mark, such as the saving
 * mark (docs/extension/technologies.md, section 2.6.3). The app gives the element; the state stays
 * with the page.
 */
export const HeaderSlot = createContext<HTMLElement | null>(null);

/** Shows its children in the header slot; without a slot (a page outside the app), in place. */
export function InHeader({ children }: { children: ReactNode }) {
  const slot = useContext(HeaderSlot);
  return slot ? createPortal(children, slot) : children;
}
