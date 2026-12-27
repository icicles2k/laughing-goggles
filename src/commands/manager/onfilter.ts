import { guildConfig } from '../../db.js';
import { Colors, embed } from '../../templates.js';
import { command, fail, paginate } from '../../util.js';

/** Splits spoilered words into blocks that fit in an embed. */
function blocks(words: string[]): string[] {
  const out: string[] = [];
  for (const word of words) {
    const piece = `||${word}||`;
    if (out.length && out[out.length - 1].length + piece.length + 2 <= 3000) out[out.length - 1] += `, ${piece}`;
    else out.push(piece);
  }
  return out;
}

export const OnFilter = command(
  { name: 'onfilter', aliases: ['filterlist', 'words'], group: 'Manager', ownerOnly: true, description: 'Shows every word on the filter (behind spoilers).' },
  async (message) => {
    const { severe, filtered } = await guildConfig(message.guildId);
    const pages = (
      [
        ['Severe - instant mute', severe],
        ['Filtered - warn', filtered]
      ] as const
    ).flatMap(([label, words]) =>
      blocks([...words].sort()).map((block) => embed({ color: Colors.warning, title: `${label} (${words.length})`, description: block }))
    );
    if (!pages.length) fail('The filter list is empty.');
    await paginate(message, pages);
  }
);
