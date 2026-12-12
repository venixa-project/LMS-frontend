import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeCourseCoverUrl } from '../lib/courseCoverUrl.ts';

const backendUrl = (endpoint: string) => `https://api.example.com${endpoint}`;

test('resolveCourseCoverUrl serves relative local thumbnails through the backend origin', () => {
  assert.equal(
    normalizeCourseCoverUrl('storage/thumbnails/course-cover.jpg', backendUrl),
    'https://api.example.com/storage/thumbnails/course-cover.jpg'
  );
});

test('resolveCourseCoverUrl rewrites old absolute backend storage URLs to the configured backend', () => {
  assert.equal(
    normalizeCourseCoverUrl('https://old-lms.example.com/storage/thumbnails/course-cover.jpg', backendUrl),
    'https://api.example.com/storage/thumbnails/course-cover.jpg'
  );
});

test('resolveCourseCoverUrl keeps generated cover data URLs unchanged', () => {
  const cover = 'data:image/svg+xml;utf8,%3Csvg%3E%3C%2Fsvg%3E';
  assert.equal(normalizeCourseCoverUrl(cover, backendUrl), cover);
});

test('resolveCourseCoverUrl replaces expiring S3 thumbnail URLs with the backend proxy', () => {
  assert.equal(
    normalizeCourseCoverUrl(
      'https://bucket.s3.ap-south-1.amazonaws.com/thumbnails/course-cover.jpg?X-Amz-Signature=expired',
      backendUrl
    ),
    'https://api.example.com/api/v1/storage/s3/thumbnails/course-cover.jpg'
  );
});
