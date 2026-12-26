import { submissionError, submissionLimits } from '@bike-parking/contracts';
import {
  BadRequestException,
  PayloadTooLargeException,
  RequestTimeoutException,
} from '@nestjs/common';
import busboy from 'busboy';
import type { Request } from 'express';
import { Transform } from 'node:stream';

const invalidInput = () =>
  new BadRequestException({ code: submissionError.invalidInput });
const oversized = () =>
  new PayloadTooLargeException({ code: submissionError.uploadTooLarge });

export function readParkingUpload(
  request: Request,
  maxPhotos: number = submissionLimits.photos,
) {
  const maxBodyBytes = maxPhotos * submissionLimits.photoBytes + 64 * 1024;
  const size = Number(request.headers['content-length'] ?? 0);
  if (size > maxBodyBytes) throw oversized();
  if (!request.is('multipart/form-data')) throw invalidInput();
  let parser: ReturnType<typeof busboy>;
  try {
    parser = busboy({
      headers: request.headers,
      limits: {
        files: maxPhotos,
        fileSize: submissionLimits.photoBytes + 1,
        fields: 1,
        fieldSize: 4096,
        parts: maxPhotos + 2,
      },
    });
  } catch {
    throw invalidInput();
  }

  return new Promise<{ payload: unknown; photos: Buffer[] }>(
    (resolve, reject) => {
      let payload: unknown;
      let bytes = 0;
      let settled = false;
      const photos: Buffer[] = [];
      const counter = new Transform({
        transform(chunk: Buffer, _encoding, callback) {
          bytes += chunk.length;
          callback(bytes > maxBodyBytes ? oversized() : null, chunk);
        },
      });
      const timer = setTimeout(() => {
        fail(
          new RequestTimeoutException({ code: submissionError.uploadTimedOut }),
        );
      }, 90_000);
      const aborted = () => fail(invalidInput());

      function fail(error: Error) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        request.off('aborted', aborted);
        request.unpipe(counter);
        counter.unpipe(parser);
        counter.destroy();
        // Busboy may still be delivering the event that triggered the failure.
        queueMicrotask(() => parser.destroy());
        request.resume();
        reject(error);
      }

      request.once('aborted', aborted);
      request.once('error', aborted);
      counter.once('error', fail);
      parser.on('error', () => fail(invalidInput()));
      parser.on('field', (name, value, info) => {
        if (name !== 'payload' || info.valueTruncated)
          return fail(invalidInput());
        try {
          payload = JSON.parse(value) as unknown;
        } catch {
          fail(invalidInput());
        }
      });
      parser.on('file', (name, stream) => {
        stream.on('error', () => fail(invalidInput()));
        if (name !== 'photos') {
          fail(invalidInput());
          return;
        }
        const chunks: Buffer[] = [];
        stream.on('data', (chunk: Buffer) => chunks.push(chunk));
        stream.once('limit', () => fail(oversized()));
        stream.on('end', () => photos.push(Buffer.concat(chunks)));
      });
      parser.on('fieldsLimit', () => fail(invalidInput()));
      const tooManyPhotos = () =>
        fail(new BadRequestException({ code: submissionError.tooManyPhotos }));
      parser.on('filesLimit', tooManyPhotos);
      parser.on('partsLimit', tooManyPhotos);
      parser.on('close', () => {
        if (settled) return;
        if (!photos.length)
          return fail(
            new BadRequestException({ code: submissionError.photoRequired }),
          );
        settled = true;
        clearTimeout(timer);
        request.off('aborted', aborted);
        request.off('error', aborted);
        resolve({ payload, photos });
      });

      if (request.destroyed) return aborted();
      request.pipe(counter).pipe(parser);
    },
  );
}
