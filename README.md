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

Прототип открывает нативную карту, три вкладки, системную шторку и камеру с подтверждением или пересъёмкой. Проверка разрешения геолокации повторяется после возврата из системных настроек.

## Проверки

```sh
pnpm check
pnpm --filter @bike-parking/api test:e2e --runInBand
```
