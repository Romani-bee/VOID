import { useRef, useCallback } from 'react';

export const useOverlay = () => {
  const overlayOpenedAt = useRef(0);

  const onOpenOverlay = useCallback(() => {
    overlayOpenedAt.current = Date.now();
  }, []);

  const closeIfSafe = useCallback((close, e) => {
    if (e.target !== e.currentTarget) return;
    if (Date.now() - overlayOpenedAt.current < 250) return;
    close();
  }, []);

  return { onOpenOverlay, closeIfSafe, overlayOpenedAt };
};
