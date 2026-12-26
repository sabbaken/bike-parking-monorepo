import { submissionError } from '@bike-parking/contracts';
import { i18n } from '@bike-parking/i18n';

type ErrorName = keyof typeof submissionError;
const errorNames = Object.keys(submissionError) as ErrorName[];

/** Explains an error code from the server, if there is something to say about it. */
export function submissionMessage(code?: string) {
  const name = errorNames.find((key) => submissionError[key] === code);
  if (!name || name === 'invalidInput' || name === 'duplicate') return;
  return i18n.t(`submission.errors.${name}`);
}
