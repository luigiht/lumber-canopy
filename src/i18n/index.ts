import { create } from 'zustand';
import { ES } from './es';
import { IT } from './it';

/*
 * Translations. Text is written in English in the code and wrapped in t(); the Spanish and Italian
 * dictionaries are keyed by that English text, so anything missing simply shows in English.
 * Placeholders such as {name} are filled from the second argument.
 */

export type Lang = 'en' | 'es' | 'it';

export const LANGUAGES: { id: Lang; label: string }[] = [
  { id: 'en', label: 'English' },
  { id: 'es', label: 'Español' },
  { id: 'it', label: 'Italiano' },
];

const DICTS: Record<Lang, Record<string, string>> = { en: {}, es: ES, it: IT };
const KEY = 'lc.lang';

const isLang = (v: unknown): v is Lang => v === 'en' || v === 'es' || v === 'it';

export const useLang = create<{ lang: Lang }>(() => ({ lang: 'en' }));

/** The saved choice, or the browser's language when it's Spanish or Italian, else English. */
export function loadLang() {
  let lang: Lang = 'en';
  try {
    const saved = localStorage.getItem(KEY);
    if (isLang(saved)) lang = saved;
    else {
      const nav = navigator.language.slice(0, 2);
      if (isLang(nav)) lang = nav;
    }
  } catch {
    // Storage blocked: English.
  }
  applyLang(lang);
}

export function setLang(lang: Lang) {
  try {
    localStorage.setItem(KEY, lang);
  } catch {
    // Not saved; still used for this visit.
  }
  applyLang(lang);
}

function applyLang(lang: Lang) {
  useLang.setState({ lang });
  document.documentElement.lang = lang;
}

export type Vars = Record<string, string | number>;

/** Translates English text into the current language, filling {placeholders} from `vars`. */
export function t(text: string, vars?: Vars): string {
  const s = DICTS[useLang.getState().lang][text] ?? text;
  return vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : s;
}

/** For components: re-renders when the language changes and returns t. */
export function useT() {
  useLang((s) => s.lang);
  return t;
}
