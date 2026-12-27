import { randomBytes } from 'node:crypto';
import { PendingWord } from '../../db.js';
import { addWord, isFiltered, pickWord } from '../../helpers/words.js';
import { logAction, who } from '../../templates.js';
import { command, fail, isOwner, remove, sendTemp } from '../../util.js';

export const AddWord = command(
  {
    name: 'addword',
    group: 'Manager',
    staffOnly: true,
    flags: ['severe'],
    description: 'Adds a word to the filter (--severe mutes instead of warning). Owners add it straight away; other staff suggest it for approval.',
    usage: 'addword [word] [--severe]',
    examples: ['addword badword', 'addword another bad phrase --severe']
  },
  async (message, args) => {
    const severe = args.getFlags('severe');
    const word = await pickWord(args);
    await remove(message); // the command itself contains the word
    const { guildId, author } = message;
    if (await isFiltered(guildId, word)) fail(`||${word}|| is already on the filter list.`);
    if (isOwner(author.id)) {
      await addWord(guildId, word, severe);
      return sendTemp(message, `Added ||${word}|| to the ${severe ? 'severe' : 'filtered'} list.`, 5000);
    }
    if (await PendingWord.exists({ guildId, word })) fail(`||${word}|| is already waiting for approval.`);
    const { _id } = await PendingWord.create({ _id: randomBytes(4).toString('hex').toUpperCase(), guildId, word, severe, suggestedBy: author.id });
    await logAction(message.guild, 'Word Waiting For Approval', [
      ['Suggested by', who(author.id), true],
      ['Type', severe ? 'Severe (mute)' : 'Filtered (warn)', true],
      ['Word', `||${word}||`],
      ['ID', `\`${_id}\` (use approve or deny)`]
    ]);
    await sendTemp(message, `Sent ||${word}|| for approval (ID \`${_id}\`).`, 5000);
  }
);
