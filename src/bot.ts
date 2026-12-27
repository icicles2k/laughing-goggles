import { LogLevel, SapphireClient } from '@sapphire/framework';
import { GatewayIntentBits, Options, Partials } from 'discord.js';
import { env } from './config.js';
import { connect, disconnect } from './db.js';

// One of these processes runs per shard. index.ts starts them.
const client = new SapphireClient({
  baseUserDirectory: import.meta.dirname,
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent],
  partials: [Partials.Channel, Partials.Message],
  defaultPrefix: env.prefix,
  caseInsensitiveCommands: true,
  caseInsensitivePrefixes: true,
  loadMessageCommandListeners: true,
  loadDefaultErrorListeners: false,
  allowedMentions: { parse: ['users'], repliedUser: false },
  logger: { level: { debug: LogLevel.Debug, warn: LogLevel.Warn, error: LogLevel.Error }[env.logLevel] ?? LogLevel.Info },
  // Keep memory small: cache only what the bot reads.
  makeCache: Options.cacheWithLimits({
    ...Options.DefaultMakeCacheSettings,
    MessageManager: 100,
    ReactionManager: 0,
    PresenceManager: 0,
    VoiceStateManager: 0,
    GuildScheduledEventManager: 0
  })
});

process.on('unhandledRejection', (error) => client.logger.error('Unhandled rejection:', error));
client.on('error', (error) => client.logger.error(error));

async function shutdown() {
  await client.destroy();
  await disconnect();
  process.exit(0);
}
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);

await connect();
await client.login(env.token);
