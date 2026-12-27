import { Lock, locked } from '../db.js';
import { code, embed, logAction, who } from '../templates.js';
import { announce, command, confirm, fail, noop, restText, sendTemp } from '../util.js';
import { type Args } from '@sapphire/framework';
import {
  ChannelType,
  type Guild,
  type GuildBasedChannel,
  type Message,
  type NewsChannel,
  PermissionFlagsBits,
  type TextChannel
} from 'discord.js';

type Lockable = TextChannel | NewsChannel;

const isLockable = (c?: GuildBasedChannel | null): c is Lockable => c?.type === ChannelType.GuildText || c?.type === ChannelType.GuildAnnouncement;

async function lock(guild: Guild, channel: Lockable, by: string, reason: string): Promise<'done' | 'skipped' | 'failed'> {
  const everyone = guild.roles.everyone;
  if ((await Lock.exists({ _id: channel.id })) || !channel.permissionsFor(everyone).has(PermissionFlagsBits.SendMessages)) return 'skipped';
  if (!channel.manageable) return 'failed';
  const previous = channel.permissionOverwrites.cache.get(everyone.id)?.allow.has(PermissionFlagsBits.SendMessages) ? 'allow' : 'neutral';
  try {
    await channel.permissionOverwrites.edit(everyone, { SendMessages: false }, { reason });
  } catch {
    return 'failed';
  }
  await Lock.create({ _id: channel.id, guildId: guild.id, previous, lockedBy: by });
  return 'done';
}

async function unlock(guild: Guild, channel: Lockable, _by: string, reason: string): Promise<'done' | 'skipped' | 'failed'> {
  const record = await Lock.findById(channel.id).lean();
  if (!record) return 'skipped';
  try {
    await channel.permissionOverwrites.edit(guild.roles.everyone, { SendMessages: record.previous === 'allow' ? true : null }, { reason });
  } catch {
    return 'failed';
  }
  await Lock.deleteOne({ _id: channel.id });
  return 'done';
}

export function lockCommand(name: 'lock' | 'unlock') {
  const unlocking = name === 'unlock';
  const Verb = unlocking ? 'Unlocked' : 'Locked';
  const run = unlocking ? unlock : lock;

  return command(
    {
      name,
      group: 'Lockdowns',
      staffOnly: true,
      description: `${unlocking ? 'Unlocks' : 'Locks'} a channel or the server.`,
      flags: ['server'],
      usage: `${name} <channel> <reason> [--server]`,
      examples: [name, `${name} #general Raid`, `${name} --server Raid`]
    },
    async (message: Message<true>, args: Args) => {
      const { guild, author } = message;
      const server = args.getFlags('server');
      const picked = server ? null : (await args.pickResult('guildTextChannel')).unwrapOr(null);
      const reason = await restText(args);
      const audit = `${Verb} by ${author.username}${reason && `: ${reason}`}`.slice(0, 500);
      const notice = embed({
        author: message.client,
        title: `${server ? 'Server' : 'Channel'} ${Verb}`,
        description: unlocking
          ? `${server ? 'The server' : 'This channel'} was unlocked by a staff member.`
          : `${server ? 'The server' : 'This channel'} was locked by a staff member, **you are not muted!** More information will be sent shortly.`,
        rows: [['Reason', reason || 'No reason']]
      });
      const log = (action: string, extra: [string, string, boolean]) =>
        logAction(guild, action, [['Moderator', who(author.id), true], extra, ['Reason', reason || 'No reason']]);

      if (!server) {
        const channel = picked ?? message.channel;
        if (!isLockable(channel as GuildBasedChannel)) fail(`That channel cannot be ${name}ed.`);
        const target = channel as Lockable;
        let result = 'skipped';
        if (!(await locked(`lock:${target.id}`, async () => (result = await run(guild, target, author.id, audit))))) fail('Already working on that channel.');
        if (result === 'skipped') fail(unlocking ? 'That channel is not locked.' : 'That channel is already locked.');
        if (result === 'failed') fail(`Failed to ${name} this channel.`);
        await target.send({ embeds: [notice] }).catch(noop);
        await announce(message, `${Verb} <#${target.id}>.`);
        return log(`Channel ${Verb}`, ['Channel', `<#${target.id}> (${target.id})`, true]);
      }

      if (unlocking && !(await Lock.exists({ guildId: guild.id }))) fail('No channels are locked.');
      const warning = unlocking ? 'This will unlock EVERY channel locked by this bot.' : 'The ENTIRE server will go on lockdown.';
      if (!(await confirm(message, `${warning} Are you sure you want to continue?`))) return sendTemp(message, 'Cancelled.');

      const counts = { done: 0, skipped: 0, failed: 0 };
      const ran = await locked(`lockdown:${guild.id}`, async () => {
        const status = await message.reply(`${unlocking ? 'Unlocking' : 'Locking'} all channels..`);
        const channels = [...(await guild.channels.fetch()).values()].filter(isLockable);
        for (const channel of channels) {
          const result = await run(guild, channel, author.id, audit);
          counts[result]++;
          if (result === 'done') await channel.send({ embeds: [notice] }).catch(noop);
        }
        // Forget records for channels that no longer exist.
        if (unlocking) await Lock.deleteMany({ guildId: guild.id, _id: { $nin: channels.map((c) => c.id) } });
        await status.edit(
          counts.failed ? `${Verb} all channels except ${code(counts.failed)}. (Missing Permissions)` : `${Verb} all channels!`
        );
      });
      if (!ran) fail(`Whoops! Double lockdown prevented.`);
      await log(`Server ${Verb}`, ['Channels', code(counts.done), true]);
    }
  );
}
