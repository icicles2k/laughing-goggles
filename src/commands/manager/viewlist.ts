import { PendingWord } from '../../db.js';
import { Colors, embed } from '../../templates.js';
import { command, executor, fail, isAdmin, paginate, remove } from '../../util.js';

export const ViewList = command(
  { name: 'viewlist', aliases: ['pendingwords'], group: 'Manager', staffOnly: true, description: 'Shows the words waiting for approval. Senior staff only.' },
  async (message) => {
    if (!isAdmin(await executor(message))) return remove(message);
    const list = await PendingWord.find({ guildId: message.guildId }).sort({ createdAt: 1 }).lean();
    if (!list.length) fail('There are no words waiting for approval.');
    const lines = list.map((e) => `\`${e._id}\` ||${e.word}|| (${e.severe ? 'severe' : 'filtered'}) by <@${e.suggestedBy}>`);
    const pages = Array.from({ length: Math.ceil(lines.length / 8) }, (_, i) =>
      embed({ color: Colors.info, title: `Words waiting for approval (${list.length})`, description: lines.slice(i * 8, i * 8 + 8).join('\n') })
    );
    await paginate(message, pages);
  }
);
