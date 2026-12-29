import { db, tasks, BotApiError } from 'sdk';
import { gt, asc } from 'sdk/db';
import { botUsers } from '../schema.js';
import { escapeHtml, quoteBlock, renderSlotEmoji } from '../lib/formatters.js';
import { sendRichCard } from '../lib/richUi.js';

const BATCH_SIZE = 20;

export default async function (input, ctx) {
  const cursorId = Number(input?.cursorId || 0);
  const bodyHtml = String(input?.html || '').trim() || escapeHtml(String(input?.markdown || '').trim());
  const storeName = String(input?.storeName || 'မြန်မာ Telegram စတိုး');
  const customEmojis = input?.customEmojis || {};
  if (!bodyHtml) return;

  const recipients = await db
    .select()
    .from(botUsers)
    .where(gt(botUsers.id, cursorId))
    .orderBy(asc(botUsers.id))
    .limit(BATCH_SIZE)
    .all();

  if (!recipients.length) return;

  const eBrand = renderSlotEmoji('brand', { customEmojis });
  const richPayload = {
    html: [
      `${eBrand} <b>${escapeHtml(storeName)}</b>`,
      '',
      quoteBlock(bodyHtml),
    ].join('\n'),
    inlineKeyboard: [[{ text: '🛒 စတိုးဖွင့်မည်', callback_data: 'menu:catalog:all' }]],
  };

  let lastId = cursorId;
  for (const user of recipients) {
    lastId = user.id;
    if (user.isBanned) continue;
    try {
      await sendRichCard(user.tgId, richPayload);
    } catch (err) {
      if (err instanceof BotApiError && err.code === 429) {
        const delay = Math.max(1, Number(err.parameters?.retry_after) || 5);
        await tasks.enqueue(
          ctx.task.name,
          {
            cursorId: user.id - 1,
            html: bodyHtml,
            markdown: input?.markdown || '',
            storeName,
            customEmojis,
          },
          { delay }
        );
        return;
      }
      console.warn('broadcast skipped user', user.tgId, err?.code || err?.message);
    }
  }

  if (recipients.length === BATCH_SIZE) {
    await tasks.enqueue(
      ctx.task.name,
      {
        cursorId: lastId,
        html: bodyHtml,
        markdown: input?.markdown || '',
        storeName,
        customEmojis,
      },
      { delay: 1 }
    );
  }
}
