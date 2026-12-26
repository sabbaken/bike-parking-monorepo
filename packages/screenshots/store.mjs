import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";

import { languages } from "@bike-parking/i18n";

import { posters, storeCopy } from "./store-copy.mjs";
import { androidFoldable, foldablePosters } from "./android-foldable.mjs";
import { androidTablets } from "./android-tablets.mjs";

const run = promisify(execFile);
const root = fileURLToPath(new URL(".", import.meta.url));
const sources = join(root, "output", "screenshots", "en");
const storeDestination = join(root, "output", "store");
const featureName = "google-play-feature-graphic";
const playIconName = "google-play-app-icon";
const featureGraphic = { width: 1024, height: 500, safeArea: [165, 130, 694, 240] };
const chrome = process.env.SCREENSHOTS_CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const handset = { width: 1206, height: 2622 };
const devices = {
  iphone: { label: "App Store · iPhone", ...handset },
  ipad: { label: "App Store · iPad", width: 2064, height: 2752 },
  android: { label: "Google Play · Android", directory: "Android", ...handset, uploadSize: { width: 1440, height: 2560 } },
  "iphone-duo-outer": { label: "App Store · iPhone Duo · Outer", width: 1398, height: 2034, duo: "outer" },
  "iphone-duo-inner": { label: "App Store · iPhone Duo · Inner", width: 2007, height: 2853, duo: "inner" },
  ...androidFoldable,
  ...Object.fromEntries(Object.entries(androidTablets).map(([device, { label, width, height }]) => [
    device, { label, width, height, tablet: true, uploadSize: { width, height } },
  ])),
};

const placements = {
  header: { width: 3840, height: 1646, safeArea: [1097, 493, 1646, 661] },
  "search-results": { width: 3840, height: 2560, contentArea: [410, 0, 3030, 2560] },
};
const tiktokLayout = { width: 1080, height: 1920 };
const squareSearchName = "search-results-square";
const squareSearchLayout = { width: 1080, height: 1080 };
const brand = "Bike Parking Map";
for (const code of Object.keys(languages)) {
  if (!storeCopy[code]) throw new Error(`Нет текстов для языка ${code} в store-copy.mjs.`);
}

const css = await readFile(join(root, "store.css"), "utf8");
const logoUrl = `data:image/png;base64,${(await readFile(join(root, "assets/app-icon.png"))).toString("base64")}`;
const wordmark = `<span class="brand"><img src="${logoUrl}" alt="">${brand}</span>`;

function document(body, mode, locale = "en") {
  return `<!doctype html>
<html lang="${locale}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${brand} · ${storeCopy[locale].heading}</title>
<style>${css}</style>
</head>
<body class="${mode}">${body}</body>
</html>
`;
}

async function screenshot(body, layout, work, locale) {
  const html = join(work, "poster.html");
  const png = join(work, "poster.png");
  await writeFile(html, document(body, "export", locale));
  await run(chrome, [
    "--headless", "--hide-scrollbars", "--no-first-run", "--force-device-scale-factor=1",
    "--force-color-profile=srgb", `--user-data-dir=${join(work, "chrome")}`,
    `--window-size=${layout.width},${layout.height}`, `--screenshot=${png}`,
    pathToFileURL(html).href,
  ]);
  return png;
}

function creativeArtwork(placement, layout, copy, captureUrl) {
  const [x, y, width, height] = layout.contentArea ?? layout.safeArea;
  const header = placement !== "search-results";
  
  return `<article class="creative creative-${placement === featureName ? "feature" : placement}" style="--safe-x:${x}px;--safe-y:${y}px;--safe-width:${width}px;--safe-height:${height}px">
    <div class="creative-safe">
      <div>
        ${header ? `<p class="creative-brand">${brand}</p>` : wordmark}
        <h1>${header ? copy.header.join("<br>") : copy.headline.join(" ")}</h1>
        ${header ? "" : `<div class="creative-benefits">
          ${copy.search.map(text => `<span>${text}</span>`).join("")}
        </div>`}
      </div>
      ${header ? `<img class="creative-logo" src="${logoUrl}" alt="">
      <script>
        const title = document.querySelector(".creative-safe h1");
        let size = parseFloat(getComputedStyle(title).fontSize);
        while (size > 1 && title.scrollWidth > title.clientWidth) {
          size -= 1;
          title.style.fontSize = size + "px";
        }
      </script>` : `<div class="creative-capture">
        <img src="${captureUrl}" alt="${copy.posters.spot.alt}">
      </div>
      <script>
        const title = document.querySelector(".creative-search-results h1");
        const benefits = document.querySelector(".creative-benefits");
        for (let size = 210; size > 60 && (title.scrollWidth > title.clientWidth || title.offsetHeight > 650); size -= 2) {
          title.style.fontSize = size + "px";
        }
        for (let size = 110; size > 40 && benefits.scrollWidth > benefits.clientWidth; size -= 2) {
          benefits.style.fontSize = size + "px";
        }
      </script>`}
    </div>
  </article>`;
}

