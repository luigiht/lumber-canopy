import type { Metadata } from 'next';
import { PAGE_TITLE, SITE, SITE_URL } from './site';

/*
 * Search (SEO) and AI-assistant (GEO) information shared by the landing page (/) and the game
 * (/game), so both describe the game in exactly the same words, with the same share images.
 * Favicons and the web app manifest come from app/ (icon.png, favicon.ico, apple-icon.png,
 * manifest.ts) and apply to every page.
 */

/**
 * A page's metadata. Share cards are spelled out in full, because a page's openGraph and twitter
 * replace the layout's rather than merging with them.
 */
export function pageMetadata(path: '/' | '/game'): Metadata {
  return {
    title: { absolute: PAGE_TITLE },
    description: SITE.description,
    keywords: [...SITE.keywords],
    alternates: { canonical: path },
    openGraph: {
      type: 'website',
      url: path,
      siteName: SITE.name,
      title: PAGE_TITLE,
      description: SITE.description,
      locale: SITE.locale,
      images: [{ url: '/opengraph-image.jpg', width: 1200, height: 630, alt: SITE.shareImageAlt }],
    },
    twitter: {
      card: 'summary_large_image',
      title: PAGE_TITLE,
      description: SITE.description,
      images: [{ url: '/twitter-image.jpg', alt: SITE.shareImageAlt }],
    },
  };
}

/** Structured data for the site and the game, so search engines and AI assistants describe it accurately. */
export const SITE_GRAPH = [
  {
    '@type': 'WebSite',
    '@id': `${SITE_URL}/#website`,
    url: SITE_URL,
    name: SITE.name,
    description: SITE.description,
    inLanguage: SITE.language,
  },
  {
    '@type': 'VideoGame',
    '@id': `${SITE_URL}/#game`,
    name: SITE.name,
    url: `${SITE_URL}/game`,
    description: SITE.about,
    abstract: SITE.description,
    image: `${SITE_URL}/opengraph-image.jpg`,
    screenshot: `${SITE_URL}/brand/background-intro.png`,
    genre: SITE.genres,
    keywords: SITE.keywords.join(', '),
    featureList: SITE.features,
    gamePlatform: ['Web browser', 'Desktop', 'Mobile'],
    applicationCategory: 'GameApplication',
    operatingSystem: 'Any (runs in a modern web browser)',
    playMode: 'SinglePlayer',
    numberOfPlayers: { '@type': 'QuantitativeValue', value: 1 },
    inLanguage: SITE.language,
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD', availability: 'https://schema.org/InStock' },
    isPartOf: { '@id': `${SITE_URL}/#website` },
  },
];

/** A JSON-LD graph as the inner HTML of a <script type="application/ld+json">, safe to inline. */
export function jsonLd(graph: object[]) {
  return { __html: JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c') };
}
