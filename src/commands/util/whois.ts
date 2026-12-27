import { findAlts } from '../../moderation.js';
import { embed } from '../../templates.js';
import { command, executor, pickMember, truncate, unix } from '../../util.js';

export const Whois = command({ name: 'whois', aliases: ['ui'], group: 'Util', description: 'Returns detailed information on a user.', usage: 'whois <user>' }, async (message, args) => {
  const member = args.finished ? await executor(message) : await pickMember(args, message.guild, 'look up');
  const { user } = member;
  const roles = member.roles.cache.filter((r) => r.id !== message.guildId).sort((a, b) => b.position - a.position).map(String).join(', ');
  const alts = await findAlts(message.guildId, member.id);
  const gap: [string, string, boolean] = ['\u200B', '\u200B', true];
  await message.channel.send({
    embeds: [
      embed({
        color: member.roles.highest.color,
        author: { name: user.username, iconURL: user.displayAvatarURL() },
        thumbnail: user.displayAvatarURL(),
        description: `<@${member.id}>`,
        rows: [
          ['Username', user.username, true],
          ['ID', member.id, true],
          gap,
          ['Creation Date', `<t:${unix(user.createdTimestamp)}:F>`, true],
          ['Server Join Date', member.joinedTimestamp ? `<t:${unix(member.joinedTimestamp)}:F>` : 'Unknown', true],
          gap,
          ['Roles', truncate(roles, 1024) || 'No roles found.'],
          ['Alts', alts.map((id) => `<@${id}>`).join(', ')]
        ]
      })
    ],
    allowedMentions: { parse: [] }
  });
});
