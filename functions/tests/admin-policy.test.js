'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {authorize, reportReference, decision} = require('../admin/policy');

const now = 1735000000000;
const moderator = {
  uid:'moderator', firebase:{sign_in_second_factor:'totp'}, auth_time:now/1000-60,
  voxliveAdmin:{reviewReports:true}
};

test('administrator needs a second factor and the specific entitlement', () => {
  assert.doesNotThrow(() => authorize(moderator,'reviewReports',now));
  assert.throws(() => authorize({...moderator,firebase:{}},'reviewReports',now),{status:403});
  assert.throws(() => authorize(moderator,'resolveReports',now),{status:403});
  assert.throws(() => authorize({...moderator,voxliveAdmin:{reviewReports:'true'}},'reviewReports',now),{status:403});
});

test('decisions require recent authentication, a valid outcome and a reason', () => {
  const reviewer = {...moderator,voxliveAdmin:{resolveReports:true}};
  assert.doesNotThrow(() => authorize(reviewer,'resolveReports',now));
  assert.throws(() => authorize({...reviewer,auth_time:now/1000-901},'resolveReports',now),{status:403});
  assert.throws(() => decision({status:'pending',note:'Uygun gerekçe'}),{status:400});
  assert.throws(() => decision({status:'resolved',note:'Kısa'}),{status:400});
  assert.deepEqual(decision({status:'resolved',note:'  İncelendi.  '}),{status:'resolved',note:'İncelendi.'});
});

test('inquiry references only existing report collection paths', () => {
  const message = reportReference('reports/AB_29_CD');
  const member = reportReference('rooms/ABCDEFGHIJKLMNOPQRST/memberReports/reporter/targets/target');
  assert.equal(message.kind,'message');
  assert.equal(member.kind,'member');
  assert.notEqual(message.key,member.key);
  for (const ref of ['users/victim','rooms/ABCDEFGHIJKLMNOPQRST/messages/id','directThreads/private/messages/id',
    'reports/../read','rooms/invalid/memberReports/u/targets/o','reports/', 'reports/'+'a'.repeat(421)]) {
    assert.throws(() => reportReference(ref),{status:400});
  }
});
