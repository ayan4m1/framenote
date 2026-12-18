import type { SendGroupAddedJob } from '@/lib/jobs';
import { escapeHtml, sendMail } from '../mail';

export async function sendGroupAdded({
  to,
  groupName,
  addedBy,
  url
}: SendGroupAddedJob) {
  return sendMail({
    to,
    subject: `You’ve been added to ${groupName} on Framenote`,
    text: [
      `${addedBy} added you to the group “${groupName}” on Framenote.`,
      '',
      'You can now edit videos shared with the group. See the group here:',
      url
    ].join('\n'),
    html: `<p>${escapeHtml(addedBy)} added you to the group “${escapeHtml(groupName)}” on Framenote.</p>
<p>You can now edit videos shared with the group. <a href="${escapeHtml(url)}">View the group</a>.</p>`
  });
}
