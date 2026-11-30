import Image from 'next/image';
import Link from 'next/link';
import { NAV } from './data';
import { PlayButton } from './PlayButton';
import s from './landing.module.css';

/** The last call to play, then the footer. */
export function Closing() {
  return (
    <section className={s.section} aria-labelledby="closing-title">
      <div className={s.wrap}>
        <div className={`${s.panel} ${s.closing}`}>
          <h2 className={s.h2} id="closing-title">
            The valley is waiting
            <span>bring nothing but time</span>
          </h2>
          <p className={s.lead}>A taxi drops you by the river with two pots, a few cuttings and a handful of seeds. The rest is up to you.</p>
          <div className={s.ctas}>
            <PlayButton label="Play now" />
          </div>
        </div>
      </div>
    </section>
  );
}

export function Footer() {
  return (
    <footer className={s.footer}>
      <div className={`${s.wrap} ${s.footerInner}`}>
        <a className={s.brand} href="#top" aria-label="Lumber & Canopy, back to top">
          <Image src="/brand/logo-parchment.svg" alt="Lumber & Canopy" width={702} height={327} />
        </a>
        <nav className={s.footerNav} aria-label="Footer">
          {NAV.map((n) => (
            <a key={n.href} href={n.href}>
              {n.label}
            </a>
          ))}
        </nav>
        <p className={s.footerMeta}>
          <span>© {new Date().getFullYear()} Lumber &amp; Canopy</span>
          <span aria-hidden="true">·</span>
          <Link href="/privacy">Privacy</Link>
          <span aria-hidden="true">·</span>
          <Link href="/game">Play</Link>
        </p>
      </div>
    </footer>
  );
}
