import { getSiteTranslation } from "../localization";

const supportEmail = "DoubleSubs7628@gmail.com";

export async function generateMetadata() {
  const { t } = await getSiteTranslation();
  return { title: t.contact.title };
}

export default async function Contacts() {
  const { t } = await getSiteTranslation();
  return <main className="frame text-page">
    <h1>{t.contact.title}</h1>
    <p>{t.contact.description}</p>
    <a href={`mailto:${supportEmail}`}>{supportEmail}</a>
  </main>;
}
