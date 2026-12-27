import { Infraction, StaffStrike } from '../../db.js';
import { clearAlts, findAlts } from '../../moderation.js';
import { logAction, who } from '../../templates.js';
import { announce, command, confirm, executor, fail, isAdmin, isOwner, pickUser, plural, remove, sendTemp } from '../../util.js';

export const Wipe = command(
  {
    name: 'wipe',
    group: 'Manager',
    staffOnly: true,
    description: "Deletes a user's infractions, notes, staff strikes and alt links. Does not unmute or unban. Senior staff only.",
    usage: 'wipe [user]'
  },
  async (message, args) => {
    if (!isAdmin(await executor(message))) return remove(message);
    const user = await pickUser(args, 'wipe the record of');
    if (user.id === message.author.id && !isOwner(user.id)) fail('You cannot wipe your own record.');
    const filter = { guildId: message.guildId, userId: user.id };
    const [infractions, strikes, alts] = await Promise.all([
      Infraction.countDocuments(filter),
      StaffStrike.countDocuments(filter),
      findAlts(message.guildId, user.id)
    ]);
    if (!infractions && !strikes && !alts.length) fail('This user has no record to wipe.');
    const summary = `${plural(infractions, 'infraction')}, ${plural(strikes, 'staff strike')} and ${plural(alts.length, 'alt link')}`;
    const question = `This permanently deletes **${summary}** for <@${user.id}>. Running mutes and bans stay in place. Continue?`;
    if (!(await confirm(message, question))) return sendTemp(message, 'Cancelled.');

    await Promise.all([Infraction.deleteMany(filter), StaffStrike.deleteMany(filter), clearAlts(message.guildId, user.id)]);
    await announce(message, `Wiped the record of <@${user.id}>.`);
    await logAction(message.guild, 'Record Wiped', [['User', who(user.id), true], ['Wiped by', who(message.author.id), true], ['Removed', summary]]);
  }
);
