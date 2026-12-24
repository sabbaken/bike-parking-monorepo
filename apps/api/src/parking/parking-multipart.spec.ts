import { submissionError, submissionLimits } from '@bike-parking/contracts';
import type { Request } from 'express';
import { Readable } from 'node:stream';
import { readParkingUpload } from './parking-multipart';

function multipart(size: number, filenameField = 'photos') {
  const request = Readable.from([
    Buffer.from(
      `--test\r\nContent-Disposition: form-data; name="payload"\r\n\r\n{}\r\n--test\r\nContent-Disposition: form-data; name="${filenameField}"; filename="parking.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`,
    ),
    Buffer.alloc(size),
    Buffer.from('\r\n--test--\r\n'),
  ]);
  return Object.assign(request, {
    headers: { 'content-type': 'multipart/form-data; boundary=test' },
    is: () => 'multipart/form-data',
  }) as unknown as Request;
}

describe('readParkingUpload', () => {
  it('accepts a file at the limit without Content-Length', async () => {
    const { photos } = await readParkingUpload(
      multipart(submissionLimits.photoBytes),
    );
    expect(photos).toHaveLength(1);
    expect(photos[0]).toHaveLength(submissionLimits.photoBytes);
  });

  it('rejects file size overflow on a chunked body', async () => {
    await expect(
      readParkingUpload(multipart(submissionLimits.photoBytes + 1)),
    ).rejects.toMatchObject({
      response: { code: submissionError.uploadTooLarge },
    });
  });

  it('rejects an unexpected file field while the parser is active', async () => {
    await expect(
      readParkingUpload(multipart(10, 'extra-file')),
    ).rejects.toMatchObject({
      response: { code: submissionError.invalidInput },
    });
  });
});
