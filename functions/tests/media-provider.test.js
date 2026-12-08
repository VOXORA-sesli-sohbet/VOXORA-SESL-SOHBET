'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {mediaProvider,cloudBuild} = require('../media-provider');

test('provider selection preserves internal self-hosted routing and uses Cloud HTTPS RoomService', () => {
  const cloud = 'wss://project-abc.livekit.cloud';
  const self = 'wss://rtc.example.net';
  assert.deepEqual(mediaProvider('cloud-build',cloud), {
    mode:'cloud-build',serverUrl:cloud,serviceUrl:'https://project-abc.livekit.cloud'
  });
  assert.deepEqual(mediaProvider('',self,'http://livekit:7880'), {
    mode:'self-hosted',serverUrl:self,serviceUrl:'http://livekit:7880'
  });
  assert.equal(mediaProvider('',cloud).mode,'cloud-build');
  assert.equal(mediaProvider('cloud-build',self),null);
  assert.equal(mediaProvider('self-hosted',cloud),null);
  assert.equal(mediaProvider('cloud-build',cloud,'http://livekit:7880'),null);
  assert.equal(mediaProvider('cloud-build',cloud+':444'),null);
  assert.equal(mediaProvider('cloud-build','wss://project.livekit.cloud.evil.test'),null);
  assert.equal(mediaProvider('unknown',self),null);
  assert.equal(mediaProvider('self-hosted',self+'/api'),null);
});

test('quota metadata includes plan limits and official usage dashboard', () => {
  assert.equal(cloudBuild.participantMinutes,5000);
  assert.equal(cloudBuild.downstreamGb,50);
  assert.equal(cloudBuild.concurrentConnections,100);
  assert.equal(cloudBuild.webDashboard,'https://cloud.livekit.io/');
});
