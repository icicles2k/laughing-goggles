import { type Client, EmbedBuilder, type Guild } from 'discord.js';
import { env } from './config.js';
import type { InfractionDoc, Type } from './db.js';
import { duration, truncate, unix } from './util.js';

export const Colors = {
  orange: 0xc58954,
  black: 0x3b3b41,
  info: 0xa4bf8d,
  success: 0x10b77f,
  main: 0x5393c8,
  warning: 0xfcd44f,
  danger: 0xeb4034
} as const;

/** [name, value, inline]. Rows with an empty value are skipped. */
export type Row = [name: string, value: string | null | undefined | false, inline?: boolean];

interface Template {
  color?: number;
  title?: string;
  description?: string;
  rows?: Row[];
  /** Pass the client to use the bot as the author, or give a name and icon. */
  author?: Client | { name: string; iconURL?: string };
  image?: string;
  thumbnail?: string;
}

export function embed({ color = Colors.main, title, description, rows = [], author, image, thumbnail }: Template): EmbedBuilder {
  const e = new EmbedBuilder().setColor(color);
  if (title) e.setTitle(title);
  if (description) e.setDescription(description);
  if (image) e.setImage(image);
  if (thumbnail) e.setThumbnail(thumbnail);
  if (author) e.setAuthor('user' in author ? { name: author.user!.username, iconURL: author.user!.displayAvatarURL() } : author);
  for (const [name, value, inline = false] of rows) if (value) e.addFields({ name, value: truncate(value, 1024), inline });
  return e;
}

export const who = (id: string) => `<@${id}> (${id})`;
export const code = (value: unknown) => `**\`${value}\`**`;

export async function modLog(guild: Guild, message: EmbedBuilder): Promise<void> {
  try {
    const channel = await guild.channels.fetch(env.modLogChannel);
    if (channel?.isSendable()) await channel.send({ embeds: [message], allowedMentions: { parse: [] } });
  } catch (error) {
    console.warn(`Could not post to the mod-log in guild ${guild.id}:`, error);
  }
}

/** Mod-log entry for anything that is not an infraction. */
export const logAction = (guild: Guild, action: string, rows: Row[]) => modLog(guild, embed({ rows: [['Action', action], ...rows] }));

export const LABEL = (type: Type) => type[0] + type.slice(1).toLowerCase();

export const TYPE_COLOR: Record<Type, number> = {
  UNBAN: Colors.success,
  UNMUTE: Colors.success,
  NOTE: Colors.success,
  VERBAL: Colors.warning,
  WARN: Colors.warning,
  MUTE: Colors.warning,
  KICK: Colors.orange,
  FILESTRIKE: Colors.orange,
  BAN: Colors.danger
};

export function infractionEmbed(i: InfractionDoc, style: 'R' | 'F' = 'R'): EmbedBuilder {
  return embed({
    color: TYPE_COLOR[i.type],
    rows: [
      ['Action', LABEL(i.type) + (i.source === 'AUTOMOD' ? ' [Automod]' : '')],
      ['Moderator', who(i.moderatorId), true],
      ['Target', who(i.userId), true],
      ['Reason', i.reason],
      ['Message', i.content],
      ['Duration', i.duration != null && duration(i.duration)],
      ['Expires', i.expiresAt && `<t:${unix(i.expiresAt)}:${style}>`],
      ['ID', code(i._id), true],
      ['Date', `<t:${unix(i.createdAt)}:${style}>`, true]
    ]
  });
}

// Every DM the bot sends about a punishment. {server} is replaced with the server name.
export const DM = {
  WARN: { title: "You've been warned in {server}.", color: Colors.warning, description: 'You received a warning, further infractions may result in an escalated punishment.' },
  MUTE: { title: "You've been muted in {server}.", color: Colors.warning },
  UNMUTE: { title: "You've been unmuted in {server}.", color: Colors.success },
  KICK: { title: "You've been kicked from {server}.", color: Colors.orange, description: 'You may rejoin the server, but further infractions may result in escalated punishments.' },
  BAN: { title: "You've been banned from {server}.", color: Colors.danger },
  DURATION: { title: 'Your duration was changed in {server}.', color: Colors.success },
  REASON: { title: 'Your reason was changed in {server}.', color: Colors.success }
} satisfies Record<string, { title: string; color: number; description?: string }>;

export function dmEmbed(guild: Guild, key: keyof typeof DM, reason: string, id: string, extra: Row[] = []): EmbedBuilder {
  const template: { title: string; color: number; description?: string } = DM[key];
  return embed({
    ...template,
    title: template.title.replace('{server}', guild.name),
    author: guild.client,
    rows: [['Reason', reason], ...extra, ['ID', code(id)]]
  });
}
