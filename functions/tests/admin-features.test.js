'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const {catalog,featureGroups,permissionKeys}=require('../admin/features');
const {staffAccess}=require('../admin/staff');

test('owner feature registry contains 300 unique capabilities',()=>{
  assert.equal(featureGroups.length,30);
  assert.equal(catalog.length,300);
  assert.equal(new Set(permissionKeys).size,300);
  assert.ok(catalog.every(item=>/^[a-z][A-Za-z]+$/.test(item.key)));
});

test('owner role receives every feature capability while staff roles do not',()=>{
  const owner=staffAccess({uid:'owner',firebase:{sign_in_second_factor:'totp'}},null,'owner');
  assert.equal(owner.role,'owner');
  for(const key of permissionKeys)assert.ok(owner.permissions.includes(key),key);
  const manager=staffAccess({uid:'manager',firebase:{sign_in_second_factor:'totp'}},{role:'manager'},'owner');
  assert.equal(manager.permissions.includes(permissionKeys[0]),false);
});
