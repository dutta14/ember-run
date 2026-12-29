import { createContext, useContext } from 'solid-js';
import type { Studio } from './store';

export const StudioContext = createContext<Studio>();

export function useStudio(): Studio {
  const s = useContext(StudioContext);
  if (!s) throw new Error('useStudio outside <StudioContext.Provider>');
  return s;
}
