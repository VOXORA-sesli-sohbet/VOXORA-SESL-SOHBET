'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {adultDate,directThreadId} = require('../community');

test('18th birthday is calculated on the server date, rejecting malformed and future dates', () => {
  const now = new Date('2026-12-07T12:00:00Z');
  assert.equal(adultDate('2008-12-07',now),true);
  assert.equal(adultDate('2008-12-08',now),false);
  for (const value of ['2008-02-30','2008-2-09','2026-12-08','x',null]) {
    assert.equal(adultDate(value,now),false);
  }
  assert.equal(adultDate('2008-02-29',new Date('2026-02-28T12:00:00Z')),false);
  assert.equal(adultDate('2008-02-29',new Date('2026-03-01T12:00:00Z')),true);
});

test('private thread identifiers are stable across direction and cannot alias adjacent IDs', () => {
  assert.equal(directThreadId('guest','owner'),directThreadId('owner','guest'));
  assert.notEqual(directThreadId('a','bc'),directThreadId('ab','c'));
});
