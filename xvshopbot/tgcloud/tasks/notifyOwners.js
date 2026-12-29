import { listOwners } from '../lib/storeService.js';
import { sendRichCard } from '../lib/richUi.js';

export default async function (input) {
  const owners = await listOwners();
  if (!owners.length) return;

  for (const owner of owners) {
    try {
      await sendRichCard(owner.tgId, {
        markdown: input.markdown,
        html: input.html,
        inlineKeyboard: input.inlineKeyboard,
      });
    } catch (err) {
      console.warn('notifyOwners failed for', owner.tgId, err?.message || err);
    }
  }
}
