import { SITE_URL } from '@/config/site';
import { SITE_GRAPH, jsonLd, pageMetadata } from '@/config/seo';
import { Header, SkipLink } from '@/landing/Header';
import { Hero } from '@/landing/Hero';
import { Gameplay } from '@/landing/Gameplay';
import { Plants } from '@/landing/Plants';
import { Cabin } from '@/landing/Cabin';
import { Features } from '@/landing/Features';
import { Faq } from '@/landing/Faq';
import { FAQ, languageList } from '@/landing/data';
import { Closing, Footer } from '@/landing/Footer';
import s from '@/landing/landing.module.css';

/** The same search and share information as the game (see config/seo.ts). */
export const metadata = pageMetadata('/');

/** The FAQ as structured data, so search engines and assistants can quote the answers (alongside the site and game). */
const faqLd = {
  '@type': 'FAQPage',
  '@id': `${SITE_URL}/#faq`,
  mainEntity: FAQ.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a.replace('{languages}', languageList('and')) } })),
};

/** The landing page, at the root: what the game is, how it plays, and a way in. Every Play button goes to /game. */
export default function LandingPage() {
  return (
    <div className={s.page}>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd([...SITE_GRAPH, faqLd])} />
      <SkipLink />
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
