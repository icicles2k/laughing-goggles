import { embed } from '../../templates.js';
import { command, pickUser } from '../../util.js';

export const Avatar = command({ name: 'avatar', aliases: ['av'], group: 'Util', description: 'Returns the avatar of a user.', usage: 'avatar <user>' }, async (message, args) => {
  const user = args.finished ? message.author : await pickUser(args, 'look up');
  await message.channel.send({
    embeds: [embed({ author: { name: user.username, iconURL: user.displayAvatarURL() }, image: user.displayAvatarURL({ size: 4096 }) })]
  });
});
