import { execFile, spawn } from "node:child_process";
import { mkdir, mkdtemp, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { once } from "node:events";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { parseEnv, promisify } from "node:util";
import { androidFoldable, foldablePosters } from "./android-foldable.mjs";
import { androidTablets } from "./android-tablets.mjs";
import { draftPhotos, fixturePort, startFixture, userLocation } from "./fixture.mjs";
import { appId, scenes } from "./scenes.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const mobile = join(root, "apps/mobile");
const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || join(homedir(), "Library/Android/sdk");
const adb = join(sdk, "platform-tools/adb");
const emulator = join(sdk, "emulator/emulator");
const maestro = process.env.SCREENSHOTS_MAESTRO || (existsSync(join(homedir(), ".maestro/bin/maestro"))
  ? join(homedir(), ".maestro/bin/maestro") : "maestro");
const localHub = fileURLToPath(new URL("./tmp/bin/devicehubctl", import.meta.url));
const hub = process.env.SCREENSHOTS_DEVICEHUBCTL || (existsSync(localHub) ? localHub : "devicehubctl");
const cleanup = [];
const mobileAndroid = join(mobile, "android");
const launchArguments = { AppleLanguages: "(en)", AppleLocale: "en_US" };
const exec = promisify(execFile);

async function read(command, args) {
  const { stdout } = await exec(command, args, { timeout: 60_000 });
  return stdout.trim();
}

function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: "inherit", ...options });
    child.once("error", reject);
    child.once("exit", (code, signal) => {
      if (code === 0) resolve();
      else reject(new Error(`${command} ${args.join(" ")}: ${signal ?? code}`));
    });
  });
}

function background(command, args, options) {
  const child = spawn(command, args, { ...options, detached: true, stdio: ["ignore", "inherit", "inherit"] });
  child.on("error", (error) => console.error(error.message));
  cleanup.push(() => {
    if (!child.pid || child.exitCode !== null || child.signalCode !== null) return;
    process.kill(-child.pid, "SIGTERM");
    // The next device may use the same emulator.
    return Promise.race([once(child, "exit"), delay(30_000)]);
  });
  return child;
}

async function waitFor(check, message, timeout = 120_000) {
  const end = Date.now() + timeout;
  let lastError;
  while (Date.now() < end) {
    try {
      const result = await check();
      if (result) return result;
    } catch (error) {
      lastError = error;
    }
    await delay(1_000);
  }
  throw new Error(message, { cause: lastError });
}

const sim = (args) => read("xcrun", ["simctl", ...args]);
const expo = (args, env) => run("pnpm", ["exec", "expo", ...args], { cwd: mobile, env });

function commandAvailable(command) {
  const paths = command.includes("/") ? [command] : (process.env.PATH ?? "").split(":").map((dir) => join(dir, command));
  if (!paths.some(existsSync)) throw new Error(`Команда ${command} не найдена. См. packages/screenshots/README.md`);
}

// One simulator per model is shared by all projects and by development, so the script never creates its own.
async function findSimulator({ deviceTypes }) {
  const { devices, devicetypes } = JSON.parse(await sim(["list", "-j"]));
  const available = Object.values(devices).flat().filter(({ isAvailable }) => isAvailable);
  for (const type of deviceTypes) {
    const identifier = devicetypes.find(({ name }) => name === type)?.identifier;
    const matching = available.filter(({ deviceTypeIdentifier }) => deviceTypeIdentifier === identifier);
    const device = matching.find(({ state }) => state === "Booted") ?? matching[0];
    if (!device) continue;
    console.log(`Используем симулятор ${device.name} (${device.udid})`);
    return device;
  }
  throw new Error(`Нет подходящего симулятора. Добавьте в Xcode ${deviceTypes[0]}.`);
}

async function prepareIOS(target) {
  const { udid: id, state } = await findSimulator(target);
  if (state === "Shutdown") cleanup.push(() => sim(["shutdown", id]));
  await run("xcrun", ["simctl", "bootstatus", id, "-b"]);
  const appearance = await sim(["ui", id, "appearance"]);
  if (appearance === "dark") cleanup.push(() => sim(["ui", id, "appearance", appearance]));
  await sim(["ui", id, "appearance", "light"]);
  await sim(["status_bar", id, "override", "--time", "9:41", "--dataNetwork", "wifi",
    "--wifiMode", "active", "--wifiBars", "3", "--cellularMode", "active",
    "--cellularBars", "4", "--batteryState", "discharging", "--batteryLevel", "100"]);
  cleanup.push(() => sim(["status_bar", id, "clear"]));
  await sim(["location", id, "set", `${userLocation.latitude},${userLocation.longitude}`]);
  cleanup.push(() => sim(["location", id, "clear"]));
  cleanup.push(() => sim(["terminate", id, appId]).catch(() => {}));
  return id;
}

