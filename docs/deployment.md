# Релиз и деплой

## Релиз API

Чтобы выпустить релиз, поднимите `version` в `apps/api/package.json` и отправьте изменения в `master`. После проверок CI соберёт образ `ghcr.io/<владелец>/<репозиторий>-api` с тегами версии и `latest` и создаст GitHub Release `api-v<версия>`. Если релиз этой версии уже есть, сборка пропускается.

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
