import { useCallback, useEffect, useRef, useState } from 'react';

export function useNetworkStatus(onReconnect?: () => void) {
  const [isOffline, setIsOffline] = useState<boolean>(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [isRetrying, setIsRetrying] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const inFlightRef = useRef<boolean>(false);

  useEffect(() => {
    const handleOnline = () => {
      setIsOffline(false);
      setErrorMessage(null);
      onReconnect?.();
    };
    const handleOffline = () => {
      setIsOffline(true);
      setErrorMessage('Check your internet connection and try again.');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [onReconnect]);

  const retry = useCallback(async (): Promise<boolean> => {
    if (inFlightRef.current) return false;
    inFlightRef.current = true;
    setIsRetrying(true);
    setErrorMessage(null);

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5000);

    try {
      const res = await fetch(window.location.origin + '/', {
        method: 'HEAD',
        cache: 'no-store',
        signal: controller.signal,
      });
      if (res.status >= 500) {
        setIsOffline(false);
        setErrorMessage('The server is temporarily unavailable. Please try again.');
        return false;
      }
      setIsOffline(false);
      onReconnect?.();
      return true;
    } catch {
      setIsOffline(true);
      setErrorMessage('Check your internet connection and try again.');
      return false;
    } finally {
      window.clearTimeout(timer);
      inFlightRef.current = false;
      setIsRetrying(false);
    }
  }, [onReconnect]);

  return { isOffline, isRetrying, errorMessage, retry };
}
