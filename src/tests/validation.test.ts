import { it } from 'node:test';
import assert from 'node:assert/strict';
import { isValidEmail } from '../lib/validation.ts';

it('accepts plus-address email aliases', () => {
  assert.equal(isValidEmail('phaneendrabellamkonda+student@gmail.com'), true);
  assert.equal(isValidEmail('phaneendrabellamkonda+trainer@gmail.com'), true);
});

it('continues to reject malformed email addresses', () => {
  assert.equal(isValidEmail('not-an-email'), false);
  assert.equal(isValidEmail('name+@example.com'), false);
});
