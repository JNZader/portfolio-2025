'use client';

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

type AnnouncerContextType = {
  announce: (message: string, priority?: 'polite' | 'assertive') => void;
};

const AnnouncerContext = createContext<AnnouncerContextType | null>(null);

export function AnnouncerProvider({ children }: Readonly<{ children: ReactNode }>) {
  const [politeMessage, setPoliteMessage] = useState('');
  const [assertiveMessage, setAssertiveMessage] = useState('');
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  const announce = useCallback((msg: string, prio: 'polite' | 'assertive' = 'polite') => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }
    // Reset both regions so identical consecutive messages still fire reliably
    if (prio === 'assertive') {
      setAssertiveMessage('');
    } else {
      setPoliteMessage('');
    }
    timeoutRef.current = setTimeout(() => {
      if (prio === 'assertive') {
        setAssertiveMessage(msg);
      } else {
        setPoliteMessage(msg);
      }
    }, 100);
  }, []);

  const contextValue = useMemo(() => ({ announce }), [announce]);

  return (
    <AnnouncerContext.Provider value={contextValue}>
      {children}
      {/* Dual stable live regions so polite/assertive never flip dynamically on one node */}
      <output aria-live="polite" aria-atomic="true" className="sr-only">
        {politeMessage}
      </output>
      <div role="alert" aria-live="assertive" aria-atomic="true" className="sr-only">
        {assertiveMessage}
      </div>
    </AnnouncerContext.Provider>
  );
}

export function useAnnouncer() {
  const context = useContext(AnnouncerContext);
  if (!context) {
    throw new Error('useAnnouncer must be used within AnnouncerProvider');
  }
  return context;
}
