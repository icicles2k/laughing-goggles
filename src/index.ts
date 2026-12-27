import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { ShardingManager } from 'discord.js';
import { startApi } from './api.js';
import { env } from './config.js';
import { connect, disconnect } from './db.js';

const manager = new ShardingManager(fileURLToPath(new URL('./bot.js', import.meta.url)), { token: env.token, totalShards: env.shards });
manager.on('shardCreate', (shard) => console.log(`Launching shard ${shard.id}`));

await connect();
const server = startApi(manager);

let stopping = false;
async function shutdown() {
  if (stopping) return;
  stopping = true;
  manager.respawn = false;
  server.close();
  await Promise.all(
    manager.shards.map(async (shard) => {
      const child = shard.process;
      if (!child || child.exitCode !== null) return;
      const exited = once(child, 'exit');
      child.kill('SIGTERM');
      await Promise.race([exited, new Promise((done) => setTimeout(done, 5000).unref())]);
    })
  );
  await disconnect();
  process.exit(0);
}
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);

await manager.spawn();
