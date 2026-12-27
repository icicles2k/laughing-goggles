import { command } from '../../util.js';

export const Ping = command({ name: 'ping', group: 'Util', staffOnly: true, description: 'Returns the latency and websocket heartbeat.' }, async (message) => {
  const start = performance.now();
  const reply = await message.channel.send('Pinging...');
  await reply.edit(`Pong! (trip took **${Math.round(performance.now() - start)}ms**) (gateway latency: **${Math.round(message.client.ws.ping)}ms**)`);
});
