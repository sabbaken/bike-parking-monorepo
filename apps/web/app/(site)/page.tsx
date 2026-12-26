import type { WebTranslation } from "@bike-parking/i18n/src/web";
import Image from "next/image";
import { getSiteTranslation } from "./localization";
import logo from "./logo.png";
import { ScreenshotGallery } from "./screenshot-gallery";
import "./screenshot-gallery.css";

// The store badges stay disabled until the links are set.
const appStoreUrl: string = "";
const googlePlayUrl: string = "";

function StoreBadges({ t }: { t: WebTranslation["home"] }) {
  const badges = [
    { url: appStoreUrl, image: <Image src="/store-badges/app-store.svg" alt={t.appStore} width={120} height={40} /> },
    { url: googlePlayUrl, image: <Image src="/store-badges/google-play.png" alt={t.googlePlay} width={564} height={168} unoptimized /> },
  ];

  return (
    <div className="store-badges">
      {badges.map(({ url, image }, index) => url
        ? <a key={index} href={url}>{image}</a>
        : <button key={index} type="button" disabled>{image}</button>)}
    </div>
  );
}

export default async function Home() {
  const { t: { home: t, screenshots } } = await getSiteTranslation();

  return <main className="frame">
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero-copy">
        <h1 id="hero-title">{t.headline}</h1>
        <p>{t.description}</p>
        <StoreBadges t={t} />
      </div>
      <figure className="preview" aria-label={t.previewLabel}>
        <div className="preview-map">
          <Image src={logo} width={56} height={56} alt="" />
        </div>
        <div className="preview-top"><strong>{t.previewSpot}</strong><span>{t.previewDistance}</span></div>
        <p>{t.previewSource}</p>
        <div className="preview-route">{t.previewRoute}</div>
      </figure>
    </section>
    <section className="practice">
      <h2>{t.stepsHeading}</h2>
      <ol>{t.steps.map(({ title, details }) =>
        <li key={title}><h3>{title}</h3><p>{details}</p></li>)}</ol>
    </section>
    <section className="screenshots" aria-labelledby="screenshots-title">
      <h2 id="screenshots-title">{screenshots.title}</h2>
      <ScreenshotGallery
        labels={screenshots}
        // Placeholders: replace the files in public/screenshots and keep the names.
        screenshots={[
          { src: "/screenshots/01-map.png", caption: screenshots.map },
          { src: "/screenshots/02-spot.png", caption: screenshots.spot },
          { src: "/screenshots/03-add.png", caption: screenshots.add },
        ].map((screenshot) => ({ ...screenshot, width: 1206, height: 2622 }))}
      />
    </section>
    <section className="download" aria-labelledby="download-title">
      <div>
        <h2 id="download-title">{t.downloadHeading}</h2>
        <p>{appStoreUrl || googlePlayUrl ? t.downloadDescription : t.comingSoon}</p>
      </div>
      <StoreBadges t={t} />
    </section>
  </main>;
}
