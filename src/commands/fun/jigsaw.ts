import { command } from '../../util.js';

export const Jigsaw = command(
  {
    name: 'jigsaw',
    group: 'Fun',
    staffOnly: true,
    cooldown: 900,
    flags: ['goodending', 'australia', 'british'],
    description: 'Aw hell naw...',
    usage: 'jigsaw [--goodending | --australia | --british]'
  },
  async (message, args) => {
    if (args.getFlags('goodending')) return message.reply('aw hell yeah jigwaw, you da goat :speaking_head: :goat: :bangbang:');
    if (args.getFlags('australia')) return message.reply('your final challenge, let the missus go through your phone... nah, your taking the piss jigsaw :flag_au: :kangaroo: :upside_down:');
    if (args.getFlags('british')) return message.reply('oi, your final quest init, allow your bae to go through your mobile device... oi mate, your bloody delusional jigsaw :flag_gb: :coffee: :cake:');
    return message.reply('Aw hell naw Jigsaw, yo ahh tweaking :sob: :sob: :fire: :x:');
  }
);
