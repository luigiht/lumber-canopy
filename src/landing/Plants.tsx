"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { useT } from "@/i18n";
import { COUNTS, PLANTS, num } from "./data";
import s from "./landing.module.css";

/** Every houseplant in one row that slides: swipe, scroll, arrow keys, or the Back and Next buttons. */
export function Plants() {
  const t = useT();
  const track = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: false });

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const update = () =>
      setEdges({
        start: el.scrollLeft < 4,
        end: el.scrollLeft + el.clientWidth > el.scrollWidth - 4,
      });
    update();
    el.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      el.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  /** Slides by about a view's worth of whole cards. */
  const slide = (dir: 1 | -1) => {
    const el = track.current;
    const card = el?.querySelector("li");
    if (!el || !card) return;
    const step = card.getBoundingClientRect().width + 14;
    const perView = Math.max(1, Math.floor(el.clientWidth / step));
    el.scrollBy({ left: dir * perView * step, behavior: "smooth" });
  };

  return (
    <section
      className={`${s.section} ${s.alt}`}
      id="plants"
      aria-labelledby="plants-title"
    >
      <div className={s.wrap}>
        <div className={`${s.sectionHead} ${s.sliderHead}`}>
          <div>
            <p className={s.eyebrow}>{t("Plants")}</p>
            <h2 className={s.h2} id="plants-title">
              {t("Every leaf")}
              <span>{t("tells a different story")}</span>
            </h2>
            <p className={s.lead}>
              {t(
                "{plants} houseplants to grow, propagate and show off in {spots} spots around your cabin. Some sprout in a day; some take their time.",
                COUNTS,
              )}
            </p>
          </div>
          <div className={s.carouselButtons}>
            <button
              type="button"
              className={`${s.btn} ${s.small}`}
              onClick={() => slide(-1)}
              disabled={edges.start}
              aria-label={t("Previous plants")}
            >
              ← {t("Back")}
            </button>
            <button
              type="button"
              className={`${s.btn} ${s.small}`}
              onClick={() => slide(1)}
              disabled={edges.end}
              aria-label={t("Next plants")}
            >
              {t("Next")} →
            </button>
          </div>
        </div>
        <div
          ref={track}
          className={s.slider}
          tabIndex={0}
          role="region"
          aria-label={t("Houseplants, scroll sideways for more")}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") {
              e.preventDefault();
              slide(1);
            } else if (e.key === "ArrowLeft") {
              e.preventDefault();
              slide(-1);
            }
          }}
        >
          <ul className={s.plants}>
            {PLANTS.map((p, i) => (
              <li key={p.id} className={`${s.panel} ${s.plant}`}>
                <div className={s.plantImage}>
                  <Image
                    src={`/landing/plants/${p.id}.png`}
                    alt={t("{name} in a pot, as it looks in the game", { name: t(p.name) })}
                    fill
                    sizes="260px"
                    loading="lazy"
                  />
                </div>
                <div className={s.plantHead}>
                  <span className={s.cardNum}>{num(i)}</span>
                  <h3>{t(p.name)}</h3>
                </div>
                <p>{t(p.blurb)}</p>
                <span className={s.tag}>{t(p.tag)}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
