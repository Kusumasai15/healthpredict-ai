import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeApiBase } from './api';

test('normalizeApiBase strips trailing slashes and duplicate /api prefix', () => {
  assert.equal(normalizeApiBase(undefined), '');
  assert.equal(normalizeApiBase('   '), '');
  assert.equal(
    normalizeApiBase('https://healthpredict-ai-api.onrender.com'),
    'https://healthpredict-ai-api.onrender.com'
  );
  assert.equal(
    normalizeApiBase('https://healthpredict-ai-api.onrender.com/'),
    'https://healthpredict-ai-api.onrender.com'
  );
  assert.equal(
    normalizeApiBase('https://healthpredict-ai-api.onrender.com/api'),
    'https://healthpredict-ai-api.onrender.com'
  );
  assert.equal(
    normalizeApiBase('https://healthpredict-ai-api.onrender.com/api/'),
    'https://healthpredict-ai-api.onrender.com'
  );
});
