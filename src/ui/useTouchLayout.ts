'use client';

import { useEffect, useState } from 'react';

/** Phones and touch screens (no keyboard). Matches the media query that hides key hints in ui.module.css. */
export const TOUCH_QUERY = '(max-width: 900px), (hover: none) and (pointer: coarse)';

/** True on phones and touch screens, so help text can talk about taps instead of keys. */
export function useTouchLayout() {
  const [touch, setTouch] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(TOUCH_QUERY);
    const update = () => setTouch(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  return touch;
}
