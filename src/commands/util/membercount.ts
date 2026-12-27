import { command } from '../../util.js';

export const MemberCount = command({ name: 'membercount', aliases: ['members'], group: 'Util', description: 'Shows how many members are in the server.' }, async (message) => {
  await message.reply(`There are currently ${message.guild.memberCount} members in **${message.guild.name}**!`);
});
