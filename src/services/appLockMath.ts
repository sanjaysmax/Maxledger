/**
 * App lock rules that need no storage or screen, so they can be tested alone.
 * The PIN is never stored. Only a salted PBKDF2 hash is kept on this device.
 */

export const PIN_MIN_LENGTH = 4;
export const PIN_MAX_LENGTH = 6;
export const PBKDF2_ITERATIONS = 150_000;

/** How long the app may stay in the background before it locks again. */
export const LOCK_DELAYS = [
  { label: "Immediately", ms: 0 },
  { label: "After 1 minute", ms: 60_000 },
  { label: "After 5 minutes", ms: 300_000 },
  { label: "After 15 minutes", ms: 900_000 }
] as const;

export const DEFAULT_LOCK_DELAY_MS = 60_000;

export function isValidPin(pin: string): boolean {
  return (
    /^\d+$/.test(pin) && pin.length >= PIN_MIN_LENGTH && pin.length <= PIN_MAX_LENGTH
  );
}

/** Seconds to wait after this many wrong PINs in a row. */
export function lockoutSeconds(failedAttempts: number): number {
  if (failedAttempts < 5) return 0;
  if (failedAttempts < 8) return 30;
  if (failedAttempts < 10) return 120;
  return 600;
}

/** Both clocks, read at the same moment. elapsedNow is null when the phone has no native timer. */
export interface LockClockReading {
  wallNow: number;
  elapsedNow: number | null;
}

/** The parts of the lock record that describe a running wrong-PIN wait. */
export interface LockWait {
  /** Phone clock time when the wait ends (0 = no wait). */
  lockedUntil: number;
  /** Native timer reading when the wait started, and when it ends. */
  lockStartElapsed?: number;
  lockedUntilElapsed?: number;
}

/**
 * Milliseconds of the wrong-PIN wait that are left.
 *
 * The native timer (Android elapsedRealtime) is used when it can be trusted:
 * it keeps counting when the phone date is changed. It starts again from zero
 * after a restart, which shows as a reading lower than the start reading; then
 * the phone clock is the only thing left, as it is on the web and for records
 * saved by older versions.
 */
export function waitMsLeft(lock: LockWait, clock: LockClockReading): number {
  if (!lock.lockedUntil) return 0;

  const { lockStartElapsed, lockedUntilElapsed } = lock;
  const { elapsedNow } = clock;

  if (
    elapsedNow !== null &&
    lockStartElapsed !== undefined &&
    lockedUntilElapsed !== undefined &&
    elapsedNow >= lockStartElapsed
  ) {
    return Math.max(0, lockedUntilElapsed - elapsedNow);
  }

  return Math.max(0, lock.lockedUntil - clock.wallNow);
}

/** True when the app was away long enough that it must ask for the PIN. */
export function shouldLock(
  hiddenAt: number | null,
  now: number,
  delayMs: number
): boolean {
  if (hiddenAt === null) return false;
  return now - hiddenAt >= delayMs;
}

/** A moment on both clocks. elapsed is null when the phone has no native timer. */
export interface AwayMark {
  wall: number;
  elapsed: number | null;
}

/**
 * How long the app was in the background.
 *
 * The native timer cannot be changed by moving the phone date, so it catches a
 * date moved back. The phone clock catches a native reading that was taken late.
 * The longer of the two is used, so a wrong guess can only lock sooner, never later.
 * After a restart the native timer starts again from zero (a lower reading) and is ignored.
 */
export function awayMs(hidden: AwayMark, now: AwayMark): number {
  const wallAway = now.wall - hidden.wall;

  if (hidden.elapsed !== null && now.elapsed !== null && now.elapsed >= hidden.elapsed) {
    return Math.max(wallAway, now.elapsed - hidden.elapsed);
  }

  return wallAway;
}

/**
 * True when the app was away long enough that it must ask for the PIN.
 * A negative time away means the phone date was moved back and nothing else
 * can confirm the real time, so the app locks.
 */
export function shouldLockAfterAway(
  hidden: AwayMark | null,
  now: AwayMark,
  delayMs: number
): boolean {
  if (hidden === null) return false;

  const away = awayMs(hidden, now);

  if (away < 0) return true;

  return away >= delayMs;
}

export function toBase64(bytes: Uint8Array): string {
  let text = "";
  bytes.forEach(byte => {
    text += String.fromCharCode(byte);
  });
  return btoa(text);
}

export function fromBase64(value: string): Uint8Array {
  const text = atob(value);
  const bytes = new Uint8Array(text.length);
  for (let index = 0; index < text.length; index += 1) {
    bytes[index] = text.charCodeAt(index);
  }
  return bytes;
}

export function randomSalt(): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(16));
}

export async function hashPin(
  pin: string,
  salt: Uint8Array,
  iterations = PBKDF2_ITERATIONS
): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(pin),
    "PBKDF2",
    false,
    ["deriveBits"]
  );

  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations },
    key,
    256
  );

  return toBase64(new Uint8Array(bits));
}

/** Compares two strings without stopping at the first difference. */
export function safeEqual(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  const length = Math.max(a.length, b.length);

  for (let index = 0; index < length; index += 1) {
    diff |= (a.charCodeAt(index) || 0) ^ (b.charCodeAt(index) || 0);
  }

  return diff === 0;
}
