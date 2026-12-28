import { submissionError } from '@bike-parking/contracts';
import { isBlurhashValid } from 'blurhash';
import sharp from 'sharp';
import { processPhoto } from './photo-processing';

const image = (width: number, height: number) =>
  sharp({
    create: { width, height, channels: 3, background: '#325762' },
  });

describe('processPhoto', () => {
  it('applies orientation, produces bounded variants and removes metadata', async () => {
    const input = await image(2600, 1300)
      .withMetadata({ orientation: 6 })
      .jpeg()
      .toBuffer();
    const { full, thumbnail } = await processPhoto(input);
    const fullInfo = await sharp(full).metadata();
    const thumbInfo = await sharp(thumbnail).metadata();
    expect(fullInfo).toMatchObject({
      format: 'jpeg',
      width: 1024,
      height: 2048,
    });
    expect(fullInfo.exif).toBeUndefined();
    expect(fullInfo.orientation).toBeUndefined();
    expect(thumbInfo).toMatchObject({
      format: 'jpeg',
      width: 240,
      height: 480,
    });
  });

  it('accepts a static PNG at the minimum dimension', async () => {
    const input = await image(480, 480).png().toBuffer();
    const { full } = await processPhoto(input);
    expect(await sharp(full).metadata()).toMatchObject({
      format: 'jpeg',
      width: 480,
      height: 480,
    });
  });

  it('makes a placeholder with the proportions of the photo', async () => {
    const color = await image(1600, 1200).jpeg().toBuffer();
    const gray = await image(1200, 1600).grayscale().jpeg().toBuffer();
    const landscape = (await processPhoto(color)).placeholder;
    const portrait = (await processPhoto(gray)).placeholder;
    expect(landscape).toMatchObject({ width: 32, height: 24 });
    expect(portrait).toMatchObject({ width: 24, height: 32 });
    expect(isBlurhashValid(landscape.blurhash).result).toBe(true);
    expect(isBlurhashValid(portrait.blurhash).result).toBe(true);
  });

  it('rejects unsupported, truncated and out-of-bounds inputs', async () => {
    const jpeg = await image(480, 720).jpeg().toBuffer();
    await expect(
      processPhoto(Buffer.from('not an image')),
    ).rejects.toMatchObject({
      response: { code: submissionError.unsupportedPhoto },
    });
    await expect(
      processPhoto(jpeg.subarray(0, jpeg.length - 16)),
    ).rejects.toMatchObject({
      response: { code: submissionError.invalidPhoto },
    });
    const skinny = await image(480, 1921).png().toBuffer();
    await expect(processPhoto(skinny)).rejects.toMatchObject({
      response: { code: submissionError.photoDimensions },
    });
  });
});
