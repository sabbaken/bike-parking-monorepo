import { getWebTranslation } from "@bike-parking/i18n/src/web";
import { cookies } from "next/headers";
import { cache } from "react";

export const localeCookie = "site-locale";

export const getSiteTranslation = cache(async () => {
  const jar = await cookies();
  return getWebTranslation(jar.get(localeCookie)?.value);
});
