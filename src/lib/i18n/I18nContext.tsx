"use client";

import React, { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { en, TranslationKey } from "./en";
import { fil } from "./fil";

export type Locale = "en" | "fil";

interface I18nContextType {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  toggleLocale: () => void;
  t: (key: TranslationKey) => string;
}

export function translate(key: TranslationKey, locale: Locale = "en"): string {
  const dictionary = locale === "fil" ? fil : en;
  return dictionary[key] || en[key] || String(key);
}

const I18nContext = createContext<I18nContextType>({
  locale: "en",
  setLocale: () => {},
  toggleLocale: () => {},
  t: (key: TranslationKey) => en[key] || String(key),
});

const STORAGE_KEY = "cxvre_locale";

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("en");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY) as Locale | null;
      if (saved === "en" || saved === "fil") {
        setLocaleState(saved);
      }
    } catch {
      // localStorage unavailable
    }
  }, []);

  const setLocale = (newLocale: Locale) => {
    setLocaleState(newLocale);
    try {
      localStorage.setItem(STORAGE_KEY, newLocale);
      document.documentElement.lang = newLocale;
    } catch {
      // localStorage unavailable
    }
  };

  const toggleLocale = () => {
    setLocale(locale === "en" ? "fil" : "en");
  };

  const t = (key: TranslationKey): string => {
    return translate(key, locale);
  };

  return (
    <I18nContext.Provider value={{ locale, setLocale, toggleLocale, t }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}

