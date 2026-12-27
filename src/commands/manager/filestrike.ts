import { env } from '../../config.js';
import { locked, StaffStrike } from '../../db.js';
import { newId } from '../../moderation.js';
import { Colors, embed, logAction, who } from '../../templates.js';
import { announce, assertCanModerate, command, executor, fail, isAdmin, isOwner, isStaff, pickMember, pickReason, remove, sendDm } from '../../util.js';

const LIMIT = 3;

export const FileStrike = command(
  {
    name: 'filestrike',
    aliases: ['strike'],
    group: 'Manager',
    staffOnly: true,
    description: `Files a strike against a staff member. At ${LIMIT} their staff roles are removed. Senior staff only.`,
    usage: 'filestrike [member] [reason]'
  },
  async (message, args) => {
    const by = await executor(message);
    if (!isAdmin(by)) return remove(message);
    const member = await pickMember(args, message.guild, 'strike');
    assertCanModerate(by, member, 'strike');
    if (isOwner(member.id)) fail('You cannot strike a bot owner.');
    if (!isStaff(member)) fail(`**${member.user.username}** is not a staff member.`);
    const reason = await pickReason(args);
    const filter = { guildId: message.guildId, userId: member.id, cleared: false };

    const ran = await locked(`strike:${member.id}`, async () => {
      await StaffStrike.create({ _id: newId(), ...filter, issuerId: message.author.id, reason });
      const strikes = await StaffStrike.countDocuments(filter);
      const reached = strikes >= LIMIT;
      const removed: string[] = [];
      const failed: string[] = [];
      if (reached) {
        const staffRoles = new Set([...env.staffRoles, ...env.trialRoles, ...env.seniorRoles]);
        for (const role of member.roles.cache.filter((r) => staffRoles.has(r.id)).values()) {
          const ok = role.editable && (await member.roles.remove(role, `Reached ${LIMIT} staff strikes`).then(() => true, () => false));
          (ok ? removed : failed).push(role.name);
        }
        // Strikes are only used up once every staff role is actually gone.
        if (!failed.length) await StaffStrike.updateMany(filter, { cleared: true });
      }

      const count = `${Math.min(strikes, LIMIT)}/${LIMIT}`;
      const sent = await sendDm(
        member.user,
        embed({
          color: reached ? Colors.danger : Colors.warning,
          title: 'You received a staff strike',
          description: reached
            ? `You have reached ${count} strikes, so your staff roles are being removed.`
            : `You now have ${count} strikes. At ${LIMIT} your staff roles are removed.`,
          rows: [['Reason', reason]]
        })
      );
      let text = `Filed strike **${count}** against <@${member.id}>.`;
      if (removed.length) text += ` Removed: ${removed.join(', ')}.`;
      if (failed.length) text += ` I could not remove: ${failed.join(', ')}.`;
      if (!sent) text += ' I could not DM them.';
      await announce(message, text);
      await logAction(message.guild, `Staff Strike ${count}`, [
        ['Staff member', who(member.id), true],
        ['Filed by', who(message.author.id), true],
        ['Reason', reason],
        ['Roles removed', removed.join(', ')],
        ['Could not remove', failed.join(', ')]
      ]);
    });
    if (!ran) fail('Whoops! Double strike prevented.');
  }
);
