import {
  submissionError,
  type PhotoPlaceholder,
} from '@bike-parking/contracts';
import { UnprocessableEntityException } from '@nestjs/common';
import { encode } from 'blurhash';
import sharp from 'sharp';

const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const maxPixels = 32_000_000;

function isAnimatedPng(input: Buffer) {
  for (let offset = 8; offset + 12 <= input.length;) {
    const length = input.readUInt32BE(offset);
    const type = input.toString('ascii', offset + 4, offset + 8);
    if (type === 'acTL') return true;
    if (type === 'IEND') return false;
    offset += length + 12;
  }
  return false;
}

function isMultiPictureJpeg(input: Buffer) {
  for (let offset = 2; offset + 4 <= input.length;) {
    if (input[offset] !== 0xff) break;
    const marker = input[offset + 1];
    if (marker === 0xff) {
      offset++;
      continue;
    }
    if (marker === 0xda || marker === 0xd9) break;
    const length = input.readUInt16BE(offset + 2);
    if (length < 2) break;
    if (
      marker === 0xe2 &&
      length >= 6 &&
      input.toString('latin1', offset + 4, offset + 8) === 'MPF\0'
    ) {
      return true;
    }
    offset += length + 2;
  }
  return false;
}

async function photoPlaceholder(image: Buffer): Promise<PhotoPlaceholder> {
  const { data, info } = await sharp(image)
    .resize(32, 32, { fit: 'inside' })
    .toColourspace('srgb')
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const [x, y] = width >= height ? [4, 3] : [3, 4];
  return {
    blurhash: encode(new Uint8ClampedArray(data), width, height, x, y),
    width,
    height,
  };
}

export async function processPhoto(input: Buffer) {
  const png = input.subarray(0, 8).equals(pngSignature);
  const jpeg = input[0] === 0xff && input[1] === 0xd8 && input[2] === 0xff;
  if (
    (!png && !jpeg) ||
    (png && isAnimatedPng(input)) ||
    (jpeg && isMultiPictureJpeg(input))
  ) {
    throw new UnprocessableEntityException({
      code: submissionError.unsupportedPhoto,
    });
  }

  const image = sharp(input, {
    limitInputPixels: maxPixels,
    failOn: 'warning',
  });
  try {
    const { width, height, format, pages } = await image.metadata();
    if (format !== (png ? 'png' : 'jpeg') || (pages ?? 1) !== 1) {
      throw new UnprocessableEntityException({
        code: submissionError.unsupportedPhoto,
      });
    }
    const short = Math.min(width, height);
    const long = Math.max(width, height);
    if (
      short < 480 ||
      long > 8192 ||
      width * height > maxPixels ||
      long > short * 4
    ) {
      throw new UnprocessableEntityException({
        code: submissionError.photoDimensions,
      });
    }
    const full = await image
      .timeout({ seconds: 10 })
      .autoOrient()
      .resize(2048, 2048, { fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 85 })
      .toBuffer();
    const thumbnail = await sharp(full)
      .resize(480, 480, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 78 })
      .toBuffer();
    return { full, thumbnail, placeholder: await photoPlaceholder(thumbnail) };
  } catch (error) {
    if (error instanceof UnprocessableEntityException) throw error;
    if (error instanceof Error && error.message.includes('pixel limit')) {
      throw new UnprocessableEntityException({
        code: submissionError.photoDimensions,
      });
    }
    throw new UnprocessableEntityException({
      code: submissionError.invalidPhoto,
    });
  }
}
