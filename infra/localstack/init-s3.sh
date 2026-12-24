#!/bin/sh
set -eu

for bucket in bike-parking-private bike-parking-public; do
  if ! awslocal s3api head-bucket --bucket "$bucket" 2>/dev/null; then
    awslocal s3api create-bucket --bucket "$bucket"
  fi
done
