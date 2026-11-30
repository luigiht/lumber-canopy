import type { Metadata } from 'next';
import { SITE, SITE_URL } from '@/config/site';
import { Header } from '@/landing/Header';
import { Hero } from '@/landing/Hero';
import { Gameplay } from '@/landing/Gameplay';
import { Plants } from '@/landing/Plants';
import { Cabin } from '@/landing/Cabin';
import { Features } from '@/landing/Features';
import { Faq, FAQ } from '@/landing/Faq';
import { Closing, Footer } from '@/landing/Footer';
import s from '@/landing/landing.module.css';

const title = `${SITE.name}: a cozy cabin and houseplant game`;
const description =
  'Lumber & Canopy is a free, cozy game you play in your browser. Build a cabin in a misty forest valley from reclaimed materials, fill it with houseplants, propagate them to earn upgrades, and befriend a river otter, all without cutting a single tree.';
const imageAlt =
  'Lumber & Canopy: a log cabin with a porch and smoking chimney beside a forest river and wooden bridge, with the game’s title.';

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  keywords: SITE.keywords.filter((k) => !/voxel/i.test(k)),
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website',
    url: '/',
    siteName: SITE.name,
    title,
    description,
    locale: SITE.locale,
    images: [{ url: '/landing/og.png', width: 1200, height: 630, alt: imageAlt }],
  },
  twitter: { card: 'summary_large_image', title, description, images: ['/landing/og.png'] },
};

/** The FAQ as structured data, so search engines and assistants can quote the answers. */
const faqLd = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  '@id': `${SITE_URL}/#faq`,
  mainEntity: FAQ.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
};

/** The landing page, at the root: what the game is, how it plays, and a way in. Every Play button goes to /game. */
export default function LandingPage() {
  return (
    <div className={s.page}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd).replace(/</g, '\\u003c') }} />
      <a className={`${s.btn} ${s.small} ${s.skip}`} href="#content">
        Skip to content
      </a>
      <Header />
      <main id="content">
        <Hero />
        <Gameplay />
        <Plants />
        <Cabin />
        <Features />
        <Faq />
        <Closing />
      </main>
      <Footer />
    </div>
  );
}
