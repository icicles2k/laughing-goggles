import { updateConfig } from '../../db.js';
import { isFiltered, pickWord } from '../../helpers/words.js';
import { command, fail, remove, sendTemp } from '../../util.js';

export const RemoveWord = command(
  { name: 'rmword', aliases: ['removeword'], group: 'Manager', ownerOnly: true, description: 'Removes a word from the filter.', usage: 'rmword [word]' },
  async (message, args) => {
    const word = await pickWord(args);
    await remove(message);
    if (!(await isFiltered(message.guildId, word))) fail(`||${word}|| is not on the filter list.`);
    await updateConfig(message.guildId, { $pull: { severe: word, filtered: word } });
    await sendTemp(message, `Removed ||${word}|| from the filter list.`, 5000);
  }
);
