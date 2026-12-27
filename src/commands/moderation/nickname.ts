import { announce, assertCanModerate, command, executor, pickMember, restText } from '../../util.js';

export const Nickname = command(
  { name: 'nickname', aliases: ['nick'], group: 'Moderation', staffOnly: true, description: "Changes a user's nickname.", usage: 'nickname [user] <nickname>' },
  async (message, args) => {
    const member = await pickMember(args, message.guild, 'change the nickname of');
    assertCanModerate(await executor(message), member, 'change the nickname of', 'manageable', true);
    const nickname = await restText(args, 32);
    await member.setNickname(nickname || null, `Changed by ${message.author.username}`);
    await announce(message, nickname ? `Nickname set to \`${nickname}\`.` : `Nickname for **${member.user.username}** reset.`);
  }
);
