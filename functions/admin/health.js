'use strict';

const hostname = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;

async function serverHealth(host, token, fetcher = fetch, now = Date.now()) {
  if (!hostname.test(host) || !/^[a-f0-9]{64}$/.test(token)) return {state:'unconfigured'};
  try {
    const result = await fetcher(`https://${host}/__voxlive/health`, {
      headers:{Authorization:`Bearer ${token}`},redirect:'error',signal:AbortSignal.timeout(4000)
    });
    if (!result.ok) return {state:'unavailable'};
    const reader = result.body.getReader();
    const decoder = new TextDecoder();
    let body = '', size = 0;
    try {
      for (;;) {
        const {done,value} = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 4096) return {state:'unavailable'};
        body += decoder.decode(value,{stream:true});
      }
      body += decoder.decode();
    } finally {
      await reader.cancel();
    }
    const data = JSON.parse(body);
    const updated = Date.parse(data.updatedAt);
    if (!Number.isFinite(updated) || updated > now + 30000 || now - updated > 180000)
      return {state:'stale'};
    if (typeof data.livekit !== 'boolean' || typeof data.proxy !== 'boolean' ||
        ![data.memoryPercent,data.diskPercent].every(value => Number.isFinite(value) && value >= 0 && value <= 100) ||
        !Number.isFinite(data.load1) || data.load1 < 0) return {state:'unavailable'};
    const lastBackup = Number.isInteger(data.lastBackup) && data.lastBackup > 0 && data.lastBackup * 1000 <= now
      ? new Date(data.lastBackup * 1000).toISOString() : null;
    return {state:'ok',updatedAt:new Date(updated).toISOString(),livekit:data.livekit,proxy:data.proxy,
      memoryPercent:data.memoryPercent,diskPercent:data.diskPercent,load1:data.load1,lastBackup};
  } catch {
    return {state:'unavailable'};
  }
}

module.exports = {serverHealth};
