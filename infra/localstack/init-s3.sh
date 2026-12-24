#!/bin/sh
set -eu

for bucket in bike-parking-private bike-parking-public; do
  if ! awslocal s3api head-bucket --bucket "$bucket" 2>/dev/null; then
    awslocal s3api create-bucket --bucket "$bucket"
  fi
done

# The moderation worker writes only approved variants to this bucket.
awslocal s3api put-bucket-policy --bucket bike-parking-public --policy '{
  "Version":"2012-10-17",
  "Statement":[{
    "Effect":"Allow",
    "Principal":"*",
    "Action":"s3:GetObject",
    "Resource":"arn:aws:s3:::bike-parking-public/photos/*"
  }]
}'
