import { Infraction } from '../../db.js';
import { code, Colors, embed } from '../../templates.js';
import { announce, command, confirm, executor, fail, isAdmin, noop, pickUser, plural, sendDm, sendTemp } from '../../util.js';
import { findCase, staffCase } from '../../helpers/find-case.js';

export const RemovePunishment = command(
  {
    ...staffCase,
    name: 'rmpunish',
    aliases: ['rminfraction', 'removeinfraction', 'removepunish'],
    description: 'Removes an infraction record. Does not unmute or unban.',
    flags: ['all', 'silent'],
    usage: 'rmpunish [id] | rmpunish [user] --all'
  },
  async (message, args) => {
    const senior = isAdmin(await executor(message));
    const silent = args.getFlags('silent');
    const { guild, client } = message;
    const removed = (title: string, rest: { description?: string; rows?: [string, string][] }) =>
      embed({ color: Colors.success, author: client, title, ...rest });

    if (args.getFlags('all')) {
      if (!senior) fail('You cannot remove all infractions.');
      const user = await pickUser(args, 'remove infractions from');
      const filter = { guildId: guild.id, userId: user.id };
      const total = await Infraction.countDocuments(filter);
      if (!total) fail('This user has no strikes.');
      if (!(await confirm(message, `This will permanently delete ${code(total)} infraction(s). Are you sure you want to continue?`))) {
        return sendTemp(message, 'Cancelled.', 2000);
      }
      const { deletedCount } = await Infraction.deleteMany(filter);
      await announce(message, `Removed ${code(deletedCount)} infraction${deletedCount === 1 ? '' : 's'}.`);
      if (!silent) {
        const description = `${plural(deletedCount, 'infraction')} removed from your data. If you have any queries about other punishments, please DM an Admin.`;
        await sendDm(user, removed(`Your infractions were removed in ${guild.name}.`, { description }));
      }
      return;
    }

    const record = await findCase(message, args);
    if (!senior && !(await confirm(message, 'This will permanently delete this infraction. If a higher up has given you permission, press Confirm within **`30 seconds`**.'))) {
      return sendTemp(message, 'Cancelled or timed out.', 2000);
    }
    await Infraction.deleteOne({ _id: record._id });
    await message.channel.send('Infraction removed.');
    const user = silent ? null : await client.users.fetch(record.userId).catch(noop);
    if (user) await sendDm(user, removed(`One of your infractions was removed in ${guild.name}.`, { rows: [['ID', code(record._id)]] }));
  }
);
