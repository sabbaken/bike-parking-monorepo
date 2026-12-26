import { objects, predicates } from 'friendly-words';
import { randomInt } from 'node:crypto';

function randomWord(words: string[]): string {
  const word = words[randomInt(words.length)];
  return word[0].toUpperCase() + word.slice(1);
}

/** Two words from a curated list, such as "Stormy Jellyfish". Nicknames may repeat. */
export function randomNickname(): string {
  return `${randomWord(predicates)} ${randomWord(objects)}`;
}
