import { createContext, useContext, useEffect, useState } from "react";
import { messages } from "./messages";

const Language = createContext(null);
const preference = "portfolio-language";
const translate = language => key => messages[key]?.[language === "en" ? 1 : 0] ?? key;
const translations = { ru: translate("ru"), en: translate("en") };

export function LanguageProvider({ children }) {
  const [language, setLanguage] = useState(() => {
    try { return localStorage.getItem(preference) === "en" ? "en" : "ru"; }
    catch { return "ru"; }
  });
  const t = translations[language];
  useEffect(() => {
    document.documentElement.lang = language;
    document.title = location.pathname === "/magic" ? t("gameName") + " | Magic" : t("pageTitle");
    document.querySelector('meta[name="description"]').content = t("pageDescription");
    try { localStorage.setItem(preference, language); } catch {}
  }, [language, t]);
  function toggleLanguage() { setLanguage(current => current === "ru" ? "en" : "ru"); }
  return <Language.Provider value={{ language, t, toggleLanguage }}>{children}</Language.Provider>;
}

export function useLanguage() { return useContext(Language); }
