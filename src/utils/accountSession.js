export const SESSION_ACTIVITY_KEY = 'store_mapping_session_activity';
export const SESSION_TIMEOUT_OPTIONS = [1, 5, 10];
export const sessionMinutes = value => SESSION_TIMEOUT_OPTIONS.includes(Number(value)) ? Number(value) : 5;

export function beginAccountSession(token, storage = localStorage, now = Date.now()) {
  storage.setItem(SESSION_ACTIVITY_KEY, JSON.stringify({ token, lastActivity: now }));
}

// Absolute timestamps survive refresh, sleeping tabs and browser restarts.
export function watchAccountSession({ token, minutes, onExpire, onActivity,
  storage = localStorage, target = window, visibility = document,
  now = Date.now, setTimer = setTimeout, clearTimer = clearTimeout }) {
  let timer, pingTimer, stopped = false, lastPing = -Infinity;
  const duration = sessionMinutes(minutes) * 60_000;
  const read = () => {
    try {
      const value = JSON.parse(storage.getItem(SESSION_ACTIVITY_KEY));
      return value?.token === token && Number.isFinite(value.lastActivity) ? value.lastActivity : null;
    } catch { return null; }
  };
  const check = () => {
    clearTimer(timer);
    if (stopped) return false;
    const last = read();
    const remaining = last === null ? 0 : last + duration - now();
    if (remaining <= 0) {
      stopped = true;
      clearTimer(pingTimer);
      onExpire();
      return false;
    }
    timer = setTimer(check, remaining);
    return true;
  };
  const ping = () => {
    if (stopped) return;
    lastPing = now();
    onActivity?.();
  };
  const activity = event => {
    if (event?.isTrusted === false || visibility.visibilityState === 'hidden') return;
    if (!check()) return; // An input event cannot revive an already expired session.
    beginAccountSession(token, storage, now());
    check();
    clearTimer(pingTimer);
    if (now() - lastPing >= 5_000) ping();
    else pingTimer = setTimer(ping, 5_000 - (now() - lastPing));
  };
  const sync = event => {
    if (!event?.key || event.key === SESSION_ACTIVITY_KEY) check();
  };
  const events = ['pointerdown', 'pointermove', 'keydown', 'scroll', 'touchstart'];
  events.forEach(name => target.addEventListener(name, activity, { passive: true }));
  target.addEventListener('storage', sync);
  target.addEventListener('focus', check);
  visibility.addEventListener('visibilitychange', check);
  check();
  return () => {
    stopped = true;
    clearTimer(timer);
    clearTimer(pingTimer);
    events.forEach(name => target.removeEventListener(name, activity));
    target.removeEventListener('storage', sync);
    target.removeEventListener('focus', check);
    visibility.removeEventListener('visibilitychange', check);
  };
}
