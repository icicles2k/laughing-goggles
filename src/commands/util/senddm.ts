import { embed } from '../../templates.js';
import { announce, command, fail, pickUser, sendDm } from '../../util.js';

export const SendDm = command(
  { name: 'senddm', aliases: ['dm'], group: 'Util', staffOnly: true, description: 'Sends a target a private message.', usage: 'senddm [user] [message]' },
  async (message, args) => {
    const user = await pickUser(args, 'message');
    if (user.bot) fail('You cannot send a message to a bot.');
    const text = (await args.restResult('string')).unwrapOr('').trim();
    if (!text) fail('You must provide a message to send.');
    if (text.length > 1800) fail('Your message is too long.');
    const sent = await sendDm(user, embed({ author: message.client, title: `You received a message from the ${message.guild.name} moderators.`, description: text }));
    if (!sent) fail('I cannot message this target.');
    await announce(message, `<@${user.id}>, check your DMs.`);
  }
);
