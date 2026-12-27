import { logAction, who } from '../templates.js';
import { announce, assertCanModerate, command, executor, fail, pickMember } from '../util.js';

export function roleCommand(name: 'addrole' | 'rmrole', aliases: string[]) {
  const adding = name === 'addrole';
  const verb = adding ? 'add' : 'remove';
  return command(
    {
      name,
      aliases,
      group: 'Moderation',
      staffOnly: true,
      description: adding ? 'Adds a role to a user.' : 'Removes a role from a user.',
      usage: `${name} [user] [role]`,
      examples: [`${name} 1537241823267791008 Madridistas`]
    },
    async (message, args) => {
      const by = await executor(message);
      const member = await pickMember(args, message.guild, `${verb} a role on`);
      assertCanModerate(by, member, `${verb} a role on`, 'manageable', true);
      if (args.finished) fail(`You must provide a role to ${verb}.`);
      const role = (await args.restResult('role')).unwrapOr(null) ?? fail('I cannot find that role.');
      if (role.id === message.guildId || role.managed) fail(`You cannot ${verb} this role.`);
      if (member.roles.cache.has(role.id) === adding) fail(`This user ${adding ? 'already has' : 'does not have'} the **${role.name}** role.`);
      if (by.id !== message.guild.ownerId && role.position >= by.roles.highest.position) fail(`You cannot ${verb} this role due to hierarchy.`);
      if (!role.editable) fail(`I cannot ${verb} this role due to hierarchy.`);
      await member.roles[verb](role, `Role ${verb} by ${message.author.username}`);
      await announce(message, `${adding ? 'Added' : 'Removed'} the **${role.name}** role ${adding ? 'to' : 'from'} <@${member.id}>.`);
      await logAction(message.guild, adding ? 'Role Added' : 'Role Removed', [
        ['User', who(member.id), true],
        ['Moderator', who(message.author.id), true],
        ['Role', `<@&${role.id}> (${role.id})`]
      ]);
    }
  );
}