function squareSearchArtwork(captureUrl) {
  return `<article class="creative creative-search-results creative-square">
    ${wordmark}
    <div class="creative-capture"><img src="${captureUrl}" alt=""></div>
  </article>`;
}

function tiktokArtwork(copy, image) {
  return `<article class="tiktok-card">
    <span class="brand"><img src="${logoUrl}" alt="">${brand}</span>
    <h1>${copy.headline.join("<br>")}</h1>
    <p class="tiktok-stores">App Store · Google Play</p>
    <img class="tiktok-capture" src="data:image/jpeg;base64,${image.toString("base64")}" alt="${copy.posters.spot.alt}">
  </article>`;
}

async function writeCreative(placement, artwork, layout, folder, work, locale) {
  const png = await screenshot(artwork, layout, work, locale);
  const image = await readFile(png);
  // PNG IHDR color type 2 is RGB: the stores don't accept transparency here.
  if (image.readUInt32BE(16) !== layout.width || image.readUInt32BE(20) !== layout.height || image[25] !== 2) {
    throw new Error(`${placement} (${locale}): ожидается RGB PNG ${layout.width} × ${layout.height}.`);
  }
  await writeFile(join(folder, `${placement}.png`), image);
}

function localeNavigation(locale, href) {
  return Object.entries(languages)
    .map(([code, language]) => code === locale ? language : `<a href="${href(code)}" lang="${code}">${language}</a>`)
    .join(" · ");
}

function creativeGallery(locale, copy) {
  const assets = [
    ["header", copy.headerLabel, placements.header],
    ["search-results", copy.searchLabel, placements["search-results"]],
    [squareSearchName, copy.searchLabel, squareSearchLayout, "jpg"],
    [featureName, "Google Play", featureGraphic],
    ["tiktok-outro", "TikTok", tiktokLayout],
    [playIconName, "Google Play", { width: 512, height: 512 }],
  ];
  const figures = assets.map(([name, label, { width, height }, extension = "png"]) => `<figure>
    <a href="${name}.${extension}"><img src="${name}.${extension}" alt="${label}" width="${width}" height="${height}" loading="lazy"></a>
    <figcaption>${label} · ${width} × ${height}</figcaption>
  </figure>`).join("");
  return document(`<main>
    <header><h1>${wordmark}</h1><p>${copy.creative}</p>
      <p>${localeNavigation(locale, (code) => `../../${code}/creative/index.html`)}</p></header>
    <section class="creative-gallery">${figures}</section>
  </main>`, "preview", locale);
}

async function renderCreatives(work) {
  const iphone = (source) => readCapture("iphone", devices.iphone, { source }).then(({ image }) => image);
  const image = await iphone("02-spot");
  const captureUrl = `data:image/jpeg;base64,${image.toString("base64")}`;
  for (const [locale, copy] of Object.entries(storeCopy)) {
    const folder = join(storeDestination, locale, "creative");
    await mkdir(folder, { recursive: true });
    for (const [placement, layout] of Object.entries({ ...placements, [featureName]: featureGraphic })) {
      await writeCreative(placement, creativeArtwork(placement, layout, copy, captureUrl), layout, folder, work, locale);
    }
    const square = await screenshot(squareSearchArtwork(captureUrl), squareSearchLayout, work, locale);
    await run("sips", ["-s", "format", "jpeg", "-s", "formatOptions", "85", square, "--out", join(folder, `${squareSearchName}.jpg`)]);
    await writeCreative("tiktok-outro", tiktokArtwork(copy, image), tiktokLayout, folder, work, locale);
    await run("sips", ["-z", "512", "512", join(root, "assets/app-icon.png"), "--out", join(folder, `${playIconName}.png`)]);
    await writeFile(join(folder, "index.html"), creativeGallery(locale, copy));
    console.log(folder);
  }
}

