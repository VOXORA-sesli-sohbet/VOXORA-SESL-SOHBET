'use strict';

const ROOM_ID = /^[A-Za-z0-9]{20}$/;

function validRoomIds(ids) {
  return Array.isArray(ids) && ids.length > 0 && ids.length <= 5 &&
    new Set(ids).size === ids.length &&
    ids.every(id => typeof id === 'string' && ROOM_ID.test(id));
}

function summarizeParticipants(people, {activeState, microphoneSource, cameraSource, broadcaster}) {
  let listeners = 0;
  const speakers = [];
  let videoLive=false;
  for (const person of people) {
    if (person.state !== activeState || person.permission?.hidden) continue;
    const tracks=person.tracks || [];
    if (cameraSource!==undefined && person.identity===broadcaster && person.permission?.canPublish!==false &&
        tracks.some(track=>track.source===cameraSource && !track.muted)) videoLive=true;
    const seated = person.permission?.canPublish !== false &&
      tracks.some(track => track.source === microphoneSource);
    if (!seated) {
      listeners++;
      continue;
    }
    // Room discovery only needs an avatar; keep names and user IDs in the room.
    speakers.push(Array.from(String(person.name || '').trim())[0]?.toLocaleUpperCase('tr') || '•');
  }
  return {listeners, speakers: speakers.slice(0, 4), ...(cameraSource===undefined?{}:{videoLive})};
}

module.exports = {validRoomIds, summarizeParticipants};
