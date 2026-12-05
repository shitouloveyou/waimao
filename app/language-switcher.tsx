"use client";
import { ChevronDown } from "lucide-react";
import { usePathname } from "next/navigation";
import { isLocale, languages } from "@/lib/languages";
import { useLanguage } from "./translation-context";

export default function LanguageSwitcher({ inline = false }: { inline?: boolean }) {
  const pathname = usePathname();
  const { language, setLanguage } = useLanguage();
  const isHome = pathname === "/" || languages.some(item => pathname === `/${item.code}`);
  if (pathname.startsWith("/admin") || (!inline && isHome)) return null;
  const label = { en: "Select language", fr: "Choisir la langue", de: "Sprache auswählen", es: "Seleccionar idioma" }[language];
  return <div className={inline ? "language-inline" : "language-bar language-compact"}>
    <div className="language-select-wrap">
      <select aria-label={label} value={language} onChange={event => {
        const value = event.target.value;
        if (value === "en" || isLocale(value)) setLanguage(value);
      }}>
        {languages.map(item => <option key={item.code} value={item.code} lang={item.code}>{item.name}</option>)}
      </select>
      <ChevronDown size={16} aria-hidden="true"/>
    </div>
  </div>;
}
