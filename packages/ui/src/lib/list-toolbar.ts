import { createContext } from 'react';

export interface IListToolbar {
  /** Where the table of the page says how many records there are. */
  readonly countSlot: HTMLElement | null;
  /** Where it offers its columns. */
  readonly viewSlot: HTMLElement | null;
}

/** The one row above a list that fills the window (`ListPage` with `isFitted`); null anywhere else. */
export const ListToolbarContext = createContext<IListToolbar | null>(null);
