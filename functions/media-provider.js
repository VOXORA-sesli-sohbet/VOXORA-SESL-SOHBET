'use strict';

const cloudBuild = Object.freeze({
  // Published plan ceilings. Account-specific usage is shown by LiveKit.
  participantMinutes: 5000,
  downstreamGb: 50,
  concurrentConnections: 100,
  webDashboard: 'https://cloud.livekit.io/'
});

function mediaProvider(provider, serverUrl, internalUrl) {
  const match = /^wss:\/\/([a-z0-9.-]+)(?::(\d{2,5}))?\/?$/i.exec(serverUrl || '');
  if (!match) return null;
  const cloud = /^[a-z0-9-]+\.livekit\.cloud$/i.test(match[1]);
  const mode = provider || (cloud ? 'cloud-build' : 'self-hosted');
  if (mode === 'cloud-build' ? !cloud || match[2] || internalUrl : mode !== 'self-hosted' || cloud)
    return null;
  return { mode, serverUrl, serviceUrl: internalUrl || serverUrl.replace(/^wss:/i,'https:') };
}

module.exports = {mediaProvider, cloudBuild};