async function prepareAndroid({ model: name, sizes, density, foldable, displaySize, physicalSizes = sizes }) {
  async function findAVD() {
    const list = await read(adb, ["devices"]);
    for (const [, serial] of list.matchAll(/^(emulator-\d+)\s+device$/gm)) {
      const reportedName = (await read(adb, ["-s", serial, "emu", "avd", "name"])).split(/\r?\n/)[0];
      if (reportedName === name) return serial;
    }
  }

  if (await findAVD()) throw new Error(`Закройте ${name} перед съёмкой. Скрипт запускает выделенный эмулятор сам.`);
  background(emulator, ["-avd", name, "-no-snapshot", ...(foldable ? [] : ["-skin", sizes[0]])]);
  const serial = await waitFor(findAVD, `Не удалось подключиться к ${name}.`);
  const device = (args) => read(adb, ["-s", serial, ...args]);
  await waitFor(async () => await device(["shell", "getprop", "sys.boot_completed"]) === "1",
    `Не удалось дождаться загрузки ${name}.`);
  if (!foldable) await device(["shell", "wm", "size", sizes[0]]);
  if (density) await device(["shell", "wm", "density", String(density)]);
  await device(["shell", "cmd", "uimode", "night", "no"]);
  await device(["shell", "input", "keyevent", "82"]);
  if (foldable) {
    const command = foldable === "inner" ? "unfold" : "fold";
    const response = await device(["emu", command]);
    if (/^KO:/m.test(response)) throw new Error(`${name}: ${response}`);
    await device(["shell", "input", "keyevent", "82"]);
    await waitFor(async () => {
      const size = await device(["shell", "wm", "size"]);
      return physicalSizes.includes(size.match(/^Physical size: (\d+x\d+)$/m)?.[1]);
    }, `${name}: дисплей ${foldable} не переключился на ${physicalSizes.join(" или ")}. Проверьте профиль Pixel Fold.`, 30_000);
  }
  if (foldable) await device(["shell", "wm", "size", displaySize ?? "reset"]);
  if (displaySize) {
    cleanup.push(() => device(["shell", "wm", "size", "reset"]));
  }
  if (foldable) {
    await device(["shell", "input", "keyevent", "KEYCODE_WAKEUP"]);
    await device(["shell", "wm", "dismiss-keyguard"]);
  }
  await device(["shell", "settings", "put", "global", "sysui_demo_allowed", "1"]);
  const demo = (command, extras) => device(["shell", "am", "broadcast",
    "-a", "com.android.systemui.demo", "--es", "command", command, ...extras]);
  await demo("clock", ["--es", "hhmm", "0941"]);
  await demo("battery", ["--es", "level", "100", "--es", "plugged", "false"]);
  await demo("network", ["--es", "wifi", "show", "--es", "level", "4"]);
  await demo("notifications", ["--es", "visible", "false"]);
  // The emulator forgets the position, and the app needs a fresh one.
  const locate = () => device(["emu", "geo", "fix", String(userLocation.longitude), String(userLocation.latitude)]).catch(() => {});
  await locate();
  const locating = setInterval(locate, 3_000);
  cleanup.push(() => clearInterval(locating));
  return serial;
}

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

async function maestroCapture(id, folder, { platform }) {
  const visible = (label) => ({ text: `^${escapeRegExp(label)}$` });
  const wait = (label) => ({ extendedWaitUntil: { visible: visible(label), timeout: 30_000 } });
  const tapIfVisible = (when, button) => ({ runFlow: { when: { visible: when }, commands: [{ tapOn: visible(button) }] } });
  const flow = [{
    launchApp: {
      clearState: true,
      permissions: { all: "allow" },
      ...(platform === "ios" ? { arguments: launchArguments } : {}),
    },
  }];
  if (platform === "android") flow.push(tapIfVisible("System UI isn't responding", "Wait"));
  for (const { name, steps, ready } of scenes) {
    for (const step of steps) {
      if (step.url) {
        flow.push({ openLink: step.url });
        // iOS asks whether to open the app.
        if (platform === "ios") flow.push(tapIfVisible("^Open$", "Open"));
      } else {
        flow.push(wait(step), { tapOn: visible(step) });
      }
    }
    // The second wait gives the map time to load its tiles.
    flow.push(wait(ready), "waitForAnimationToEnd", { waitForAnimationToEnd: { timeout: 5_000 } }, { takeScreenshot: name });
  }
  const file = join(folder, "flow.yaml");
  await writeFile(file, `appId: ${appId}\n---\n${JSON.stringify(flow, null, 2)}\n`);
  await run(maestro, ["--device", id, "test", "--test-output-dir", folder, file], {
    cwd: folder,
    env: { ...process.env, MAESTRO_CLI_NO_ANALYTICS: "1", MAESTRO_CLI_ANALYSIS_NOTIFICATION_DISABLED: "true" },
  });
}

