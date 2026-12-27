import { Colors, embed } from '../../templates.js';
import { command, fail, pickUser, sendDm, sendTemp } from '../../util.js';

const HOTLINES = embed({
  color: Colors.warning,
  author: { name: 'Suicide and Self-Harm Preventions' },
  title: 'We want you to know you are never alone.',
  description:
    "__**Suicide/Self-Harm Immediate 24/7 Hotlines:**__\n[USA Suicide Hotline](https://988lifeline.org/)\nPhone Number: 988\n\n[International Suicide Hotlines](https://findahelpline.com)\nThese hotlines are made available to those that do not reside in the United States currently. Look up the number on the list that correlates to your residency and call it. It will connect you to your country's suicide hotline."
});

export const SelfHarm = command(
  { name: 'selfharm', aliases: ['suicide', 'hotline'], group: 'Util', staffOnly: true, description: 'Sends a member a suicide prevention message.', usage: 'selfharm [user]' },
  async (message, args) => {
    const user = await pickUser(args, 'send the resources to');
    if (user.bot) fail('You cannot send this to a bot.');
    if (!(await sendDm(user, HOTLINES))) fail('I cannot message this user.');
    await sendTemp(message, 'Resources sent.');
  }
);
