import Game from '@/game/Game';
import { SITE } from '@/config/site';
import { SITE_GRAPH, jsonLd, pageMetadata } from '@/config/seo';

export const metadata = pageMetadata('/game');

/** The game itself. The landing page at / introduces it; every Play button leads here. */
export default function GamePage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(SITE_GRAPH)} />
      {/* A plain description of the game for screen readers, search engines and AI assistants. */}
      <section className="visually-hidden" aria-labelledby="about-game">
        <h1 id="about-game">{SITE.name}</h1>
        <p>{SITE.description}</p>
        <p>{SITE.about}</p>
        <h2>Features</h2>
        <ul>
          {SITE.features.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      </section>
      <Game />
    </>
  );
}
