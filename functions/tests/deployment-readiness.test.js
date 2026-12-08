'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {deploymentReadiness} = require('../deployment-readiness');

test('coalesces and caches connection checks without returning provider data', async () => {
  let calls = 0;
  const ready = deploymentReadiness({
    livekit: async () => { calls += 1; return ['internal-room']; },
    firestore: async () => ({private: 'document'})
  });
  const expected = {ready:true,livekit:true,firestore:true};
  assert.deepEqual(await Promise.all([ready(),ready()]),[expected,expected]);
  assert.deepEqual(await ready(),expected);
  assert.equal(calls,1);
});

test('reports failed and unresponsive dependencies without exposing errors', async () => {
  const ready = deploymentReadiness({
    livekit: () => { throw new Error('credential detail'); },
    firestore: () => new Promise(() => {})
  },{timeoutMs:10});
  assert.deepEqual(await ready(),{ready:false,livekit:false,firestore:false});
});
