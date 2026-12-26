import { webLanguageOptions } from "@bike-parking/i18n/src/web";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { LanguageCombobox } from "./language-combobox";
import { getSiteTranslation } from "./localization";
import logo from "./logo.png";
import "./site.css";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getSiteTranslation();
  return {
    title: { default: t.layout.title, template: `%s | ${t.brand}` },
    description: t.layout.description,
    icons: { icon: "/favicon.png", apple: "/apple-touch-icon.png" },
  };
}

function Brand({ name }: { name: string }) {
  return <Link href="/" className="brand"><Image className="mark" src={logo} width={32} height={32} alt="" />{name}</Link>;
}

export default async function SiteLayout({ children }: { children: ReactNode }) {
  const { locale, t } = await getSiteTranslation();

  return <html lang={locale}><body>
    <header className="frame masthead">
      <Brand name={t.brand} />
      <nav className="site-nav" aria-label={t.layout.mainNav}>
        <Link href="/contacts">{t.layout.support}</Link>
        <LanguageCombobox
          locale={locale}
          options={webLanguageOptions}
          label={t.language.change}
          searchLabel={t.language.search}
          emptyText={t.language.empty}
        />
      </nav>
    </header>
    {children}
    <footer className="frame footer">
      <Brand name={t.brand} />
      <nav aria-label={t.layout.footerNav}>
        <Link href="/contacts">{t.contact.title}</Link>
        <Link href="/privacy">{t.privacy.title}</Link>
        <Link href="/terms">{t.terms.title}</Link>
      </nav>
    </footer>
  </body></html>;
}
