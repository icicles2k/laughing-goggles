import { Infraction, locked } from '../../db.js';
import { dmEmbed } from '../../templates.js';
import {
  announce,
  assertCanModerate,
  command,
  duration,
  executor,
  fail,
  fetchMember,
  MAX_TIMEOUT,
  parseDuration,
  restText,
  sendDm,
  truncate
} from '../../util.js';
import { findCase, staffCase } from '../../helpers/find-case.js';

export const Duration = command(
  {
    ...staffCase,
    name: 'duration',
    aliases: ['muteduration', 'mutetime'],
    description: "Changes the duration of a target's mute.",
    usage: 'duration [id] [duration] <reason>',
    examples: ['duration 1537241823267791008 6h', 'duration 1537241823267791008 +30m']
  },
  async (message, args) => {
    const record = await findCase(message, args);
    if (record.type !== 'MUTE') fail('That infraction is not a mute.');
    const member = (await fetchMember(message.guild, record.userId)) ?? fail('Invalid ID. The target may not be in the server.');
    assertCanModerate(await executor(message), member, 'change the mute of', 'moderatable');

    const raw = (await args.pickResult('string')).unwrapOr(null) ?? fail('You must provide a new duration.');
    const sign = raw.startsWith('+') ? 1 : raw.startsWith('-') ? -1 : 0;
    const amount = parseDuration(sign ? raw.slice(1) : raw) ?? fail('You must provide a valid duration.');
    const reason = await restText(args);
    if (!member.isCommunicationDisabled()) fail('This target is not muted.');

    const remaining = Math.max(0, member.communicationDisabledUntil!.getTime() - Date.now());
    const next = sign ? remaining + sign * amount : amount;
    if (next < 1000) fail('You must set a duration greater than a second.');
    if (next > MAX_TIMEOUT) fail('You cannot set a duration longer than 28 days.');

    const ran = await locked(`duration:${member.id}`, async () => {
      await member.timeout(next, truncate(`Mute duration changed by ${message.author.username}${reason && `: ${reason}`}`, 512));
      await Infraction.updateOne(
        { _id: record._id },
        { duration: Date.now() - record.createdAt.getTime() + next, endsAt: new Date(Date.now() + next), endNotified: false }
      );
      await announce(message, `Updated duration for <@${member.id}>. (${duration(next)})`);
      await sendDm(member.user, dmEmbed(message.guild, 'DURATION', reason || 'No reason provided.', record._id, [['Expires', duration(next)]]));
    });
    if (!ran) fail('Whoops! Double duration change prevented.');
  }
);
