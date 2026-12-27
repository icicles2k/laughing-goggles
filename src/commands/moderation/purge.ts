import { code, logAction, who } from '../../templates.js';
import { command, executor, fail, plural, remove, sendTemp } from '../../util.js';
import { PermissionFlagsBits } from 'discord.js';

export const Purge = command(
  {
    name: 'purge',
    aliases: ['clear', 'prune'],
    group: 'Moderation',
    staffOnly: true,
    description: 'Deletes messages in a channel.',
    usage: 'purge [amount] <channel> <user>',
    examples: ['purge 20', 'purge 50 #general', 'purge 15 1537241823267791008']
  },
  async (message, args) => {
    const { guild, author } = message;
    if (args.finished) fail('You must provide a number of messages to delete.');
    const amount =
      (await args.pickResult('integer', { minimum: 1, maximum: 100 })).unwrapOr(null) ?? fail('You can delete between 1 and 100 messages.');
    const channel = (await args.pickResult('guildTextChannel')).unwrapOr(null) ?? message.channel;
    const userId = args.finished ? null : ((await args.pickResult('user')).unwrapOr(null)?.id ?? fail('Invalid user ID.'));

    if (!('bulkDelete' in channel) || channel.guildId !== guild.id) return fail('I cannot delete messages in that channel.');
    if (!channel.permissionsFor(await executor(message))?.has(PermissionFlagsBits.ViewChannel)) fail('You cannot view that channel.');
    const me = guild.members.me ?? (await guild.members.fetchMe());
    if (!channel.permissionsFor(me)?.has(['ViewChannel', 'ReadMessageHistory', 'ManageMessages'])) fail('I do not have permission to delete messages.');

    await remove(message);
    const cutoff = Date.now() - 14 * 86_400_000 + 60_000; // Discord cannot bulk delete older messages
    const found = (await channel.messages.fetch({ limit: 100 }))
      .filter((m) => m.id !== message.id && !m.pinned && m.createdTimestamp > cutoff && (!userId || m.author.id === userId))
      .first(amount);
    if (!found.length) fail('There are no messages for me to delete.');
    const { size } = await channel.bulkDelete(found, true);
    await sendTemp(message, `Deleted ${plural(size, 'message')} in <#${channel.id}>.`);
    await logAction(guild, 'Messages Purged', [
      ['Moderator', who(author.id), true],
      ['Channel', `<#${channel.id}> (${channel.id})`, true],
      ['Messages', code(size)]
    ]);
  }
);
