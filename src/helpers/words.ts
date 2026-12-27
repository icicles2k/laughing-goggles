import { normalizeWord } from '../automod.js';
import { guildConfig, updateConfig } from '../db.js';
import { fail, restText } from '../util.js';
import type { Args } from '@sapphire/framework';

export async function pickWord(args: Args): Promise<string> {
  const word = normalizeWord(await restText(args));
  if (!word) fail('You must provide a word or phrase.');
  if (!/^[a-z0-9 ]{2,40}$/.test(word)) fail('Use 2 to 40 letters, numbers and spaces.');
  return word;
}

export async function isFiltered(guildId: string, word: string): Promise<boolean> {
  const { severe, filtered } = await guildConfig(guildId);
  return severe.includes(word) || filtered.includes(word);
}

export const addWord = (guildId: string, word: string, severe: boolean) =>
  updateConfig(guildId, { $addToSet: { [severe ? 'severe' : 'filtered']: word } });
