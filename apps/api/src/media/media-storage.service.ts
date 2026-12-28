import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { photoUrlLifetime } from '@bike-parking/contracts';
import { Injectable, OnModuleDestroy } from '@nestjs/common';
import type { Readable } from 'node:stream';
import { publicMediaUrl } from './public-media-url';

@Injectable()
export class MediaStorageService implements OnModuleDestroy {
  private readonly privateBucket =
    process.env.S3_PRIVATE_BUCKET ?? 'bike-parking-private';
  private readonly publicBucket =
    process.env.S3_PUBLIC_BUCKET ?? 'bike-parking-public';
  private readonly client = new S3Client({
    endpoint: process.env.S3_ENDPOINT || undefined,
    forcePathStyle: Boolean(process.env.S3_ENDPOINT),
    region: process.env.S3_REGION ?? 'auto',
    maxAttempts: 2,
    // R2 does not support the SDK's default full-object CRC32 upload checksum.
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
    credentials:
      process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY
        ? {
            accessKeyId: process.env.S3_ACCESS_KEY_ID,
            secretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
          }
        : undefined,
  });

  async putPrivate(key: string, image: Buffer): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.privateBucket,
        Key: key,
        Body: image,
        ContentType: 'image/jpeg',
        CacheControl: 'private, no-store',
      }),
      { abortSignal: AbortSignal.timeout(20_000) },
    );
  }

  async readPrivate(key: string) {
    const object = await this.client.send(
      new GetObjectCommand({
        Bucket: this.privateBucket,
        Key: key,
      }),
      { abortSignal: AbortSignal.timeout(20_000) },
    );
    if (!object.Body) throw new Error('Empty image object');
    return {
      body: object.Body as Readable,
      contentLength: object.ContentLength,
    };
  }

  /**
   * Pass only keys of approved photos read from the database: anyone with the link can open the object.
   * With S3_PUBLIC_BASE_URL the links are permanent. Local development needs it,
   * because devices may not reach the S3 endpoint that the API uses.
   */
  async publicUrl(key: string): Promise<string> {
    return (
      publicMediaUrl(key) ??
      getSignedUrl(
        this.client,
        new GetObjectCommand({ Bucket: this.publicBucket, Key: key }),
        { expiresIn: photoUrlLifetime },
      )
    );
  }

  async publish(privateKey: string, publicKey: string): Promise<void> {
    await this.client.send(
      new CopyObjectCommand({
        Bucket: this.publicBucket,
        Key: publicKey,
        CopySource: [this.privateBucket, ...privateKey.split('/')]
          .map(encodeURIComponent)
          .join('/'),
        MetadataDirective: 'REPLACE',
        ContentType: 'image/jpeg',
        CacheControl: 'public, max-age=60',
      }),
      { abortSignal: AbortSignal.timeout(20_000) },
    );
  }

  private async deleteObjects(bucket: string, keys: string[]) {
    const abortSignal = AbortSignal.timeout(20_000);
    await Promise.all(
      keys.map((Key) =>
        this.client.send(new DeleteObjectCommand({ Bucket: bucket, Key }), {
          abortSignal,
        }),
      ),
    );
  }

  deletePrivate(keys: string[]) {
    return this.deleteObjects(this.privateBucket, keys);
  }

  deletePublic(keys: string[]) {
    return this.deleteObjects(this.publicBucket, keys);
  }

  onModuleDestroy() {
    this.client.destroy();
  }
}
