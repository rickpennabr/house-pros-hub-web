'use client';

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { useLocalStorage } from '@/hooks/useLocalStorage';

export type DirectoryView = 'card' | 'list';

interface DirectoryChromeValue {
  view: DirectoryView;
  setView: (view: DirectoryView) => void;
  addOpen: boolean;
  setAddOpen: (open: boolean) => void;
  jobCamOpen: boolean;
  setJobCamOpen: (open: boolean) => void;
}

const DirectoryChromeContext = createContext<DirectoryChromeValue | null>(null);

/**
 * Directory bar state lives with the shell, not the business list page.
 * The page only reads it, so the bar can paint before the directory request finishes.
 */
export function DirectoryChromeProvider({ children }: { children: ReactNode }) {
  const [savedView, setSavedView] = useLocalStorage<string>('businessListView', 'card');
  const view: DirectoryView = savedView === 'list' ? 'list' : 'card';
  const setView = useCallback((next: DirectoryView) => setSavedView(next), [setSavedView]);
  const [addOpen, setAddOpenState] = useState(false);
  const [jobCamOpen, setJobCamOpenState] = useState(false);
  const setAddOpen = useCallback((open: boolean) => setAddOpenState(open), []);
  const setJobCamOpen = useCallback((open: boolean) => setJobCamOpenState(open), []);

  const value = useMemo(
    () => ({ view, setView, addOpen, setAddOpen, jobCamOpen, setJobCamOpen }),
    [view, setView, addOpen, setAddOpen, jobCamOpen, setJobCamOpen]
  );

  return <DirectoryChromeContext.Provider value={value}>{children}</DirectoryChromeContext.Provider>;
}

export function useDirectoryChrome(): DirectoryChromeValue {
  const value = useContext(DirectoryChromeContext);
  if (!value) throw new Error('useDirectoryChrome must be used within DirectoryChromeProvider');
  return value;
}
