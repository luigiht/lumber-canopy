import Link from 'next/link';
import s from './landing.module.css';

/** Every Play button goes to the game itself, at /game. */
export function PlayButton({ className = '', label = 'Play' }: { className?: string; label?: string }) {
  return (
    <Link className={`${s.btn} ${s.primary} ${className}`} href="/game">
      {label}
    </Link>
  );
}
