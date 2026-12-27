import { newId } from '../../moderation.js';
import { code } from '../../templates.js';
import { announce, command, executor, fail, pickMember } from '../../util.js';

export const Bean = command(
  { name: 'bean', group: 'Fun', staffOnly: true, cooldown: 900, description: 'Beans a member (just for fun, nothing actually happens).', usage: 'bean [user]' },
  async (message, args) => {
    const by = await executor(message);
    const member = await pickMember(args, message.guild, 'bean');
    if (member.id === by.id) fail('You cannot bean yourself.');
    if (member.roles.highest.position > by.roles.highest.position) fail('You cannot bean the superior overlords.');
    await announce(message, `**${member.user.username}** has been **beaned** | ${code(newId())}`);
  }
);
