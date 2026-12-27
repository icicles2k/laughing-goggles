import { clearAlts } from '../../moderation.js';
import { code, logAction, who } from '../../templates.js';
import { announce, command, executor, fail, isAdmin, pickUser, remove } from '../../util.js';

export const ClearAlts = command(
  { name: 'clearalts', group: 'Alts', staffOnly: true, description: 'Unlinks a user from their alts.', usage: 'clearalts [user]' },
  async (message, args) => {
    if (!isAdmin(await executor(message))) return remove(message);
    const user = await pickUser(args, 'clear the alts of');
    const count = await clearAlts(message.guildId, user.id);
    if (!count) fail(`<@${user.id}> has no alt accounts linked.`);
    await announce(message, `Removed ${code(count)} alt${count === 1 ? '' : 's'}.`);
    await logAction(message.guild, 'Alts Cleared', [['User', who(user.id), true], ['Moderator', who(message.author.id), true], ['Alts', code(count)]]);
  }
);
