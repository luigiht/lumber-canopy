'use client';

import Link from 'next/link';
import { useT } from '@/i18n';
import s from './landing.module.css';

/** Every Play button goes to the game itself, at /game. The label is English text, translated here. */
export function PlayButton({ className = '', label = 'Play' }: { className?: string; label?: string }) {
  const t = useT();
  return (
    <Link className={`${s.btn} ${s.primary} ${className}`} href="/game">
      {t(label)}
    </Link>
  );
}