async function captureDuoInner(id, folder) {
  const waitForLabel = (label) => waitFor(async () => {
    const tree = await read(hub, [id, "tree"]);
    if (!tree.includes(`"${label}"`)) throw new Error(tree);
    return true;
  }, `iPhone Duo: элемент «${label}» недоступен.`, 30_000);

  for (const permission of ["location", "camera"]) await sim(["privacy", id, "grant", permission, appId]);
  await sim(["launch", "--terminate-running-process", id, appId,
    ...Object.entries(launchArguments).flatMap(([key, value]) => [`-${key}`, value])]);
  for (const { name, steps, ready } of scenes) {
    for (const step of steps) {
      if (step.url) {
        await sim(["openurl", id, step.url]);
        // iOS asks whether to open the app.
        await delay(2_000);
        if ((await read(hub, [id, "tree"])).includes('"Open"')) await read(hub, [id, "tap", "Open"]);
      } else {
        await waitForLabel(step);
        await read(hub, [id, "tap", step]);
      }
    }
    await waitForLabel(ready);
    // The map needs time to load its tiles.
    await delay(8_000);
    await sim(["io", id, "screenshot", "--display=3", "--mask=ignored", join(folder, `${name}.png`)]);
  }
}

// One build serves all devices of a platform. It is a release build: the bundle is inside, without Metro and developer menus.
const builds = {};

async function installIOS(id, env, workDir) {
  await sim(["uninstall", id, appId]).catch(() => {});
  if (builds.ios) {
    await sim(["install", id, builds.ios]);
    return;
  }
  await expo(["run:ios", "--device", id, "--configuration", "Release", "--no-bundler"],
    { ...env, EXTRA_PACKAGER_ARGS: "--reset-cache" });
  const app = await sim(["get_app_container", id, appId, "app"]);
  assertFixtureBuild(await readFile(join(app, "main.jsbundle")));
  builds.ios = join(workDir, "app.app");
  await run("cp", ["-R", app, builds.ios]);
}

async function installAndroid(id, env) {
  if (!builds.android) {
    // Puts the Google Maps key into the manifest.
    await expo(["prebuild", "--platform", "android", "--no-install"], { ...env, CI: "1" });
    await run("./gradlew", [
      ":app:assembleRelease",
      "--init-script", fileURLToPath(new URL("./android-screenshots.gradle", import.meta.url)),
      "-PreactNativeArchitectures=" + (process.arch === "arm64" ? "arm64-v8a" : "x86_64"),
      "-Pandroid.enableMinifyInReleaseBuilds=false",
      // Gradle doesn't notice changes of the environment and the packages of the monorepo.
      ":app:createBundleReleaseJsAndAssets", "--rerun",
    ], { cwd: mobileAndroid, env });
    const apk = join(mobileAndroid, "app/build/outputs/apk/release/app-release.apk");
    const { stdout } = await exec("unzip", ["-p", apk, "assets/index.android.bundle"],
      { encoding: "buffer", maxBuffer: 256 * 1024 * 1024 });
    assertFixtureBuild(stdout);
    builds.android = apk;
  }
  await read(adb, ["-s", id, "uninstall", appId]).catch(() => {});
  await run(adb, ["-s", id, "install", builds.android]);
}

// Otherwise the screenshots would silently show data of a real server.
function assertFixtureBuild(bundle) {
  if (!bundle.includes(draftPhotos[0])) throw new Error("В сборку не попали настройки мока. Проверьте переменные EXPO_PUBLIC_*.");
}

