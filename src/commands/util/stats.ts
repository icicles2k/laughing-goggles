import { command, duration } from '../../util.js';
import { version as sapphireVersion } from '@sapphire/framework';
import { version as djsVersion } from 'discord.js';
import { readFileSync } from 'node:fs';
import * as db from '../../db.js';

const { version } = JSON.parse(readFileSync(new URL('../../../package.json', import.meta.url), 'utf8')) as { version: string };

export const Stats = command({ name: 'stats', group: 'Util', staffOnly: true, description: "Shows the bot's statistics." }, async (message) => {
  const { client, guild } = message;
  const punishments = await db.Infraction.countDocuments({ guildId: guild.id, type: { $in: ['WARN', 'MUTE', 'KICK', 'FILESTRIKE', 'BAN'] } });
  const guilds = client.shard ? ((await client.shard.fetchClientValues('guilds.cache.size')) as number[]) : [client.guilds.cache.size];
  const stats = {
    uptime: duration(client.uptime),
    ping: `${Math.round(client.ws.ping)}ms`,
    shard: `${guild.shardId + 1}/${client.shard?.count ?? 1}`,
    totalGuilds: guilds.reduce((a, b) => a + b, 0),
    totalPunishments: punishments,
    botVersion: `v${version}`,
    nodeVersion: process.version,
    discordJsVersion: `v${djsVersion}`,
    sapphireJsVersion: `v${sapphireVersion}`
  };
  await message.channel.send(`\`\`\`json\n${JSON.stringify(stats, null, 2)}\n\`\`\``);
});
