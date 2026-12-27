import { redis } from '../../db.js';
import { command } from '../../util.js';

export const Reboot = command(
  { name: 'reboot', aliases: ['restart'], group: 'Util', staffOnly: true, description: 'Restarts every shard of the bot.' },
  async (message) => {
    console.log(`Reboot requested by ${message.author.username} (${message.author.id}).`);
    await message.channel.send('Rebooting...');
    // The new process reads this once it is online and posts "Rebooted in ...".
    await redis.set('reboot', JSON.stringify({ channelId: message.channelId, startedAt: Date.now() }), 'EX', 300);
    await message.client.shard?.respawnAll();
  }
);
