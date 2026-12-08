'use strict';

function deploymentReadiness(checks, {cacheMs = 60_000, timeoutMs = 8_000} = {}) {
  let latest;
  let pending;

  async function check(run) {
    let timer;
    try {
      return await Promise.race([
        Promise.resolve().then(run).then(() => true, () => false),
        new Promise(resolve => { timer = setTimeout(resolve,timeoutMs,false); })
      ]);
    } finally {
      clearTimeout(timer);
    }
  }

  return async () => {
    if (latest && Date.now() < latest.expires) return latest.value;
    pending ??= Promise.all([check(checks.livekit),check(checks.firestore)])
      .then(([livekit,firestore]) => {
        const value = {ready:livekit && firestore,livekit,firestore};
        latest = {value,expires:Date.now() + cacheMs};
        return value;
      }).finally(() => { pending = undefined; });
    return pending;
  };
}

module.exports = {deploymentReadiness};
