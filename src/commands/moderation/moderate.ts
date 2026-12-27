import { Colors, embed } from '../../templates.js';
import { announce, assertCanModerate, command, executor, pickMember, restText, sendDm, truncate } from '../../util.js';
import { randomInt } from 'node:crypto';

export const Moderate = command(
  { name: 'moderate', aliases: ['mod', 'modnick'], group: 'Moderation', staffOnly: true, description: "Moderates a target's nickname.", usage: 'moderate [user] <reason>' },
  async (message, args) => {
    const member = await pickMember(args, message.guild, 'moderate the nickname of');
    assertCanModerate(await executor(message), member, 'moderate the nickname of', 'manageable');
    const reason = await restText(args);
    const nickname = `Moderated Nickname ${Array.from({ length: 7 }, () => String.fromCharCode(65 + randomInt(26))).join('')}`;
    await member.setNickname(nickname, truncate(`Nickname moderated by ${message.author.username}${reason && `: ${reason}`}`, 512));
    await announce(message, `Moderated name to \`${nickname}\`.`);
    await sendDm(
      member.user,
      embed({
        color: Colors.black,
        author: { name: 'Nickname Moderated', iconURL: member.displayAvatarURL() },
        description: `Your nickname has been moderated in ${message.guild.name}. If you would like to change it, you can do so through **Edit Per-server Profile**.`,
        rows: [['Possible Reasons', '- Your name was not typeable on a standard English QWERTY keyboard.\n- Your name contained words that are not suitable for the server.\n- Your name was not mentionable.']]
      })
    );
  }
);
