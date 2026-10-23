const test = require('node:test');
const assert = require('node:assert/strict');

async function harness(minutes = 1, existing = true) {
  const { beginAccountSession, watchAccountSession, SESSION_ACTIVITY_KEY } = await import('../src/utils/accountSession.js');
  let time = 100_000, nextId = 0, expired = 0, pings = 0;
  const data = new Map(), timers = new Map(), listeners = new Map();
  const storage = { getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
  const target = {
    visibilityState: 'visible',
    addEventListener: (k, fn) => { if (!listeners.has(k)) listeners.set(k, new Set()); listeners.get(k).add(fn); },
    removeEventListener: (k, fn) => listeners.get(k)?.delete(fn),
  };
  if (existing) beginAccountSession('test-token', storage, time);
  const stop = watchAccountSession({ token: 'test-token', minutes, storage, target, visibility: target,
    now: () => time, onExpire: () => expired++, onActivity: () => pings++,
    setTimer: (fn, delay) => { const id = ++nextId; timers.set(id, { fn, due: time + delay }); return id; },
    clearTimer: id => timers.delete(id),
  });
  return { storage, target, stop, key: SESSION_ACTIVITY_KEY,
    get expired() { return expired; }, get pings() { return pings; }, get time() { return time; },
    event: (name, event = { isTrusted: true }) => [...(listeners.get(name) ?? [])].forEach(fn => fn(event)),
    sleep: ms => { time += ms; },
    tick(ms) {
      const until = time + ms;
      for (;;) {
        const next = [...timers].filter(([, t]) => t.due <= until).sort((a, b) => a[1].due - b[1].due)[0];
        if (!next) break;
        time = next[1].due; timers.delete(next[0]); next[1].fn();
      }
      time = until;
    },
  };
}

for (const minutes of [1, 5, 10]) test(`expires exactly after ${minutes} idle minute(s)`, async () => {
  const h = await harness(minutes);
  h.tick(minutes * 60_000 - 1); assert.equal(h.expired, 0);
  h.tick(1); assert.equal(h.expired, 1); assert.equal(h.pings, 0);
});

test('human activity renews deadline; background polling and focus do not', async () => {
  const h = await harness(); h.tick(50_000); h.event('keydown');
  assert.equal(h.pings, 1); h.tick(59_999); assert.equal(h.expired, 0);
  h.event('focus'); h.tick(1); assert.equal(h.expired, 1);
});

test('sleeping tab expires before resumed input can revive it', async () => {
  const h = await harness(); h.sleep(61_000); h.event('pointerdown');
  assert.equal(h.expired, 1); assert.equal(h.pings, 0);
});

test('refresh preserves original deadline', async () => {
  const h = await harness(); h.tick(40_000); h.stop();
  const { watchAccountSession } = await import('../src/utils/accountSession.js');
  let expired = 0;
  watchAccountSession({ token: 'test-token', minutes: 1, storage: h.storage, target: h.target, visibility: h.target,
    now: () => h.time + 21_000, onExpire: () => expired++, setTimer: () => 0, clearTimer() {} });
  assert.equal(expired, 1);
});

test('synthetic and hidden-tab activity cannot keep a session alive', async () => {
  const h = await harness(); h.tick(50_000); h.event('pointermove', { isTrusted: false });
  h.target.visibilityState = 'hidden'; h.event('keydown'); h.tick(10_000);
  assert.equal(h.expired, 1); assert.equal(h.pings, 0);
});

test('other tab activity moves the shared deadline', async () => {
  const h = await harness(); h.tick(50_000);
  h.storage.setItem(h.key, JSON.stringify({ token: 'test-token', lastActivity: h.time }));
  h.event('storage', { key: h.key }); h.tick(59_999); assert.equal(h.expired, 0);
  h.tick(1); assert.equal(h.expired, 1);
});

test('missing or corrupt persisted activity fails closed', async () => {
  const h = await harness(1, false); assert.equal(h.expired, 1);
  const other = await harness(); other.storage.setItem(other.key, 'broken'); other.event('focus');
  assert.equal(other.expired, 1);
});

test('activity heartbeat is throttled with a trailing update and cleans up', async () => {
  const h = await harness(); h.event('keydown'); h.tick(1000); h.event('pointermove');
  h.tick(3999); assert.equal(h.pings, 1); h.tick(1); assert.equal(h.pings, 2);
  h.stop(); h.event('keydown'); h.tick(120_000); assert.equal(h.expired, 0); assert.equal(h.pings, 2);
});

test('unsupported durations use the five-minute default', async () => {
  const { sessionMinutes } = await import('../src/utils/accountSession.js');
  for (const value of [undefined, null, 0, -1, 2, 60, 'bad']) assert.equal(sessionMinutes(value), 5);
  assert.equal(sessionMinutes('10'), 10);
});
