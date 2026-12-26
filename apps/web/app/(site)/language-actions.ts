"use server";

import { webLanguageOptions } from "@bike-parking/i18n/src/web";
import { cookies } from "next/headers";
import { localeCookie } from "./localization";

export async function selectSiteLanguage(value: string) {
  const option = webLanguageOptions.find(({ code }) => code === value);
  if (!option) return;

  const jar = await cookies();
  jar.set(localeCookie, option.code, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax", httpOnly: true });
}
