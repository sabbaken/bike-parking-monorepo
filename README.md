# Велопарковки

React Native и Expo в `apps/mobile`, NestJS в `apps/api`. Модули API сгруппированы по доменам в `apps/api/src`. Общие схемы и типы находятся в `packages/contracts`, запросы TanStack Query в `packages/queries`.

## Локальный запуск

Нужны Node.js 24, pnpm 12.14.0 и Docker с Compose. Настройки API можно переопределить в корневом `.env` на основе `.env.example`. Для сборки приложения также нужны Xcode или Android SDK и JDK.

```sh
pnpm install --frozen-lockfile
pnpm infra:up
pnpm migration:run
pnpm api
```

`pnpm stack:up` запускает также API в Docker и применяет миграции при старте контейнера. Если порт `3000` занят, передайте `API_PORT=3319 pnpm stack:up` и укажите соответствующий `EXPO_PUBLIC_API_URL` в приложении. `pnpm infra:down` останавливает сервисы. PostGIS доступен на `127.0.0.1:5432`, API на порту `3000`, локальное S3 на `127.0.0.1:4566`. LocalStack заново создаёт бакеты при создании контейнера. Данные PostgreSQL сохраняются в Docker volume.

### Приложение

Скопируйте `apps/mobile/.env.example` в `apps/mobile/.env`. Для Android укажите ключ Maps SDK for Android, привязанный к пакету `com.bikeparking.app` и SHA-1 подписи debug-сборки. По умолчанию клиент ищет API по LAN-адресу Metro. Укажите `EXPO_PUBLIC_API_URL`, если API доступен по другому адресу. Физическое устройство должно иметь доступ к этому адресу.

```sh
pnpm ios      # iOS development build
pnpm android  # Android development build
pnpm mobile   # Metro для установленной development build
```

Приложение открывает публичную нативную карту и карточки парковок. Авторизованные участники могут отправить место со снимками и видеть результаты проверки в «Моих местах». Приложение перепроверяет разрешения геолокации и камеры после возврата из системных настроек.

## Проверки

```sh
pnpm check
pnpm --filter @bike-parking/api test:e2e --runInBand
```

## Вход через Google и Apple

API использует Better Auth с интеграцией NestJS. Мобильное приложение хранит cookie сессии в Expo SecureStore. Google и Apple открываются в системном браузере на обеих платформах. Отключено автоматическое связывание аккаунтов по email.

1. Задайте `BETTER_AUTH_URL` и `BETTER_AUTH_SECRET` в корневом `.env`. Для OAuth нужен публичный HTTPS-адрес API, в том числе при тестировании. Создайте секрет командой `openssl rand -base64 32`. Без настроек провайдеров доступна гостевая карта.
2. Создайте OAuth-клиент Google типа Web application и зарегистрируйте redirect URI `$BETTER_AUTH_URL/api/auth/callback/google`. Заполните `GOOGLE_OAUTH_CLIENT_ID` и `GOOGLE_OAUTH_CLIENT_SECRET`.
3. Для Apple зарегистрируйте Services ID, связанный с App ID `com.bikeparking.app`. Зарегистрируйте домен и return URL `$BETTER_AUTH_URL/api/auth/callback/apple`. Заполните `APPLE_OAUTH_CLIENT_ID` значением Services ID, а `APPLE_OAUTH_CLIENT_SECRET` JWT клиента. Заменяйте JWT до окончания срока действия.
4. Укажите тот же адрес в `EXPO_PUBLIC_API_URL`. Для сборки задайте `EXPO_PUBLIC_TERMS_URL` и `EXPO_PUBLIC_PRIVACY_URL` со ссылками на опубликованные документы.

Роль модератора задаётся на сервере в поле `role` таблицы `"user"`. В обычной регистрации Better Auth выдаёт роль `member`. Для публикации одобренных фото задайте `S3_PUBLIC_BASE_URL` с адресом публичного бакета, доступным мобильным устройствам.

Для пилота после MVP выбран [Geoapify Reverse Geocoding](https://www.geoapify.com/get-started-with-maps-api/). Бесплатный тариф предусматривает 3000 кредитов в день и атрибуцию. Для городов предусмотрите собственный устойчивый ID и соответствие идентификатору провайдера.

## Отправка парковки

После входа выберите «Добавить парковку», уточните положение маркера и сделайте от одного до трёх снимков. Для отправки нужно измерение не старше 60 секунд с точностью до 50 м. Маркер должен находиться в пределах 75 м от измеренной позиции. При повторной отправке черновик использует прежний ключ идемпотентности.

Сервер принимает JPEG и PNG до 12 МиБ, перекодирует их без метаданных и записывает снимки и превью в приватный бакет. Новые места и фото получают статус «На проверке». Для R2 задайте endpoint аккаунта и доступ к бакетам через переменные `S3_*` из `.env.example`.
