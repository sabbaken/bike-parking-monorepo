# Bike Parking Map

React Native и Expo в `apps/mobile`, NestJS в `apps/api`, сайт на Next.js в `apps/web`. Модули API сгруппированы по доменам в `apps/api/src`. Общие схемы и типы находятся в `packages/contracts`, запросы TanStack Query в `packages/queries`, строки интерфейса в `packages/i18n`.

## Локальный запуск

Нужны последние стабильные версии Node.js 26 и pnpm 12, а также Docker с Compose. Чтобы обновить локальные инструменты через nvm и npm, выполните `nvm install` и затем `npm install --global pnpm@latest-12`. Настройки API можно переопределить в корневом `.env` на основе `.env.example`. Для сборки приложения также нужны Xcode или Android SDK и JDK.

```sh
pnpm install --frozen-lockfile
pnpm infra:up
pnpm migration:run
pnpm dev
```

`pnpm dev` запускает API, Metro и сайт одновременно в TUI Turborepo; остановить все процессы можно через Ctrl+C. Для первого запуска на устройстве или эмуляторе отдельно создайте development build командами ниже. Инфраструктуру и миграции эта команда не запускает.

`pnpm stack:up` запускает также API в Docker и применяет миграции при старте контейнера. Если порт `3000` занят, передайте `API_PORT=3319 pnpm stack:up` и укажите соответствующий `EXPO_PUBLIC_API_URL` в приложении. `pnpm infra:down` останавливает сервисы. PostGIS доступен на `127.0.0.1:5432`, API на порту `3000`, локальное S3 на `127.0.0.1:4566`. LocalStack заново создаёт бакеты при создании контейнера. Данные PostgreSQL сохраняются в Docker volume.

### Приложение

Скопируйте `apps/mobile/.env.example` в `apps/mobile/.env`. Для Android укажите ключ Maps SDK for Android, привязанный к пакету `com.bikeparking.app` и SHA-1 подписи debug-сборки. По умолчанию клиент ищет API по LAN-адресу Metro. Укажите `EXPO_PUBLIC_API_URL`, если API доступен по другому адресу. Физическое устройство должно иметь доступ к этому адресу.

```sh
pnpm ios      # iOS development build
pnpm android  # Android development build
pnpm mobile   # Metro для установленной development build
```

Приложение открывает публичную нативную карту и карточки парковок. Авторизованные участники могут отправить место со снимками и видеть результаты проверки в «Моих местах». Приложение перепроверяет разрешения геолокации и камеры после возврата из системных настроек.

### Скриншоты для магазинов

`pnpm screenshots` снимает приложение на симуляторах, `pnpm screenshots:store` собирает из снимков картинки для App Store и Google Play. Подробности в [packages/screenshots](packages/screenshots/README.md).

### Сайт

`pnpm web` запускает только лендинг на порту `3001`. Страницы: `/`, `/contacts`, `/privacy`, `/terms`. Тексты лежат в `packages/i18n/src/locales/ru-web.ts` и `en-web.ts`. Язык берётся из выбора в меню, затем из настроек браузера, иначе английский. Чтобы добавить язык, создайте рядом `<код>-web.ts` с типом `WebTranslation` и внесите его в список в `packages/i18n/src/web.ts`: он появится в меню выбора языка. Политика приватности и условия — Markdown-файлы на английском в `apps/web/content`, они не переводятся. Почта поддержки задана в `app/(site)/contacts/page.tsx`, ссылки на магазины в `app/(site)/page.tsx`.

Скриншоты пока заменены заглушками. Чтобы поставить настоящие, замените файлы в `apps/web/public/screenshots`, сохранив имена и размер 1206×2622.

### Локализация

Строки всех клиентов лежат в `packages/i18n` (i18next). Чтобы добавить язык, скопируйте `src/locales/ru.ts`, переведите значения, задайте тип `Translation` вместо `as const` и добавьте язык в `languages` и `resources` в `src/index.ts`. В настройках приложения он появится сам, а о пропущенных ключах сообщит `pnpm typecheck`. По умолчанию приложение следует языку системы, а если перевода на него нет, показывает английский. Тексты системных запросов разрешений iOS лежат отдельно в `apps/mobile/locales` и подключены в `locales` в `apps/mobile/app.json`; после их изменения нужен `expo prebuild` и новая сборка.

## Проверки

```sh
pnpm check
pnpm --filter @bike-parking/api test:e2e --runInBand
```

## Релиз API

Чтобы выпустить релиз, поднимите `version` в `apps/api/package.json` и отправьте изменения в `master`. После проверок CI соберёт образ `ghcr.io/<владелец>/<репозиторий>-api` с тегами версии и `latest` и создаст GitHub Release `api-v<версия>`. Если релиз этой версии уже есть, сборка пропускается.

## Импорт парковок из открытых данных

