import { afkMap, clearAfk } from '../../db.js';
import { code } from '../../templates.js';
import { announce, command, executor, fail, isAdmin, pickUser, remove } from '../../util.js';

export const ResetAfk = command(
  { name: 'resetafk', group: 'Afk', staffOnly: true, flags: ['all'], description: "Removes a user's AFK status.", usage: 'resetafk [user] | resetafk --all' },
  async (message, args) => {
    if (args.getFlags('all')) {
      if (!isAdmin(await executor(message))) return remove(message);
      const count = await clearAfk(message.guildId);
      return announce(message, `Cleared ${code(count)} AFK status${count === 1 ? '' : 'es'}.`);
    }
    const user = await pickUser(args, 'reset the AFK of');
    if (!(await afkMap(message.guildId))[user.id]) fail('This user is not AFK.');
    await clearAfk(message.guildId, user.id);
    await announce(message, `Removed the AFK status for <@${user.id}>.`);
  }
);