function artwork(device, layout, poster, src) {
  const [first, second] = poster.title.split("<br>");
  const wide = layout.width >= layout.height;
  return `<article class="poster ${device} ${poster.theme} ${wide ? "wide" : ""}">
    <div class="copy">
      <h2>${first}<br><span>${second}</span></h2>
      <p>${poster.subtitle}</p>
    </div>
    <figure class="device"><img src="${src}" alt="${poster.alt}"></figure>
  </article>`;
}

async function readCapture(device, layout, poster) {
  const directory = layout.directory ?? device;
  const path = join(sources, directory, `${poster.source}.jpg`);
  const captureCommand = layout.upload ? "google-play-foldable" : layout.duo ? "duo" : device === "android" ? "android-phone" : device;
  const supportsRotation = layout.duo || layout.foldable;
  const image = await readFile(path).catch((error) => {
    if (error.code !== "ENOENT") throw error;
    throw new Error(`Нет исходного снимка ${path}. Запустите pnpm screenshots ${captureCommand}.`);
  });
  let rotated = false;
  if (layout.uploadSize || supportsRotation || layout.upload) {
    const { stdout } = await run("sips", ["-g", "pixelWidth", "-g", "pixelHeight", path]);
    const width = Number(stdout.match(/pixelWidth: (\d+)/)?.[1]);
    const height = Number(stdout.match(/pixelHeight: (\d+)/)?.[1]);
    const native = width === layout.width && height === layout.height;
    rotated = Boolean(supportsRotation && width === layout.height && height === layout.width);
    if (!native && !rotated) {
      const size = `${layout.width} × ${layout.height}`;
      const accepted = supportsRotation ? `${size} или ${layout.height} × ${layout.width}` : size;
      throw new Error(`${path}: нужен снимок ${accepted}. Запустите pnpm screenshots ${captureCommand}.`);
    }
  }
  return { image, rotated };
}

async function renderJpeg(device, layout, poster, image, jpeg, work, locale) {
  const src = `data:image/jpeg;base64,${image.toString("base64")}`;
  const png = await screenshot(artwork(device, layout, poster, src), layout, work, locale);
  await run("sips", ["-s", "format", "jpeg", "-s", "formatOptions", "94", png, "--out", jpeg]);
  if (layout.foldable || layout.uploadSize) {
    const { stdout } = await run("sips", ["-g", "pixelWidth", "-g", "pixelHeight", "-g", "format", jpeg]);
    const file = await readFile(jpeg);
    if (!stdout.includes(`pixelWidth: ${layout.width}\n`) ||
        !stdout.includes(`pixelHeight: ${layout.height}\n`) ||
        !stdout.includes("format: jpeg") || file.length > 8_000_000) {
      throw new Error(`${jpeg}: файл не соответствует требованиям Google Play.`);
    }
  }
}

async function render(device, layout, work, locale, destination) {
  const localized = posters.map((poster) => ({ ...poster, ...storeCopy[locale].posters[poster.theme] }));
  const directory = layout.directory ?? device;
  const folder = join(destination, directory);
  const captures = await Promise.all(localized.map((poster) => readCapture(device, layout, poster)));
  if (captures.some(({ rotated }) => rotated !== captures[0].rotated)) {
    throw new Error(`${directory}: у снимков должна быть одна ориентация.`);
  }
  if (captures[0].rotated) layout = { ...layout, width: layout.height, height: layout.width };
  await mkdir(folder, { recursive: true });
  const exportLayout = { ...layout, ...layout.uploadSize };

  for (const [index, poster] of localized.entries()) {
    const jpeg = join(work, `${poster.name}.jpg`);
    await renderJpeg(device, exportLayout, poster, captures[index].image, jpeg, work, locale);
  }

  for (const poster of localized) {
    const file = `${poster.name}.jpg`;
    await writeFile(join(folder, file), await readFile(join(work, file)));
  }
  const { width, height } = exportLayout;
  return `<section><h2>${layout.label} · ${width} × ${height}</h2>
    <div class="gallery">${localized.map((poster) => {
      const file = `${directory}/${poster.name}.jpg`;
      return `<a href="${file}"><img src="${file}" alt="${poster.alt}" width="${width}" height="${height}" style="display:block;width:100%;height:auto;border-radius:12px"></a>`;
    }).join("")}</div></section>`;
}

