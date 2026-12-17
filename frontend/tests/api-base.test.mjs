import test from 'node:test';
import assert from 'node:assert/strict';
import { apiBase } from '../src/services/apiBase.js';

test('API defaults stay same-origin in production and development', () => {
  assert.equal(apiBase(undefined, true), '/api');
  assert.equal(apiBase(undefined, false), '/api');
  for (const base of ['/api', 'https://api.example.invalid/api', 'http://localhost:8080/api'])
    assert.equal(apiBase(base, true), base);
});
test('production rejects ambiguous origins, credentials and remote plain HTTP', () => {
  for (const base of ['//evil.invalid', '/\\evil.invalid', 'api', 'http://api.example.invalid/api',
    'https://user:pass@api.example.invalid', '/api?token=x', '/api#frag'])
    assert.throws(() => apiBase(base, true));
});
