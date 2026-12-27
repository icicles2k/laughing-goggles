import { findAlts, linkAlts } from '../../moderation.js';
import { logAction, who } from '../../templates.js';
import { announce, command, fail, fetchMember, noop, pickUser, truncate } from '../../util.js';

export const Alt = command(
  { name: 'alt', aliases: ['alts'], group: 'Alts', staffOnly: true, description: 'Lists or links the alts of a user.', usage: 'alt [user] <alt>' },
  async (message, args) => {
    const { guild } = message;
    const user = await pickUser(args, 'look up the alts of');
    if (!args.finished) {
      const other = await pickUser(args, 'link');
      if (other.id === user.id) fail('You cannot link an account to itself.');
      if (!(await linkAlts(guild.id, user.id, other.id))) fail('Those accounts are already linked.');
      await announce(message, `Linked <@${other.id}> to <@${user.id}> as an alt.`);
      return logAction(guild, 'Account Linked', [['User', who(user.id)], ['Alt', who(other.id)], ['Moderator', who(message.author.id)]]);
    }
    const alts = await findAlts(guild.id, user.id);
    if (!alts.length) fail(`<@${user.id}> has no alt accounts linked.`);
    const lines = await Promise.all(
      alts.map(async (id) => {
        const status = (await fetchMember(guild, id)) ? 'in server' : (await guild.bans.fetch({ user: id, force: true }).catch(noop)) ? 'banned' : 'not in server';
        return `<@${id}> (\`${id}\`): ${status}`;
      })
    );
    await message.channel.send(truncate(`Alts of <@${user.id}>:\n-# ${lines.join(', ')}`, 2000));
  }
);
