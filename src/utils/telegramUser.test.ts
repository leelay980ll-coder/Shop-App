import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizePhotoUrl,
  extractTelegramUser,
  hasRealTelegramUser,
  parseTelegramUserFromHash,
  getAvatarInitials,
} from './telegramUser';

test('sanitizePhotoUrl accepts https/http and rejects unsafe schemes', () => {
  assert.equal(
    sanitizePhotoUrl('https://t.me/i/userpic/320/example.jpg'),
    'https://t.me/i/userpic/320/example.jpg'
  );
  assert.equal(sanitizePhotoUrl('http://example.com/a.png'), 'http://example.com/a.png');
  assert.equal(sanitizePhotoUrl('javascript:alert(1)'), undefined);
  assert.equal(sanitizePhotoUrl('data:image/svg+xml,<svg/>'), undefined);
  assert.equal(sanitizePhotoUrl('   '), undefined);
  assert.equal(sanitizePhotoUrl(undefined), undefined);
});

test('extractTelegramUser parses valid Telegram WebApp user fields safely', () => {
  const result = extractTelegramUser({
    id: 123456789,
    first_name: 'Kyaw',
    last_name: 'Zin',
    username: '@kyaw_zin',
    photo_url: 'https://t.me/i/userpic/320/kyaw.jpg',
  });

  assert.deepEqual(result, {
    telegramId: '123456789',
    username: 'kyaw_zin',
    fullName: 'Kyaw Zin',
    photoUrl: 'https://t.me/i/userpic/320/kyaw.jpg',
  });
});

test('extractTelegramUser returns empty object when user is missing', () => {
  assert.deepEqual(extractTelegramUser(null), {});
  assert.deepEqual(extractTelegramUser(undefined), {});
});

test('hasRealTelegramUser requires a real non-empty Telegram user id', () => {
  assert.equal(hasRealTelegramUser({ id: 555001, first_name: 'Aung' }), true);
  assert.equal(hasRealTelegramUser({ first_name: 'NoId', username: 'fake' }), false);
  assert.equal(hasRealTelegramUser({ id: '' }), false);
  assert.equal(hasRealTelegramUser(undefined), false);
});

test('parseTelegramUserFromHash extracts real user from #tgWebAppData hash', () => {
  const payload = encodeURIComponent(
    JSON.stringify({ id: 778899, first_name: 'Su', username: 'su_myat' })
  );
  const hash = `#tgWebAppData=${encodeURIComponent(`user=${payload}&auth_date=123`)}`;
  assert.deepEqual(parseTelegramUserFromHash(hash), {
    id: 778899,
    first_name: 'Su',
    username: 'su_myat',
  });
  assert.equal(parseTelegramUserFromHash('#random=1'), undefined);
  assert.equal(parseTelegramUserFromHash(''), undefined);
});

test('getAvatarInitials handles English and Burmese names cleanly', () => {
  assert.equal(getAvatarInitials('Kyaw Zin'), 'KZ');
  assert.equal(getAvatarInitials('Mg'), 'MG');
  assert.equal(getAvatarInitials(''), 'U');
  // Burmese combining marks should remain intact
  const myInitials = getAvatarInitials('ကျော်ဇင်ဝင်း');
  assert.ok(myInitials.length > 0 && myInitials.startsWith('ကျ'));
});