async function capture(target, id, workDir, output, env) {
  const folder = join(workDir, target.name);
  const result = join(output, target.name);
  await mkdir(folder, { recursive: true });
  const validated = join(folder, "validated");
  await mkdir(validated);
  if (target.pose) {
    await run("open", ["-a", "DeviceHub"]);
    await run(hub, [id, "pose", target.pose]);
  }
  await (target.platform === "ios" ? installIOS : installAndroid)(id, env, workDir);

  if (target.foldable === "outer") {
    await read(adb, ["-s", id, "shell", "input", "keyevent", "KEYCODE_WAKEUP"]);
    await read(adb, ["-s", id, "shell", "wm", "dismiss-keyguard"]);
  }
  if (target.pose === "open") {
    await captureDuoInner(id, folder);
  } else {
    await maestroCapture(id, folder, target);
  }

  const files = await readdir(folder, { recursive: true });
  for (const { name } of scenes) {
    const matches = files.filter((file) => file === `${name}.png` || file.endsWith(`/${name}.png`));
    if (matches.length !== 1) throw new Error(`${target.name}: ожидается один снимок ${name}.png, найдено ${matches.length}.`);
    const raw = join(folder, matches[0]);
    const jpg = join(validated, `${name}.jpg`);
    const metadata = await read("sips", ["-g", "pixelWidth", "-g", "pixelHeight", raw]);
    const size = [metadata.match(/pixelWidth: (\d+)/)?.[1], metadata.match(/pixelHeight: (\d+)/)?.[1]].join("x");
    if (!target.sizes.includes(size)) {
      throw new Error(`${target.name}/${name}: получено ${size}, ожидается ${target.sizes.join(" или ")}.`);
    }
    await read("sips", ["-s", "format", "jpeg", "-s", "formatOptions", "95", raw, "--out", jpg]);
    if (target.platform === "android" && (await stat(jpg)).size > 8_000_000) {
      throw new Error(`${jpg}: файл превышает лимит Google Play в 8 МБ.`);
    }
  }
  const previous = join(folder, "previous");
  const hadPrevious = await rename(result, previous).then(() => true, (error) => {
    if (error.code === "ENOENT") return false;
    throw error;
  });
  try {
    await rename(validated, result);
  } catch (error) {
    if (hadPrevious) await rename(previous, result);
    throw error;
  }
  if (hadPrevious) await rm(previous, { recursive: true, force: true });
  console.log(result);
}

const ios = [
  { name: "iphone", deviceTypes: ["iPhone 18 Pro", "iPhone 17 Pro", "iPhone 17", "iPhone 16 Pro"], sizes: ["1206x2622"] },
  { name: "ipad", deviceTypes: ["iPad Pro 13-inch (M5)", "iPad Pro 13-inch (M4)"], sizes: ["2064x2752"] },
].map((target) => ({ platform: "ios", ...target }));

const duo = [
  { name: "iphone-duo-outer", pose: "closed", sizes: ["1398x2034", "2034x1398"] },
  { name: "iphone-duo-inner", pose: "open", sizes: ["2007x2853", "2853x2007"] },
].map((target) => ({ platform: "ios", deviceTypes: ["iPhone Duo"], ...target }));

// The script sets the size and the density of the display, so one emulator plays the phone and both tablets.
const phoneAVD = process.env.SCREENSHOTS_ANDROID_AVD || "Bike_Parking_Screenshots";
const android = [{ platform: "android", name: "Android", model: phoneAVD, sizes: ["1206x2622"], density: 480 }];

const tablets = Object.entries(androidTablets).map(([name, { width, height, density }]) => ({
  platform: "android", name, model: phoneAVD, sizes: [`${width}x${height}`], density,
}));

const foldables = Object.entries(androidFoldable).map(([name, { width, height, foldable }]) => ({
  name,
  platform: "android",
  model: process.env.SCREENSHOTS_ANDROID_FOLDABLE_AVD || "Bike_Parking_Foldable_Screenshots",
  sizes: [`${width}x${height}`, `${height}x${width}`],
  foldable,
}));

const foldableUpload = [...new Map(foldablePosters.map((poster) => [
  poster.captureName, poster,
])).entries()].map(([name, { device, captureWidth, captureHeight }]) => {
  const target = foldables.find((entry) => entry.name === device);
  const displaySize = `${captureWidth}x${captureHeight}`;
  return { ...target, device, name, physicalSizes: target.sizes, sizes: [displaySize], displaySize };
});

