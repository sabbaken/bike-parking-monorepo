terraform {
  required_version = ">= 1.5"

  required_providers {
    cloudflare = {
      source  = "cloudflare/cloudflare"
      version = "~> 5.30"
    }
  }
}

variable "cloudflare_account_id" {
  type        = string
  description = "Cloudflare account ID with R2 enabled."
}

variable "public_media_domain" {
  type = object({
    hostname = string
    zone_id  = string
  })
  default     = null
  description = "Cloudflare hostname and zone ID for approved photos."
}

resource "cloudflare_r2_bucket" "photos" {
  for_each = toset(["private", "public", "backups"])

  account_id    = var.cloudflare_account_id
  name          = "bike-parking-${each.key}"
  storage_class = "Standard"

  lifecycle {
    prevent_destroy = true
  }
}

resource "cloudflare_r2_custom_domain" "photos" {
  count = var.public_media_domain == null ? 0 : 1

  account_id  = var.cloudflare_account_id
  bucket_name = cloudflare_r2_bucket.photos["public"].name
  domain      = var.public_media_domain.hostname
  zone_id     = var.public_media_domain.zone_id
  enabled     = true
  min_tls     = "1.2"
}

output "s3_endpoint" {
  value = "https://${var.cloudflare_account_id}.r2.cloudflarestorage.com"
}

output "public_media_url" {
  value = var.public_media_domain == null ? null : "https://${var.public_media_domain.hostname}"
}
