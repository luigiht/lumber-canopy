'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { useT } from '@/i18n';
import { NAV } from './data';
import { PlayButton } from './PlayButton';
import s from './landing.module.css';

/** The first thing a keyboard reaches: jumps past the header to the page's content. */
export function SkipLink() {
  const t = useT();
  return (
    <a className={`${s.btn} ${s.small} ${s.skip}`} href="#content">
      {t('Skip to content')}
    </a>
  );
}

/**
 * Floats over the hero, transparent and tall; once the page scrolls it settles into a shorter wood
 * panel like the game's HUD. On phones the section links fold into a menu button.
 */
export function Header() {
  const t = useT();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const header = useRef<HTMLElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // The menu closes on Escape, on a tap outside it, and when the screen grows past the phone layout.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    const onDown = (e: PointerEvent) => !header.current?.contains(e.target as Node) && setOpen(false);
    const wide = window.matchMedia('(min-width: 760px)');
    const onWide = () => wide.matches && setOpen(false);
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    wide.addEventListener('change', onWide);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown);
      wide.removeEventListener('change', onWide);
    };
  }, [open]);

  return (
    <header ref={header} className={`${s.header} ${scrolled || open ? s.scrolled : ''}`}>
      <div className={`${s.wrap} ${s.headerInner}`}>
        <a className={s.brand} href="#top" aria-label={t('Lumber & Canopy, back to top')}>
          <Image src="/brand/logo-parchment.svg" alt="Lumber & Canopy" width={702} height={327} priority />
        </a>
        <nav className={s.nav} aria-label={t('Sections')}>
          {NAV.map((n) => (
            <a key={n.href} href={n.href}>
              {t(n.label)}
            </a>
          ))}
        </nav>
        <PlayButton className={`${s.small} ${s.headerPlay}`} />
        <button
          type="button"
          className={`${s.btn} ${s.small} ${s.burger}`}
          aria-expanded={open}
          aria-controls="mobile-menu"
          aria-label={open ? t('Close menu') : t('Open menu')}
          onClick={() => setOpen(!open)}
        >
          <span className={`${s.burgerIcon} ${open ? s.burgerOpen : ''}`} aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
        </button>
      </div>
      {open && (
        <nav id="mobile-menu" className={`${s.wrap} ${s.panel} ${s.menu}`} aria-label={t('Sections')}>
          {NAV.map((n) => (
            <a key={n.href} href={n.href} onClick={() => setOpen(false)}>
              {t(n.label)}
            </a>
          ))}
        </nav>
      )}
    </header>
  );
}
