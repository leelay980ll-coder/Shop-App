import { db, tasks, BotApiError } from 'sdk';
import { gt, asc } from 'sdk/db';
import { botUsers } from '../schema.js';
import { escapeHtml } from '../lib/formatters.js';
import { sendRichCard } from '../lib/richUi.js';

const BATCH_SIZE = 20;

export default async function (input, ctx) {
  const cursorId = Number(input?.cursorId || 0);
  const body = String(input?.markdown || '').trim();
  const storeName = String(input?.storeName || 'မြန်မာ Telegram စတိုး');
  if (!body) return;

  const recipients = await db
    .select()
    .from(botUsers)
    .where(gt(botUsers.id, cursorId))
    .orderBy(asc(botUsers.id))
    .limit(BATCH_SIZE)
    .all();

  if (!recipients.length) return;

  const richPayload = {
    markdown: [`# 📣 ${storeName}`, '', body].join('\n'),
    html: `<b>📣 ${escapeHtml(storeName)}</b>\n\n${escapeHtml(body)}`,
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
        await tasks.enqueue(ctx.task.name, { cursorId: user.id - 1, markdown: body, storeName }, { delay });
        return;
      }
      // Skip blocked users (403) or deleted chats (400)
      console.warn('broadcast skipped user', user.tgId, err?.code || err?.message);
    }
  }

  if (recipients.length === BATCH_SIZE) {
    await tasks.enqueue(ctx.task.name, { cursorId: lastId, markdown: body, storeName }, { delay: 1 });
  }
}