async function main() {
  const usage = "Использование: pnpm screenshots [all|ios|iphone|ipad|android|android-phone|duo|iphone-duo-outer|iphone-duo-inner|android-foldable|android-foldable-inner|android-foldable-outer|google-play-foldable|android-tablets|tablet-7|tablet-10]";
  const [platform = "all", ...flags] = process.argv.slice(2);
  if (["--help", "-h"].includes(platform) && !flags.length) {
    console.log(usage);
    return;
  }
  const groups = {
    all: [...ios, ...duo, ...android, ...tablets, ...foldables, ...foldableUpload],
    ios,
    ...Object.fromEntries(ios.map((target) => [target.name, [target]])),
    duo,
    android: [...android, ...tablets, ...foldables, ...foldableUpload],
    "android-phone": android,
    "android-tablets": tablets,
    ...Object.fromEntries(tablets.map((target) => [target.name, [target]])),
    "android-foldable": [...foldables, ...foldableUpload],
    "google-play-foldable": foldableUpload,
    ...Object.fromEntries(duo.map((target) => [target.name, [target]])),
    ...Object.fromEntries(foldables.map((target) => [
      target.name,
      [target, ...foldableUpload.filter((entry) => entry.device === target.name)],
    ])),
  };
  if (!Object.hasOwn(groups, platform) || flags.length) throw new Error(usage);
  const targets = groups[platform];
  commandAvailable("sips");
  commandAvailable(maestro);
  if (targets.some(({ pose }) => pose)) commandAvailable(hub);
  if (targets.some(({ platform }) => platform === "android")) {
    commandAvailable(adb);
    commandAvailable(emulator);
    const avds = (await read(emulator, ["-list-avds"])).split(/\r?\n/);
    for (const { platform, model } of targets) {
      if (platform === "android" && !avds.includes(model)) {
        throw new Error(`Создайте AVD ${model} в Android Studio. См. packages/screenshots/README.md`);
      }
    }
  }
  const env = {
    ...process.env,
    EXPO_NO_DOTENV: "1",
    EXPO_NO_TELEMETRY: "1",
    EXPO_PUBLIC_API_URL: `http://127.0.0.1:${fixturePort}`,
    EXPO_PUBLIC_SCREENSHOT_PHOTOS: draftPhotos.join(","),
    ANDROID_HOME: sdk,
    PATH: `${join(sdk, "platform-tools")}:${process.env.PATH}`,
  };
  if (targets.some(({ platform }) => platform === "android") && !env.GOOGLE_MAPS_ANDROID_KEY) {
    const dotenv = parseEnv(await readFile(join(mobile, ".env"), "utf8").catch(() => ""));
    if (!dotenv.GOOGLE_MAPS_ANDROID_KEY) {
      throw new Error("Без ключа на Android не будет карты. Укажите GOOGLE_MAPS_ANDROID_KEY в apps/mobile/.env");
    }
    env.GOOGLE_MAPS_ANDROID_KEY = dotenv.GOOGLE_MAPS_ANDROID_KEY;
  }

  await run("pnpm", ["build:packages"], { cwd: root });
  const fixture = await startFixture();
  cleanup.push(() => { fixture.close(); fixture.closeAllConnections(); });

  const output = fileURLToPath(new URL("./output/screenshots/en/", import.meta.url));
  const tempRoot = fileURLToPath(new URL("./tmp/", import.meta.url));
  await mkdir(output, { recursive: true });
  await mkdir(tempRoot, { recursive: true });
  const workDir = await mkdtemp(join(tempRoot, "run-"));
  console.log(`Снимки сохраняются в ${output}`);
  console.log(`Исходные снимки и логи сохраняются в ${workDir}`);
  for (const target of targets) {
    const base = cleanup.length;
    try {
      const id = target.platform === "ios"
        ? await prepareIOS(target)
        : await prepareAndroid(target);
      if (target.platform === "android") {
        await read(adb, ["-s", id, "reverse", `tcp:${fixturePort}`, `tcp:${fixturePort}`]);
      }
      await capture(target, id, workDir, output, env);
    } finally {
      await dispose(base);
    }
  }
}

async function dispose(base = 0) {
  while (cleanup.length > base) {
    try {
      await cleanup.pop()();
    } catch (error) {
      console.error(error.message);
    }
  }
}

for (const [signal, code] of [["SIGINT", 130], ["SIGTERM", 143]]) {
  process.once(signal, async () => {
    await dispose();
    process.exit(code);
  });
}

try {
  await main();
} catch (error) {
  console.error(error.message);
  if (error.stderr) console.error(error.stderr.trim());
  if (error.cause) console.error(error.cause.message);
  process.exitCode = 1;
} finally {
  await dispose();
}
