# Releases and deployment

## API release

To publish a release, bump `version` in `apps/api/package.json` and push the change to `master`. Once the checks pass, CI builds the `ghcr.io/<owner>/<repository>-api` image with the version and `latest` tags and creates a GitHub Release named `api-v<version>`. If a release for that version already exists, the build is skipped.

## Deploying the API to a VPS with Cloudflare R2

Terraform in `infra/cloudflare` creates three Standard buckets: `bike-parking-private` for photos in moderation, `bike-parking-public` for approved photos and `bike-parking-backups` for database backups. The R2 subscription must be active. Pass Terraform a Cloudflare token with the `Workers R2 Storage Write` permission for the target account in the `CLOUDFLARE_API_TOKEN` environment variable. If the buckets already exist, skip the Terraform run. For a new account, create `infra/cloudflare/terraform.tfvars`:

```hcl
cloudflare_account_id = "<ACCOUNT_ID>"
```

You don't need a bucket domain or an `r2.dev` address: leave `public_media_domain` unset.

```sh
terraform -chdir=infra/cloudflare init
terraform -chdir=infra/cloudflare plan -out=release.tfplan
terraform -chdir=infra/cloudflare apply release.tfplan
```

Store the local state somewhere safe and keep it for future runs. Check that the plan contains only the expected changes. Issue a separate R2 API token for the API with Object Read & Write permissions for the two photo buckets only, and another one for database backups, for `bike-parking-backups` only. Take the Access Key ID and Secret Access Key from Cloudflare, and the S3 endpoint from the `s3_endpoint` output.

On the VPS, create a file with `0600` permissions outside the repository, for example `/etc/bike-parking/production.env`, and fill it in:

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

Generate the PostgreSQL password and the Better Auth secret separately, running `openssl rand -hex 32` for each. A hex password can be used in the database URL without escaping. If Google or Apple sign-in is enabled, add the corresponding variables from `.env.example`.

Compose pulls the API image from GHCR. It uses the `latest` tag by default; set `API_VERSION` to choose a specific version. The server doesn't need the source code, only the `infra/compose.production.yaml` file.

From the repository root on the VPS:

```sh
docker compose --env-file /etc/bike-parking/production.env -f infra/compose.production.yaml pull
docker compose --env-file /etc/bike-parking/production.env -f infra/compose.production.yaml up -d --wait --remove-orphans
curl -fsS http://127.0.0.1:3000/health
```

The API connects to Caddy's external Docker network, `proxy`; set `CADDY_NETWORK` to use a different name. Configure Caddy to proxy the domain from `BETTER_AUTH_URL` to `bike-parking-api:3000`. On the VPS itself, the API is available at `127.0.0.1:3000`. If the port is taken, set `API_PORT`. PostgreSQL is available inside the Compose network, and its data is stored in a named volume. The API runs migrations on startup. Back up the database before an update that includes migrations. By default, this Compose file creates a separate database, so existing data has to be migrated separately. The production stack starts `parking-jobs` automatically after the API and Redis are healthy. Redis stores the job schedule and queue in a named volume. The worker needs several gigabytes of free disk space for temporary OpenStreetMap extracts. When upgrading from the old `parking-sync` service, `--remove-orphans` stops that container. Check the first merge and density rebuild with `docker compose logs parking-jobs` using the same environment file and Compose file.

### Backups

The `postgres-backup` container uploads an encrypted database backup to `bike-parking-backups` every day and deletes backups older than 30 days. The schedule and retention period are set by `BACKUP_SCHEDULE` and `BACKUP_KEEP_DAYS`. Keep a copy of `BACKUP_PASSPHRASE` outside the server too: a backup can't be restored without it. Photos are not included in the backup. Run the commands below with the same `--env-file` and `-f` options.

```sh
docker compose exec postgres-backup sh backup.sh   # create a backup now
docker compose exec postgres-backup sh restore.sh  # replace the database contents with the latest backup
```
