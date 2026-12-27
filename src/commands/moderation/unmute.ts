import { command, fail, pickMember, pickReason } from '../../util.js';
import { act } from '../../helpers/act.js';

export const Unmute = command(
  {
    name: 'unmute',
    aliases: ['unshut', 'unstfu', 'untimeout'],
    group: 'Moderation',
    staffOnly: true,
    description: 'Unmutes a target.',
    usage: 'unmute [user] [reason]',
    examples: ['unmute 792168652563808306 enough time passed']
  },
  async (message, args) => {
    const member = await pickMember(args, message.guild, 'unmute');
    const reason = await pickReason(args);
    if (!member.isCommunicationDisabled()) fail('This target is not muted.');
    await act(message, 'UNMUTE', 'Unmuted', { user: member.user, member, reason });
  }
);
