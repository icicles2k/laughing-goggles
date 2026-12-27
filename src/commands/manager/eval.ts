import { env } from '../../config.js';
import { command, fail, noop, truncate } from '../../util.js';
import { inspect } from 'node:util';
import * as db from '../../db.js';

const AsyncFunction = (async () => {}).constructor as new (...args: string[]) => (...values: unknown[]) => Promise<unknown>;

export const Eval = command(
  { name: 'eval', group: 'Manager', ownerOnly: true, flags: ['async'], description: 'Evaluates JavaScript.', usage: 'eval [--async] [code]' },
  async (message, args) => {
    const code = (await args.restResult('string')).unwrapOr('').replace(/^```(?:js|javascript|ts)?\n?/i, '').replace(/```$/, '').trim();
    if (!code) fail('You must provide some code to run.');
    const start = performance.now();
    let output: string;
    let title = '**Result**';
    try {
      const run = new AsyncFunction('message', 'client', 'db', args.getFlags('async') ? code : `return (${code});`);
      const result = await run(message, message.client, db);
      output = typeof result === 'string' ? result : inspect(result, { depth: 1, maxArrayLength: 20 });
    } catch (error) {
      title = '**Error**';
      output = String(error);
    }
    for (const secret of [env.token, env.mongoUrl, env.redisUrl, env.apiKey]) {
      if (secret) output = output.replaceAll(secret, '[redacted]');
    }
    const shown = truncate(output.replace(/```/g, '`\u200b``'), 1800) || 'undefined';
    await message.channel.send({ content: `${title} (${(performance.now() - start).toFixed(1)}ms)\n\`\`\`js\n${shown}\n\`\`\``, allowedMentions: { parse: [] } }).catch(noop);
  }
);
