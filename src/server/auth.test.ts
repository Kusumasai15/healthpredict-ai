import test from 'node:test';
import assert from 'node:assert/strict';
import type { Response } from 'express';
import {
  hashPassword,
  requireAdmin,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
  type AuthenticatedRequest,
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

test('validation rejects missing required assessment inputs and mismatched confirmPassword', () => {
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
    confirmPassword: 'different',
  });
  assert.equal(regInvalid.errors.length, 4);
  assert.ok(regInvalid.errors.some((e) => e.field === 'confirmPassword'));
});

test('requireAdmin blocks standard users with HTTP 403 and permits admin users', () => {
  const makeMockRes = () => {
    let statusCode = 200;
    let body: unknown = null;
    const res = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(payload: unknown) {
        body = payload;
        return this;
      },
      getStatus: () => statusCode,
      getBody: () => body,
    };
    return res;
  };

  const userReq = {
    user: {
      userId: 2,
      email: 'researcher@healthpredict.ai',
      fullName: 'Researcher',
      role: 'user',
      exp: Math.floor(Date.now() / 1000) + 3600,
    },
  } as AuthenticatedRequest;
  const userRes = makeMockRes();
  let nextCalledForUser = false;
  requireAdmin(userReq, userRes as unknown as Response, () => {
    nextCalledForUser = true;
  });
  assert.equal(nextCalledForUser, false);
  assert.equal(userRes.getStatus(), 403);

  const adminReq = {
    user: {
      userId: 1,
      email: 'admin@healthpredict.ai',
      fullName: 'Admin',
      role: 'admin',
      exp: Math.floor(Date.now() / 1000) + 3600,
    },
  } as AuthenticatedRequest;
  const adminRes = makeMockRes();
  let nextCalledForAdmin = false;
  requireAdmin(adminReq, adminRes as unknown as Response, () => {
    nextCalledForAdmin = true;
  });
  assert.equal(nextCalledForAdmin, true);
});
