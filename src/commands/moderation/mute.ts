import { assertCanModerate, command, executor, fail, MAX_TIMEOUT, parseDuration, pickMember, pickReason } from '../../util.js';
import { act } from '../../helpers/act.js';

export const Mute = command(
  {
    name: 'mute',
    aliases: ['m', 'shut', 'stfu', 'timeout'],
    group: 'Moderation',
    staffOnly: true,
    description: 'Mutes a target.',
    usage: 'mute [user] [duration] [reason]',
    examples: ['mute 792168652563808306 6h 3 strikes']
  },
  async (message, args) => {
    const member = await pickMember(args, message.guild, 'mute');
    assertCanModerate(await executor(message), member, 'mute', 'moderatable');
    const input = (await args.pickResult('string')).unwrapOr(null) ?? fail('You must provide a duration.');
    const durationMs = parseDuration(input) ?? fail('You must provide a valid duration (eg. `10s`, `30m`, `6h`, `2d`).');
    if (durationMs > MAX_TIMEOUT) fail('You cannot set a duration longer than 28 days.');
    const reason = await pickReason(args);
    if (member.isCommunicationDisabled()) fail('This target is already muted.');
    await act(message, 'MUTE', 'Muted', { user: member.user, member, reason, durationMs });
  }
);
