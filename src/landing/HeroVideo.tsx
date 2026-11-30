'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import s from './landing.module.css';

/**
 * The hero's background: a timelapse of the cabin being built (recorded from the game). It plays
 * once and rests on its last frame, the finished cabin. With reduced motion, or if the browser won't
 * autoplay, that last frame is shown as a still instead.
 */
export function HeroVideo() {
  const video = useRef<HTMLVideoElement>(null);
  const [still, setStill] = useState(false);

  useEffect(() => {
    const v = video.current;
    if (!v) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setStill(true);
      return;
    }
    // Muted (and set here, since React doesn't render the attribute), so browsers allow autoplay.
    v.muted = true;
    v.play().catch(() => setStill(true));
  }, []);

  if (still)
    return <Image className={s.heroImage} src="/landing/hero-end.jpg" alt="" fill priority sizes="100vw" />;

  return (
    <video
      ref={video}
      className={`${s.heroImage} ${s.heroVideo}`}
      poster="/landing/hero-start.jpg"
      muted
      playsInline
      preload="auto"
      aria-hidden="true"
      tabIndex={-1}
    >
      <source src="/landing/hero-timelapse.mp4" type="video/mp4" />
    </video>
  );
}
