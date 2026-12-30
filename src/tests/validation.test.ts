import { it } from 'node:test';
import assert from 'node:assert/strict';
import { isValidEmail, isValidPhone, sanitizePhoneInput } from '../lib/validation.ts';

it('accepts plus-address email aliases', () => {
  assert.equal(isValidEmail('phaneendrabellamkonda+student@gmail.com'), true);
  assert.equal(isValidEmail('phaneendrabellamkonda+trainer@gmail.com'), true);
});

it('continues to reject malformed email addresses', () => {
  assert.equal(isValidEmail('not-an-email'), false);
  assert.equal(isValidEmail('name+@example.com'), false);
});

it('caps domestic phone numbers at 10 digits and international numbers at 15 digits', () => {
  assert.equal(sanitizePhoneInput('9398446746666666666666666'), '9398446746');
  assert.equal(sanitizePhoneInput('+91 9398446746123456'), '+91 9398446746123');
  assert.equal(isValidPhone('9398446746'), true);
  assert.equal(isValidPhone('93984467461'), false);
  assert.equal(isValidPhone('+91 9398446746'), true);
});
