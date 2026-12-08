'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {validRoomIds, summarizeParticipants} = require('../room-presence');

test('presence batches have at most five unique Firestore room IDs', () => {
  const id = 'ABCDEFGHIJKLMNOPQRST';
  assert.equal(validRoomIds([id]), true);
  for (const input of [null, [], ['/rooms/example'], [id,id], Array(6).fill(id)]) {
    assert.equal(validRoomIds(input), false);
  }
});

test('only active, visible LiveKit participants contribute to discovery', () => {
  const microphone = {source:2, muted:true};
  const people = [
    {identity:'private-user-id',name:'İpek',state:2,tracks:[microphone]},
    {name:'Dinleyici',state:2,tracks:[]},
    {name:'Sesi kaldırıldı',state:2,tracks:[microphone],permission:{canPublish:false}},
    {name:'Gizli',state:2,tracks:[],permission:{hidden:true}},
    {name:'Bağlanıyor',state:1,tracks:[]},
    {name:'Ayrıldı',state:3,tracks:[]}
  ];
  assert.deepEqual(summarizeParticipants(people,{activeState:2,microphoneSource:2}),
    {listeners:2,speakers:['İ']});
});

test('a broadcast is marked live only while its host is publishing camera video', () => {
  const options={activeState:2,microphoneSource:2,cameraSource:1,broadcaster:'owner'};
  const owner={identity:'owner',state:2,tracks:[{source:1,muted:true}]};
  const guest={identity:'guest',state:2,tracks:[{source:1,muted:false}]};
  assert.equal(summarizeParticipants([owner,guest],options).videoLive,false);
  owner.tracks[0].muted=false;
  assert.equal(summarizeParticipants([owner,guest],options).videoLive,true);
});
