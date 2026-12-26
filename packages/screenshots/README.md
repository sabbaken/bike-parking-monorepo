# Скриншоты и картинки для магазинов

Пакет работает в два шага:

1. `pnpm screenshots` снимает приложение на английском: карту, карточку парковки и форму нового места.
2. `pnpm screenshots:store` собирает из этих снимков картинки для App Store и Google Play на всех языках приложения. Снимать заново для каждого языка не нужно.

Приложение собирается в Release, а вместо API отвечает локальный мок (`fixture.mjs`): вход уже выполнен, парковки, фото и геопозиция всегда одинаковые. Подложку карты загружают Apple и Google, поэтому нужен интернет.

## Что установить

- Xcode с симуляторами iPhone, iPad и iPhone Duo. Скрипт берёт уже установленные `iPhone 18 Pro`, `iPad Pro 13-inch (M5)` и `iPhone Duo`, общие для всех проектов и разработки, и не создаёт новые. Съёмка ставит Release-сборку и стирает данные Bike Parking на симуляторе, поэтому после неё запустите `pnpm ios` и войдите заново. Другие приложения не затрагиваются.
- [Maestro](https://docs.maestro.dev/get-started/installing-maestro). Скрипт ищет его в `~/.maestro/bin` и `PATH`, другой путь задаёт `SCREENSHOTS_MAESTRO`.
- Google Chrome для картинок. Другой путь задаёт `SCREENSHOTS_CHROME`.
- Для iPhone Duo: [devicehubctl](https://github.com/ChrisThoma/devicehubctl#install) в `packages/screenshots/tmp/bin/`, в `PATH` или по пути из `SCREENSHOTS_DEVICEHUBCTL`. Терминалу нужен универсальный доступ macOS, экран во время съёмки должен быть разблокирован.
- Для Android: SDK, JDK и `GOOGLE_MAPS_ANDROID_KEY` в `apps/mobile/.env`. Ключ должен разрешать пакет `com.bikeparking.app` с SHA-1 debug-подписи.

В Android Studio создайте два эмулятора с Google Play. Данные приложения на них стираются.

| Имя | Профиль | Для чего | Другое имя |
| --- | --- | --- | --- |
| `Bike_Parking_Screenshots` | Pixel 2, без выреза | телефон и оба планшета, размер экрана меняет скрипт | `SCREENSHOTS_ANDROID_AVD` |
| `Bike_Parking_Foldable_Screenshots` | Pixel Fold | складные форматы | `SCREENSHOTS_ANDROID_FOLDABLE_AVD` |

Перед запуском закройте эти эмуляторы. Порт 4599 должен быть свободен. Перед сборкой Android скрипт запускает `expo prebuild`, чтобы ключ карт попал в `apps/mobile/android`.

## Съёмка

```sh
pnpm screenshots                  # всё
pnpm screenshots ios              # iPhone и iPad
pnpm screenshots iphone           # или ipad
pnpm screenshots duo              # или iphone-duo-outer, iphone-duo-inner
pnpm screenshots android          # всё для Android
pnpm screenshots android-phone
pnpm screenshots android-tablets  # или tablet-7, tablet-10
pnpm screenshots android-foldable # или google-play-foldable: только кадры для картинок
```

Снимки лежат в `output/screenshots/en/<устройство>/`: `01-map.jpg`, `02-spot.jpg`, `03-add.jpg`. Набор заменяется, только если сняты все три кадра. Логи и исходные PNG каждого запуска остаются в `tmp/`.

## Картинки

```sh
pnpm screenshots:store            # всё
pnpm screenshots:store iphone     # или ipad, duo, android, android-phone, android-tablets, google-play-foldable
pnpm screenshots:store creative   # обложки и реклама, нужны снимки iPhone
```

Результат лежит в `output/store/<язык>/`, все картинки сразу видны в `index.html`.

| Папка | Размер |
| --- | --- |
| `iphone` | 1206 × 2622 |
| `ipad` | 2064 × 2752 |
| `iphone-duo-outer` | 1398 × 2034 |
| `iphone-duo-inner` | 2007 × 2853 или 2853 × 2007 |
| `Android` | 1440 × 2560 |
| `tablet-7` | 1080 × 1920 |
| `tablet-10` | 1440 × 2560 |
| `google-play-foldable` | 1840 × 1840, 2400 × 1800 и две 1500 × 2400 |
| `creative` | `header.png` 3840 × 1646, `search-results.png` 3840 × 2560, `search-results-square.jpg` 1080 × 1080, `google-play-feature-graphic.png` 1024 × 500, `google-play-app-icon.png` 512 × 512, `tiktok-outro.png` 1080 × 1920 |

Тексты и порядок картинок находятся в `store-copy.mjs`. Для нового языка приложения добавьте туда запись, иначе сборка остановится с ошибкой.

## Источники данных

- Координаты в `parkings.json`: © участники OpenStreetMap, ODbL.
- Фото в `assets/photos`: Wikimedia Commons, CC0. [spot-1](https://commons.wikimedia.org/wiki/File:Improved_stands_bicycle_parking.jpg), [spot-2](https://commons.wikimedia.org/wiki/File:Safe_loops_bicycle_parkint.png), [draft-1](https://commons.wikimedia.org/wiki/File:Bicycle_Parking_in_Berlin_on_2026-06-01.jpg), [draft-2](https://commons.wikimedia.org/wiki/File:Bicycle_Parking_in_Berlin_on_2026-06-01_at_17-32-01.jpg).
