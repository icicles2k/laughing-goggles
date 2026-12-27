import { PendingWord } from '../db.js';
import { addWord, isFiltered } from './words.js';
import { announce, command, confirm, executor, fail, isAdmin, plural, remove, sendTemp } from '../util.js';

/** approve, deny, approveall and denyall only differ in what happens and how many entries it happens to. */
export function reviewCommand(name: string, approve: boolean, all: boolean) {
  const verb = approve ? 'Approve' : 'Deny';
  return command(
    {
      name,
      group: 'Manager',
      staffOnly: true,
      description: `${approve ? 'Approves' : 'Denies'} ${all ? 'every suggested word' : 'a suggested word'}. Senior staff only.`,
      usage: all ? name : `${name} [ID]`
    },
    async (message, args) => {
      if (!isAdmin(await executor(message))) return remove(message);
      const { guildId } = message;
      const id = all ? null : ((await args.pickResult('string')).unwrapOr(null) ?? fail('You must provide the ID of the word (see `viewlist`).'));
      const entries = await PendingWord.find({ guildId, ...(id && { _id: id.toUpperCase() }) }).lean();
      if (!entries.length) fail(all ? 'There are no words waiting for approval.' : 'No suggested word was found with that ID.');
      if (all && !(await confirm(message, `${verb} all ${plural(entries.length, 'suggested word')}?`))) return sendTemp(message, 'Cancelled.');

      if (approve) {
        for (const entry of entries) {
          if (!(await isFiltered(guildId, entry.word!))) await addWord(guildId, entry.word!, !!entry.severe);
        }
      }
      await PendingWord.deleteMany({ _id: { $in: entries.map((e) => e._id) } });
      await announce(message, `${approve ? 'Approved' : 'Denied'} ${plural(entries.length, 'word')}.`);
    }
  );
}
