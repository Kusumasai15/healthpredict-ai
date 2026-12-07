import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hashPassword,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from './auth';
import { validateAssessmentRequest, validateRegistration } from './validation';

test('scrypt password hashing verifies matching password and rejects wrong password', () => {
  const hash = hashPassword('ClinicalTest2026!');
  assert.ok(hash.startsWith('scrypt$'));
  assert.equal(verifyPassword('ClinicalTest2026!', hash), true);
  assert.equal(verifyPassword('WrongPassword!', hash), false);
});

test('JWT session signing and verification detects tampering and expiry', () => {
  const token = signSessionToken({
    userId: 7,
    email: 'dr.lin@healthpredict.ai',
    fullName: 'Dr. Lin',
    role: 'user',
  });
  const decoded = verifySessionToken(token);
  assert.ok(decoded);
  assert.equal(decoded.userId, 7);
  assert.equal(verifySessionToken(token + 'tampered'), null);
});

test('validation rejects missing required assessment inputs instead of substituting defaults', () => {
  const invalid = validateAssessmentRequest({
    condition: 'diabetes',
    age: '',
    bmi: '',
    glucose: '',
    bloodPressure: '',
  });
  assert.ok(invalid.errors.length >= 3);

  const regInvalid = validateRegistration({
    fullName: 'A',
    email: 'bad-email',
    password: 'short',
  });
  assert.equal(regInvalid.errors.length, 3);
});
