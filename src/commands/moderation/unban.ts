import { command, fail, noop, pickReason, pickUser } from '../../util.js';
import { act } from '../../helpers/act.js';

export const Unban = command(
  {
    name: 'unban',
    aliases: ['unbanish'],
    group: 'Moderation',
    staffOnly: true,
    description: 'Unbans a target.',
    usage: 'unban [user] [reason]',
    examples: ['unban 792168652563808306 enough time passed']
  },
  async (message, args) => {
    const user = await pickUser(args, 'unban');
    const reason = await pickReason(args);
    if (!(await message.guild.bans.fetch({ user: user.id, force: true }).catch(noop))) fail('The target is not banned.');
    await act(message, 'UNBAN', 'Unbanned', { user, reason });
  }
);