async function renderFoldableUpload(variants, work, locale, destination) {
  const foldableDestination = join(destination, "google-play-foldable");
  const renders = [];
  for (const { device, theme, name, captureName, width, height, captureWidth, captureHeight } of variants) {
    if (width * captureHeight !== height * captureWidth) {
      throw new Error(`${name}: пропорции снимка и итогового JPEG должны совпадать.`);
    }
    const poster = { ...posters.find((entry) => entry.theme === theme), ...storeCopy[locale].posters[theme] };
    const layout = { ...devices[device], width, height, upload: true };
    const { image } = await readCapture(device, {
      directory: captureName, width: captureWidth, height: captureHeight, upload: true,
    }, poster);
    const jpeg = join(work, `${name}.jpg`);
    await renderJpeg(device, layout, poster, image, jpeg, work, locale);
    renders.push({ device, name, layout, poster, jpeg });
  }

  await mkdir(foldableDestination, { recursive: true });
  const galleries = [];
  for (const device of new Set(variants.map((variant) => variant.device))) {
    const folder = join(destination, device);
    await mkdir(folder, { recursive: true });
    const images = [];
    for (const { name, layout, poster, jpeg } of renders.filter((entry) => entry.device === device)) {
      const file = `${name}.jpg`;
      const image = await readFile(jpeg);
      await writeFile(join(folder, file), image);
      await writeFile(join(foldableDestination, file), image);
      images.push(`<a href="${device}/${file}"><img src="${device}/${file}" alt="${poster.alt}" width="${layout.width}" height="${layout.height}" style="display:block;width:100%;height:auto;border-radius:12px"></a>`);
    }
    galleries.push(`<section><h2>${devices[device].label}</h2><div class="gallery">${images.join("")}</div></section>`);
  }
  console.log(foldableDestination);
  return galleries;
}

const selected = process.argv.slice(2);
const foldableUpload = "google-play-foldable";
const includeFoldableUpload = selected.length === 0 || selected.includes(foldableUpload);
const groups = {
  duo: Object.keys(devices).filter((device) => devices[device].duo),
  "android-foldable": Object.keys(androidFoldable),
  android: ["android", ...Object.keys(androidFoldable), ...Object.keys(androidTablets)],
  "android-tablets": Object.keys(androidTablets),
  "android-phone": ["android"],
};
const includeCreative = selected.length === 0 || selected.includes("creative");
const targets = selected.length
  ? [...new Set(selected.filter((target) => target !== "creative" && target !== foldableUpload).flatMap((device) => Object.hasOwn(groups, device) ? groups[device] : [device]))]
  : Object.keys(devices);
for (const device of targets) {
  if (!Object.hasOwn(devices, device)) throw new Error(`Unknown target: ${device}. Choose creative, google-play-foldable, iphone, ipad, android, android-phone, android-foldable, android-tablets, tablet-7, tablet-10, duo, or an individual foldable display.`);
}

const work = await mkdtemp(join(tmpdir(), "bike-parking-store-"));
try {
  if (includeCreative) await renderCreatives(work);
  const variants = foldablePosters.filter(({ device }) => includeFoldableUpload || targets.includes(device));
  for (const [locale, copy] of Object.entries(storeCopy)) {
    const destination = join(storeDestination, locale);
    const galleries = variants.length ? await renderFoldableUpload(variants, work, locale, destination) : [];
    for (const device of targets) {
      if (!devices[device].foldable) galleries.push(await render(device, devices[device], work, locale, destination));
    }
    if (galleries.length) {
      const index = join(destination, "index.html");
      const previous = await readFile(index, "utf8").catch((error) => {
        if (error.code !== "ENOENT") throw error;
        return "";
      });
      const updated = new Set([...targets, ...variants.map(({ device }) => device)]
        .map((device) => devices[device].directory ?? device));
      const retained = (previous.match(/<section>[\s\S]*?<\/section>/g) ?? [])
        .filter((section) => !updated.has(section.match(/href="([^/]+)\//)?.[1]));
      await writeFile(index, document(`<main>
        <header><h1>${wordmark}</h1><p>${copy.heading}</p>
          <p>${localeNavigation(locale, (code) => `../${code}/index.html`)}</p>
          <p><a href="creative/index.html">${copy.creative}</a></p></header>
        ${[...retained, ...galleries].join("\n")}
      </main>`, "preview", locale));
      console.log(destination);
    }
  }
} finally {
  await rm(work, { recursive: true, force: true });
}
