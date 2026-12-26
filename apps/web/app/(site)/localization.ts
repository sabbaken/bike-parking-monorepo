import { getWebTranslation } from "@bike-parking/i18n/src/web";
import { cookies, headers } from "next/headers";
import { cache } from "react";

export const localeCookie = "site-locale";

export const getSiteTranslation = cache(async () => {
  const chosen = (await cookies()).get(localeCookie)?.value;
  // Browsers list the languages in the order of preference.
  const accepted = (await headers()).get("accept-language")?.split(",").map((item) => item.split(";")[0]) ?? [];
  return getWebTranslation(chosen ? [chosen, ...accepted] : accepted);
});
