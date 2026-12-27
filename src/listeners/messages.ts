import { Events, Listener } from '@sapphire/framework';
import type { Message, PartialMessage } from 'discord.js';
import { automod } from '../automod.js';
import { env } from '../config.js';
import { afkMap, clearAfk } from '../db.js';
import { Colors, embed, who, type Row } from '../templates.js';
import { noop, remove, truncate } from '../util.js';

async function afk(message: Message): Promise<void> {
  if (message.author.bot || !message.inGuild()) return;
  const statuses = await afkMap(message.guildId);
  const reply = (content: string) => message.reply({ content, allowedMentions: { parse: [], repliedUser: false } }).catch(noop);

  const own = statuses[message.author.id];
  // The grace period stops the ">afk" message itself from clearing the status.
  if (own && Date.now() - own.since > 3000) {
    await clearAfk(message.guildId, message.author.id);
    const welcome = await reply('Welcome back! I removed your AFK.');
    if (welcome) setTimeout(() => void remove(welcome), 8000);
  }
  for (const user of message.mentions.users.values()) {
    const status = statuses[user.id];
    if (status && user.id !== message.author.id && !user.bot) await reply(`<@${user.id}> is currently AFK, reason: **${status.reason}**`);
  }
}

export class MessageCreate extends Listener<typeof Events.MessageCreate> {
  public constructor(context: Listener.LoaderContext) {
    super(context, { name: 'messageCreate', event: Events.MessageCreate });
  }

  public override async run(message: Message) {
    await Promise.all([automod(message), afk(message)]);
  }
}

// ---- message logs ----
type Any = Message | PartialMessage;

async function log(message: Any, color: number, rows: Row[]): Promise<void> {
  const channel = await message.client.channels.fetch(env.messageLogChannel!).catch(noop);
  if (channel?.isSendable()) await channel.send({ embeds: [embed({ color, rows })], allowedMentions: { parse: [] } }).catch(noop);
}

const loggable = (m: Any) =>
  !!env.messageLogChannel && m.inGuild() && !m.author?.bot && !m.webhookId && !m.system && !m.content?.toLowerCase().startsWith(env.prefix.toLowerCase());

const origin = (m: Any): Row[] => [
  ['Author', m.author ? who(m.author.id) : 'Unknown (message was not cached)', true],
  ['Channel', `<#${m.channelId}> (${m.channelId})`, true]
];

export class MessageUpdate extends Listener<typeof Events.MessageUpdate> {
  public constructor(context: Listener.LoaderContext) {
    super(context, { name: 'messageUpdate', event: Events.MessageUpdate });
  }

  public override async run(before: Any, after: Any) {
    if (!loggable(after) || before.content === after.content || after.content === null) return;
    await log(after, Colors.main, [
      ['Action', 'Message Updated'],
      ...origin(after),
      ['Old Message', truncate(before.content || 'N/A', 1000)],
      ['New Message', truncate(after.content || 'N/A', 1000)],
      ['Jump', `[Jump to message](${after.url})`]
    ]);
  }
}

export class MessageDelete extends Listener<typeof Events.MessageDelete> {
  public constructor(context: Listener.LoaderContext) {
    super(context, { name: 'messageDelete', event: Events.MessageDelete });
  }

  public override async run(message: Any) {
    if (!loggable(message)) return;
    await log(message, Colors.danger, [
      ['Action', 'Message Deleted'],
      ...origin(message),
      ['Message', truncate(message.content || 'N/A', 1000)],
      ['Attachments', [...message.attachments.values()].map((file) => file.name).join(', ')]
    ]);
  }
}
