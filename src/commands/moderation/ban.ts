import { assertCanModerate, command, executor, fail, fetchMember, noop, pickReason, pickUser } from '../../util.js';
import { act } from '../../helpers/act.js';
import { type User } from 'discord.js';

export const Ban = command(
  {
    name: 'ban',
    aliases: ['b', 'banish'],
    group: 'Moderation',
    staffOnly: true,
    description: 'Bans a target.',
    usage: 'ban [user] [reason]',
    examples: ['ban 792168652563808306 5 strikes']
  },
  async (message, args) => {
    const by = await executor(message);
    const user: User = await pickUser(args, 'ban');
    const member = await fetchMember(message.guild, user.id);
    if (member) assertCanModerate(by, member, 'ban', 'bannable');
    else if (user.id === by.id) fail('You cannot ban yourself.');
    const reason = await pickReason(args);
    if (await message.guild.bans.fetch({ user: user.id, force: true }).catch(noop)) fail('This target is already banned.');
    await act(message, 'BAN', 'Banned', { user, member, reason, deleteMessageSeconds: 86_400 });
  }
);
