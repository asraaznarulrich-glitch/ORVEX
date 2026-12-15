export interface RateLimitDecision {
  allowed: boolean;
  remainingAttempts: number;
  retryAfterSeconds: number;
  message?: string;
}

interface StoredAttemptState {
  timestamps: number[];
  lockedUntil: number;
}

const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;
const LOCKOUT_MS = 15 * 60 * 1000;
const STORAGE_PREFIX = 'orvex_rl_login_v1:';

const memoryStore = new Map<string, StoredAttemptState>();

function normalizeKey(email: string): string {
  return `${STORAGE_PREFIX}${email.trim().toLowerCase() || 'anonymous'}`;
}

function readState(key: string): StoredAttemptState {
  const now = Date.now();
  let rawState: StoredAttemptState | undefined;

  if (typeof window !== 'undefined') {
    try {
      const raw = window.sessionStorage.getItem(key);
      if (raw) {
        rawState = JSON.parse(raw) as StoredAttemptState;
      }
    } catch {
      // Fall back to memoryStore
    }
  }

  if (!rawState) {
    rawState = memoryStore.get(key);
  }

  const timestamps = (rawState?.timestamps ?? []).filter((ts) => now - ts < WINDOW_MS);
  const lockedUntil =
    rawState && rawState.lockedUntil > now ? rawState.lockedUntil : 0;

  return { timestamps, lockedUntil };
}

function writeState(key: string, state: StoredAttemptState): void {
  memoryStore.set(key, state);
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.setItem(key, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }
}

function deleteState(key: string): void {
  memoryStore.delete(key);
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.removeItem(key);
    } catch {
      // Ignore
    }
  }
}

export const loginRateLimiter = {
  MAX_ATTEMPTS,
  WINDOW_MS,

  checkAllowance(email: string): RateLimitDecision {
    const key = normalizeKey(email);
    const state = readState(key);
    const now = Date.now();

    if (state.lockedUntil > now) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((state.lockedUntil - now) / 1000)
      );
      const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
      return {
        allowed: false,
        remainingAttempts: 0,
        retryAfterSeconds,
        message: `Trop de tentatives de connexion. Réessayez dans ${minutes} minute(s) (${retryAfterSeconds}s).`,
      };
    }

    const remaining = Math.max(0, MAX_ATTEMPTS - state.timestamps.length);
    return {
      allowed: true,
      remainingAttempts: remaining,
      retryAfterSeconds: 0,
    };
  },

  recordFailure(email: string, serverRetryAfterSeconds?: number): RateLimitDecision {
    const key = normalizeKey(email);
    const state = readState(key);
    const now = Date.now();

    const timestamps = [...state.timestamps, now].filter((ts) => now - ts < WINDOW_MS);
    let lockedUntil = state.lockedUntil;

    if (typeof serverRetryAfterSeconds === 'number' && serverRetryAfterSeconds > 0) {
      lockedUntil = Math.max(lockedUntil, now + serverRetryAfterSeconds * 1000);
    } else if (timestamps.length >= MAX_ATTEMPTS) {
      lockedUntil = now + LOCKOUT_MS;
    }

    writeState(key, { timestamps, lockedUntil });

    if (lockedUntil > now) {
      const retryAfterSeconds = Math.max(1, Math.ceil((lockedUntil - now) / 1000));
      const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
      return {
        allowed: false,
        remainingAttempts: 0,
        retryAfterSeconds,
        message: `Trop de tentatives de connexion. Compte temporairement bloqué (${minutes} minute(s)).`,
      };
    }

    return {
      allowed: true,
      remainingAttempts: Math.max(0, MAX_ATTEMPTS - timestamps.length),
      retryAfterSeconds: 0,
    };
  },

  recordSuccess(email: string): void {
    deleteState(normalizeKey(email));
  },

  resetAllForTests(): void {
    memoryStore.clear();
    if (typeof window !== 'undefined') {
      try {
        const keysToDelete: string[] = [];
        for (let i = 0; i < window.sessionStorage.length; i++) {
          const k = window.sessionStorage.key(i);
          if (k && k.startsWith(STORAGE_PREFIX)) {
            keysToDelete.push(k);
          }
        }
        keysToDelete.forEach((k) => window.sessionStorage.removeItem(k));
      } catch {
        // Ignore
      }
    }
  },
};
