'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, ReactNode } from 'react';
import { Lang, messages, MessageKey } from '@/i18n/messages';

interface LangCtx {
  lang: Lang;
  dir: 'rtl' | 'ltr';
  setLang: (l: Lang) => void;
  toggle: () => void;
  t: (key: MessageKey, vars?: Record<string, string | number>) => string;
  /** Translate a backend error code; falls back to the server's English message for unknown codes. */
  tErr: (code: string, fallback: string) => string;
}

const Ctx = createContext<LangCtx | null>(null);
const COOKIE = 'sf_lang';

/** Arabic is the default. Choice is saved in localStorage and a cookie (so the server can render the right direction). */
export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>('ar');

  useEffect(() => {
    const saved = (localStorage.getItem('sf_lang') as Lang | null) ?? 'ar';
    setLangState(saved === 'en' ? 'en' : 'ar');
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    localStorage.setItem('sf_lang', l);
    document.cookie = `${COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`;
  }, []);

  const t = useCallback(
    (key: MessageKey, vars?: Record<string, string | number>) => {
      let s: string = messages[lang][key] ?? messages.en[key] ?? key;
      if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
      return s;
    },
    [lang],
  );

  const tErr = useCallback(
    (code: string, fallback: string) => {
      const key = `errors.${code}` as MessageKey;
      return key in messages[lang] ? messages[lang][key] : fallback;
    },
    [lang],
  );

  const value = useMemo<LangCtx>(
    () => ({ lang, dir: lang === 'ar' ? 'rtl' : 'ltr', setLang, toggle: () => setLang(lang === 'ar' ? 'en' : 'ar'), t, tErr }),
    [lang, setLang, t, tErr],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useLang(): LangCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error('useLang must be used inside LangProvider');
  return v;
}