Парковки загружаются из OpenStreetMap: сервис скачивает файл страны с [Geofabrik](https://download.geofabrik.de), оставляет велопарковки и удаляет файл. Страны обрабатываются по очереди, на диске нужно место под самый большой файл (Польша около 2 ГБ). Список стран задан в `apps/api/src/parking-sync/osm-provider.ts`.

```sh
pnpm parking:sync PL --dry-run  # показать изменения, ничего не сохраняя
pnpm parking:sync PL            # загрузить сейчас
docker compose -f infra/compose.yaml --profile sync up -d --build parking-sync  # обновлять раз в месяц
```

Перед запуском примените миграции. Сервис раз в час проверяет, каким странам пора обновиться, и повторяет неудачную загрузку через сутки. История запусков хранится в `parking_sync_runs`.

- Точка в пределах 10 м от существующей парковки привязывается к ней, остальные публикуются сразу.
- Исправленные модератором координаты и архив не меняются.
- Исчезнувшая из источника парковка архивируется, если у неё нет фото, автора и другого источника. При возвращении она публикуется снова.
- Если пропало больше 10% парковок страны, запуск отменяется. Проверьте источник и подтвердите изменения флагом `--allow-mass-removal`.
- Страна, убранная из списка, остаётся на карте, но не обновляется.

Новый источник реализует `ParkingProvider` и добавляется в список в `apps/api/src/parking-sync/main.ts`. Данные OpenStreetMap распространяются по лицензии [ODbL](https://www.openstreetmap.org/copyright), источник указан в карточке парковки, ссылка на лицензию — в приложении в «Настройки → Лицензии» и в условиях использования на сайте.

Проверка правил на пустой базе: `TEST_DATABASE_URL=postgres://… pnpm --filter @bike-parking/api test:e2e`.

## Вход через Google и Apple

API использует Better Auth с интеграцией NestJS. Мобильное приложение хранит cookie сессии в Expo SecureStore. Google и Apple открываются в системном браузере на обеих платформах. Отключено автоматическое связывание аккаунтов по email.

1. Задайте `BETTER_AUTH_URL` и `BETTER_AUTH_SECRET` в корневом `.env`. Для OAuth нужен публичный HTTPS-адрес API, в том числе при тестировании. Создайте секрет командой `openssl rand -base64 32`. Без настроек провайдеров доступна гостевая карта.
2. Создайте OAuth-клиент Google типа Web application и зарегистрируйте redirect URI `$BETTER_AUTH_URL/api/auth/callback/google`. Заполните `GOOGLE_OAUTH_CLIENT_ID` и `GOOGLE_OAUTH_CLIENT_SECRET`.
3. Для Apple зарегистрируйте Services ID, связанный с App ID `com.bikeparking.app`. Зарегистрируйте домен и return URL `$BETTER_AUTH_URL/api/auth/callback/apple`. Заполните `APPLE_OAUTH_CLIENT_ID` значением Services ID, а `APPLE_OAUTH_CLIENT_SECRET` JWT клиента. Заменяйте JWT до окончания срока действия.
4. Укажите тот же адрес в `EXPO_PUBLIC_API_URL`. Для сборки задайте `EXPO_PUBLIC_TERMS_URL` и `EXPO_PUBLIC_PRIVACY_URL` со ссылками на опубликованные документы.

Роль модератора задаётся на сервере в поле `role` таблицы `"user"`. В обычной регистрации Better Auth выдаёт роль `member`.

Для пилота после MVP выбран [Geoapify Reverse Geocoding](https://www.geoapify.com/get-started-with-maps-api/). Бесплатный тариф предусматривает 3000 кредитов в день и атрибуцию. Для городов предусмотрите собственный устойчивый ID и соответствие идентификатору провайдера.

## Отправка парковки

После входа выберите «Добавить парковку», уточните положение маркера и сделайте от одного до трёх снимков. Для отправки нужно измерение не старше 60 секунд. Если его точность хуже 50 м, приложение попросит поставить маркер вручную. При повторной отправке черновик использует прежний ключ идемпотентности.

Сервер принимает JPEG и PNG до 12 МиБ, перекодирует их без метаданных и записывает снимки и превью в приватный бакет. Новые места и фото получают статус «На проверке». Для R2 задайте endpoint аккаунта и доступ к бакетам через переменные `S3_*` из `.env.example`.

## Модерация

Войдите через Google или Apple и назначьте своему аккаунту роль `admin` в таблице `"user"` по его ID. После повторного входа откройте «Настройки» → «Модерация». Очередь разделена на парковки и фото. Решение применяется сразу и сохраняется в журнале. В режиме «Все заявки» доступны опубликованные парковки и одобренные фото для архивирования и снятия.

Парковка и фото проходят проверку отдельно. Обработчик фоновых задач копирует снимок в публичный бакет после одобрения фото и публикации места. При снятии он удаляет обе версии из публичного бакета. В приватном бакете отклонённые материалы хранятся 30 дней.

Приложение загружает одобренные фото напрямую из хранилища. API подписывает ссылки на объекты `bike-parking-public` при каждом запросе парковки, ссылка действует один час. Оба бакета R2 могут оставаться закрытыми. Подписанную ссылку может открыть любой, у кого она есть, пока не истечёт срок или объект не удалён. Фото на модерации API отдаёт сам и только модераторам.

Если задан `S3_PUBLIC_BASE_URL`, API вместо подписанных возвращает постоянные ссылки на этот адрес. Он нужен для локальной разработки, когда устройству недоступен `S3_ENDPOINT`. Если по этому адресу бакет открыт через Cloudflare CDN, задайте `CLOUDFLARE_ZONE_ID` и `CLOUDFLARE_CACHE_PURGE_TOKEN` с правом [Cache Purge](https://developers.cloudflare.com/api/cache/methods/purge/). Задача повторит очистку после сбоя.

Compose настраивает публичное чтение только для обработанных вариантов в корзине LocalStack. Если приложение запущено на физическом устройстве, предложите ему доступный адрес S3 в `S3_PUBLIC_BASE_URL`. Для этого порту LocalStack нужно быть доступным с устройства или через туннель. Для Android-эмулятора можно пробросить локальный порт командой `adb reverse tcp:4566 tcp:4566`.

## Деплой API на VPS с Cloudflare R2

Terraform в `infra/cloudflare` создаёт три бакета Standard: `bike-parking-private` для фото на модерации, `bike-parking-public` для одобренных фото и `bike-parking-backups` для копий базы. Подписка R2 должна быть активна. Передайте Terraform токен Cloudflare с правом `Workers R2 Storage Write` для нужного аккаунта через переменную окружения `CLOUDFLARE_API_TOKEN`. Если бакеты уже созданы, пропустите запуск Terraform. Для нового аккаунта создайте `infra/cloudflare/terraform.tfvars`:

```hcl
cloudflare_account_id = "<ACCOUNT_ID>"
```

Домен для бакета и адрес `r2.dev` не нужны: `public_media_domain` не задавайте.

```sh
terraform -chdir=infra/cloudflare init
terraform -chdir=infra/cloudflare plan -out=release.tfplan
terraform -chdir=infra/cloudflare apply release.tfplan
```

Храните локальный state в надёжном месте и сохраните его для следующих запусков. Проверьте, что план содержит только ожидаемые изменения. Для API выпустите отдельный R2 API token с правами Object Read & Write только для двух бакетов с фото, а для копий базы ещё один, только для `bike-parking-backups`. Возьмите Access Key ID и Secret Access Key из Cloudflare, а S3 endpoint из output `s3_endpoint`. API подписывает ссылки этим же ключом, поэтому после его отзыва выданные ссылки перестанут работать.

Создайте на VPS файл с правами `0600` вне репозитория, например `/etc/bike-parking/production.env`, и заполните его:

```dotenv
POSTGRES_PASSWORD=
BETTER_AUTH_URL=https://bike-parking-map.duckdns.org
BETTER_AUTH_SECRET=
S3_ENDPOINT=https://<ACCOUNT_ID>.r2.cloudflarestorage.com
S3_ACCESS_KEY_ID=
S3_SECRET_ACCESS_KEY=
BACKUP_S3_ACCESS_KEY_ID=
BACKUP_S3_SECRET_ACCESS_KEY=
BACKUP_PASSPHRASE=
```

Сгенерируйте отдельно пароль PostgreSQL и секрет Better Auth командой `openssl rand -hex 32` для каждого. Hex-пароль можно подставить в URL базы без экранирования. Если включён вход через Google или Apple, добавьте соответствующие переменные из `.env.example`.

Compose берёт образ API из GHCR. По умолчанию это тег `latest`, конкретную версию задаёт `API_VERSION`. Исходники на сервере не нужны, достаточно файла `infra/compose.production.yaml`.

Из корня репозитория на VPS:

```sh
docker compose --env-file /etc/bike-parking/production.env -f infra/compose.production.yaml pull
docker compose --env-file /etc/bike-parking/production.env -f infra/compose.production.yaml up -d --wait
curl -fsS http://127.0.0.1:3000/health
```

API подключается к внешней Docker-сети Caddy `proxy`, другое имя задаёт `CADDY_NETWORK`. Настройте в Caddy проксирование домена из `BETTER_AUTH_URL` на `bike-parking-api:3000`. На самом VPS API доступен по `127.0.0.1:3000`. Если порт занят, задайте `API_PORT`. PostgreSQL доступен внутри сети Compose, а данные находятся в именованном томе. API запускает миграции при старте. Перед обновлением с миграциями сделайте резервную копию базы. Этот Compose по умолчанию создаёт отдельную базу, поэтому перенос существующих данных выполняется отдельно. Для импорта парковок используйте профиль `--profile sync`.

### Резервные копии

Контейнер `postgres-backup` каждый день загружает зашифрованную копию базы в `bike-parking-backups` и удаляет копии старше 30 дней. Расписание и срок задают `BACKUP_SCHEDULE` и `BACKUP_KEEP_DAYS`. Храните `BACKUP_PASSPHRASE` и вне сервера: без него копию не восстановить. Фото в копию не входят. Команды ниже запускайте с теми же `--env-file` и `-f`.

```sh
docker compose exec postgres-backup sh backup.sh   # создать копию сейчас
docker compose exec postgres-backup sh restore.sh  # заменить данные базы последней копией
```
