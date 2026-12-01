import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runVisionTool } from './vision';
import { lookablePhotos } from '@/lib/ai/look-at-photos';

test('look_at_photos with no readable photo says so, without calling a model', async () => {
  const result = await runVisionTool('look_at_photos', { question: 'is it cracked?' }, { photos: [], locale: 'en' });
  assert.equal(result.isError, true);
});

test('only our own JPEG, PNG or WebP photos are looked at, newest five', () => {
  const own = (n: number, type = 'image/jpeg') => ({ url: `https://x.supabase.co/storage/v1/object/public/chat-attachments/a/${n}.jpg`, name: `${n}.jpg`, contentType: type });
  const photos = [own(1, 'image/heic'), { url: 'https://evil.example/p.jpg', name: 'p.jpg', contentType: 'image/jpeg' }, ...[2, 3, 4, 5, 6, 7].map((n) => own(n))];
  const picked = lookablePhotos(photos as never);
  assert.ok(picked.every((photo) => photo.contentType === 'image/jpeg' && !photo.url.includes('evil')));
  assert.ok(picked.length <= 5);
});
