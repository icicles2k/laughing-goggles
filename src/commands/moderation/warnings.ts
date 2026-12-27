import { Infraction, type Type } from '../../db.js';
import { code, embed, LABEL } from '../../templates.js';
import { command, executor, fail, isStaff, noop, paginate, pickUser, truncate, unix } from '../../util.js';

const FILTERS: [Type, string[]][] = [
  ['WARN', ['w', 'warns', 'onlywarns']],
  ['NOTE', ['n', 'notes']],
  ['VERBAL', ['v', 'verbals']]
];

export const Warnings = command(
  {
    name: 'warnings',
    aliases: ['warns', 'modlogs', 'infractions', 'punishments', 'cases', 'h', 'hist', 'history'],
    group: 'Moderation',
    description: "Shows a user's infractions.",
    flags: ['a', 'automod', 'hidemods', 'hm', ...FILTERS.flatMap(([, flags]) => flags)],
    usage: 'warnings [user] [--automod] [--warns] [--notes] [--verbals] [--hidemods]'
  },
  async (message, args) => {
    const automod = args.getFlags('a', 'automod');
    const types = FILTERS.filter(([, flags]) => args.getFlags(...flags)).map(([type]) => type);
    const staff = isStaff(await executor(message));
    const target = args.finished ? message.author : await pickUser(args, 'view');
    if (!staff && target.id !== message.author.id) fail('You can only view your own infractions.');

    const list = await Infraction.find({
      guildId: message.guildId,
      userId: target.id,
      ...(automod && { source: 'AUTOMOD' }),
      ...(types.length && { type: { $in: types } })
    })
      .sort({ createdAt: 1 })
      .lean();
    const label = [automod && 'automod', types.map((t) => t.toLowerCase()).join('/')].filter(Boolean).join(' ');
    const filters = label && `${label} `;
    if (!list.length) return message.reply(`${target.id === message.author.id ? 'You have' : `${target.username} has`} no ${filters}strikes.`);

    const names = new Map<string, string>();
    if (staff && !args.getFlags('hidemods', 'hm')) {
      await Promise.all(
        [...new Set(list.map((i) => i.moderatorId))].map(async (id) => names.set(id, (await message.client.users.fetch(id).catch(noop))?.username ?? 'Unknown'))
      );
    }

    const pages = Array.from({ length: Math.ceil(list.length / 10) }, (_, page) =>
      embed({
        author: { name: target.username, iconURL: target.displayAvatarURL() },
        description: `Showing all ${filters}infractions for <@${target.id}>.`,
        // Long reasons are trimmed so ten entries stay inside Discord's 6,000 character limit.
        rows: list.slice(page * 10, page * 10 + 10).map((i) => {
          const expired = i.expiresAt && i.expiresAt.getTime() <= Date.now() ? ' *(expired)*' : '';
          return [
            `ID: ${code(i._id)} | Moderator: ${names.get(i.moderatorId) ?? 'Hidden'}`,
            `**${LABEL(i.type)}** - ${truncate(i.reason, 450)} - <t:${unix(i.createdAt)}:R>${expired}`
          ];
        })
      })
    );
    await paginate(message, pages);
  }
);
