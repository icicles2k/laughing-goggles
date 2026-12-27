import { command, confirm, executor, fail, isTrial, sendTemp } from '../../util.js';

export const Slowmode = command(
  {
    name: 'slowmode',
    aliases: ['sm'],
    group: 'Moderation',
    staffOnly: true,
    description: 'Sets the slowmode of the current channel.',
    usage: 'slowmode <seconds>',
    examples: ['slowmode 30', 'slowmode +10', 'slowmode 0']
  },
  async (message, args) => {
    const { channel } = message;
    if (!('setRateLimitPerUser' in channel)) return fail('Slowmode cannot be changed in this channel.');
    const current = channel.rateLimitPerUser ?? 0;
    const input = (await args.pickResult('string')).unwrapOr(null);
    if (!input) return channel.send(`The current slowmode is **${current}** ${current === 1 ? 'second' : 'seconds'}.`);
    if (!/^[+-]?\d+$/.test(input)) fail('Please provide a valid number of seconds.');
    const seconds = /^[+-]/.test(input) ? current + Number(input) : Number(input);
    if (seconds < 0 || seconds > 21_600) fail('The slowmode must be between 0 and 21600 seconds.');
    if (seconds > 45 && isTrial(await executor(message))) {
      const ok = await confirm(message, "You are restricted to `45 seconds` as a trial moderator. If you've received permission from a higher up, press Confirm within `30 seconds`.");
      if (!ok) return sendTemp(message, 'Cancelled or timed out.');
    }
    await channel.setRateLimitPerUser(seconds, `Slowmode changed by ${message.author.username}`);
    await channel.send(seconds ? `Slowmode set to \`${seconds}\` ${seconds === 1 ? 'second' : 'seconds'}.` : 'Slowmode has been turned off, good luck!');
  }
);
