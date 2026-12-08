'use strict';

const {createHash} = require('node:crypto');
const documentId = /^[A-Za-z0-9_-]{1,420}$/;
const roomId = /^[A-Za-z0-9]{20}$/;
const decisions = ['resolved', 'dismissed'];

class AdminError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function authorize(user, permission, now = Date.now()) {
  if (!user?.uid || !user.firebase?.sign_in_second_factor) {
    throw new AdminError(403, 'Yönetim paneli için iki aşamalı giriş gerekiyor.');
  }
  const grants = user.voxliveAdmin;
  if (grants?.superAdmin !== true && grants?.[permission] !== true) {
    throw new AdminError(403, 'Bu işlem için yetkin yok.');
  }
  if (permission === 'resolveReports' &&
      (!Number.isFinite(user.auth_time) || now / 1000 - user.auth_time > 900)) {
    throw new AdminError(403, 'Karar vermek için yeniden giriş yap.');
  }
}

function reportReference(input) {
  if (typeof input !== 'string' || input.length > 720)
    throw new AdminError(400, 'Geçersiz şikâyet.');
  const parts = input.split('/');
  const isMessage = parts.length === 2 && parts[0] === 'reports' && documentId.test(parts[1]);
  const isMember = parts.length === 6 && parts[0] === 'rooms' && roomId.test(parts[1]) &&
    parts[2] === 'memberReports' && documentId.test(parts[3]) &&
    parts[4] === 'targets' && documentId.test(parts[5]);
  if (!isMessage && !isMember) throw new AdminError(400, 'Geçersiz şikâyet.');
  return {path:input, kind:isMessage ? 'message' : 'member', key:digest(input)};
}

function digest(value) {
  return createHash('sha256').update(value).digest('hex');
}

function decision(input) {
  const note = typeof input.note === 'string' ? input.note.trim() : '';
  if (!decisions.includes(input.status) || note.length < 8 || note.length > 500)
    throw new AdminError(400, 'Karar ve 8–500 karakterlik gerekçe gerekli.');
  return {status:input.status, note};
}

module.exports = {AdminError, authorize, reportReference, decision, digest, roomId};
