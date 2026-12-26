// Custom DB and Auth Client for Neon DB and API endpoints
import { createSecureId } from './id';

interface MockUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  phoneNumber: string | null;
}

let mockCurrentUser: MockUser | null = null;
const authListeners: Array<(user: MockUser | null) => void> = [];

// Recover user session from localStorage on load
try {
  const localSession = localStorage.getItem('ks_session_user');
  if (localSession) {
    const parsed = JSON.parse(localSession);
    mockCurrentUser = {
      uid: parsed.uid || 'user_guest',
      email: parsed.email || null,
      displayName: parsed.name || null,
      phoneNumber: parsed.phone || null
    };
  }
} catch (e) {
  console.warn("Restore user session failed", e);
}

function triggerAuthListeners() {
  authListeners.forEach(cb => {
    try {
      cb(mockCurrentUser);
    } catch (e) {
      console.error("Error triggering auth listener:", e);
    }
  });
}

function getAuthHeaders(extraHeaders: Record<string, string> = {}): Record<string, string> {
  return { ...extraHeaders };
}

const getFakePassword = (pin: string) => `${pin}000000`.substring(0, 6);

type DbDoc = Record<string, unknown> & { id?: string; uid?: string; createdAt?: string };
type QueryConstraint = { field: string; op: string; value: unknown };

// --- AUTH CLIENT ---
export const authClient = {
  getCurrentUser: () => mockCurrentUser,

  signIn: async (email: string, pinCodeFakePassword: string) => {
    const phone = email.split('@')[0];
    
    try {
      const res = await fetch('/api/auth/verify-pin', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, pin: pinCodeFakePassword })
      });
      
      if (res.ok) {
        const data = (await res.json()) as {
          success?: boolean;
          user?: { uid?: string; name?: string; phone?: string };
        };
        if (data.success && data.user) {
          mockCurrentUser = {
            uid: data.user.uid || `user_${phone}`,
            email: email,
            displayName: data.user.name || null,
            phoneNumber: data.user.phone || phone,
          };
          triggerAuthListeners();
          return { user: mockCurrentUser };
        }
      } else {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || "Invalid PIN");
      }
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      console.warn("Signin fetch failed, checking local cache:", errMsg);
      if (errMsg === "Invalid PIN" || errMsg === "User not found") {
        throw err;
      }
    }
    
    // Try checking local cache if backend failed
    try {
      const localUsersJson = localStorage.getItem('ks_db_users');
      if (localUsersJson) {
        const localUsers = JSON.parse(localUsersJson) as Array<{
          uid?: string;
          name?: string;
          phone?: string;
          pin?: string;
        }>;
        const matched = localUsers.find((u) => u.phone && u.phone.replace(/\D/g, '') === phone);
        if (matched && (matched.pin === pinCodeFakePassword || getFakePassword(matched.pin || '') === pinCodeFakePassword)) {
          mockCurrentUser = {
            uid: matched.uid || `user_${phone}`,
            email: email,
            displayName: matched.name || null,
            phoneNumber: matched.phone || phone,
          };
          triggerAuthListeners();
          return { user: mockCurrentUser };
        }
      }
    } catch (e) {
      console.warn("Local cache authentication check failed", e);
    }

    throw new Error("auth/user-not-found");
  },

  signUp: async (email: string, _pinCodeFakePassword: string, overrideUser?: { uid: string; email: string | null; displayName: string | null; phoneNumber: string | null }) => {
    const phone = email.split('@')[0];
    mockCurrentUser = overrideUser ? { ...overrideUser } : {
      uid: `user_${phone}`,
      email: email,
      displayName: 'Farmer',
      phoneNumber: phone
    };
    triggerAuthListeners();
    return { user: mockCurrentUser };
  },

  signOut: async () => {
    mockCurrentUser = null;
    triggerAuthListeners();
    return Promise.resolve();
  },

  onAuthStateChanged: (callback: (user: MockUser | null) => void) => {
    authListeners.push(callback);
    // Trigger callback immediately
    setTimeout(() => {
      callback(mockCurrentUser);
    }, 0);
    return () => {
      const index = authListeners.indexOf(callback);
      if (index !== -1) {
        authListeners.splice(index, 1);
      }
    };
  },

  updateProfile: async (profileUpdates: { displayName?: string }) => {
    if (mockCurrentUser) {
      mockCurrentUser.displayName = profileUpdates.displayName || mockCurrentUser.displayName;
    }
    return Promise.resolve();
  }
};


// --- DATABASE CLIENT ---
const inMemoryDb = new Map<string, DbDoc[]>();

function getLocalCollection(collectionName: string): DbDoc[] {
  return inMemoryDb.get(collectionName) ?? [];
}

function saveLocalCollection(collectionName: string, items: DbDoc[]) {
  inMemoryDb.set(collectionName, items);
}

// Shared active database listeners for mock real-time updates
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Listener = {
  collectionName: string;
  constraints: QueryConstraint[];
  callback: (items: any[]) => void;
};
const localListeners: Listener[] = [];

function compareConstraint(itemVal: unknown, op: string, value: unknown): boolean {
  if (op === '==') return itemVal === value;
  if (op === '!=') return itemVal !== value;
  if (op === '>=') {
    if (typeof itemVal === 'number' && typeof value === 'number') return itemVal >= value;
    return String(itemVal ?? '') >= String(value ?? '');
  }
  if (op === '<=') {
    if (typeof itemVal === 'number' && typeof value === 'number') return itemVal <= value;
    return String(itemVal ?? '') <= String(value ?? '');
  }
  return true;
}

function triggerLocalListeners(collectionName: string) {
  const items = getLocalCollection(collectionName);
  const matchedListeners = localListeners.filter(l => l.collectionName === collectionName);

  matchedListeners.forEach(l => {
    let filtered = [...items];
    l.constraints.forEach(c => {
      const { field, op, value } = c;
      filtered = filtered.filter(item => {
        const itemVal = Object.prototype.hasOwnProperty.call(item, field)
          ? Reflect.get(item, field)
          : undefined;
        return compareConstraint(itemVal, op, value);
      });
    });

    l.callback(filtered);
  });
}

async function parseApiError(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { error?: unknown; referenceId?: unknown };
    const msg = typeof data.error === 'string' && data.error.trim() ? data.error.trim() : fallback;
    const ref = typeof data.referenceId === 'string' && data.referenceId.trim() ? ` (Ref: ${data.referenceId.trim()})` : '';
    return `${msg}${ref}`;
  } catch {
    return fallback;
  }
}

export const dbClient = {
  add: async (collectionName: string, data: DbDoc) => {
    const newId = createSecureId();
    const docData: DbDoc = {
      id: newId,
      uid: newId,
      ...data,
      createdAt: !data.createdAt ? new Date().toISOString() : data.createdAt
    };

    // Write directly to Neon DB Postgres via API
    try {
      const res = await fetch('/api/db/add', {
        method: 'POST',
        credentials: 'same-origin',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ collection: collectionName, data: docData })
      });
      if (!res.ok) {
        throw new Error(await parseApiError(res, "Could not save this item. Please try again."));
      }
    } catch (e: unknown) {
      const errMsg = e instanceof Error ? e.message : "Could not save this item. Please try again.";
      throw new Error(errMsg);
    }

    // Update in-memory cache for immediate UI responsiveness
    const items = getLocalCollection(collectionName);
    items.push(docData);
    saveLocalCollection(collectionName, items);
    triggerLocalListeners(collectionName);

    return { id: newId };
  },

  set: async (collectionName: string, docId: string, data: DbDoc) => {
    const docData: DbDoc = { id: docId, uid: docId, ...data };

    // Write directly to Neon DB Postgres via API
    try {
      const res = await fetch('/api/db/set', {
        method: 'POST',
        credentials: 'same-origin',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ collection: collectionName, docId: docId, data: docData })
      });
      if (!res.ok) {
        throw new Error(await parseApiError(res, "Could not save your changes. Please try again."));
      }
    } catch (e: unknown) {
      const errMsg = e instanceof Error ? e.message : "Could not save your changes. Please try again.";
      throw new Error(errMsg);
    }

    // Update in-memory cache for immediate UI responsiveness
    const items = getLocalCollection(collectionName);
    const index = items.findIndex(item => item.id === docId || item.uid === docId);
    if (index !== -1) {
      items[index] = docData;
    } else {
      items.push(docData);
    }
    saveLocalCollection(collectionName, items);
    triggerLocalListeners(collectionName);
  },

  get: async (collectionName: string, docId: string) => {
    try {
      const res = await fetch('/api/db/query/get', {
        method: 'POST',
        credentials: 'same-origin',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ collection: collectionName, docId }),
      });
      if (res.status === 404) {
        return {
          exists: false,
          data: null
        };
      }
      if (!res.ok) {
        throw new Error(await parseApiError(res, "Could not load this record. Please try again."));
      }
      const data = (await res.json()) as DbDoc;
      
      // Update in-memory cache
      const items = getLocalCollection(collectionName);
      const index = items.findIndex(item => item.id === docId || item.uid === docId);
      if (index !== -1) {
        items[index] = data;
      } else {
        items.push(data);
      }
      saveLocalCollection(collectionName, items);

      return {
        exists: true,
        data: data
      };
    } catch (e: unknown) {
      console.error("Neon DB get failed:", e instanceof Error ? e.message : String(e));
      throw e;
    }
  },

  update: async (collectionName: string, docId: string, data: DbDoc) => {
    // Write directly to Neon DB Postgres via API
    try {
      const res = await fetch('/api/db/update', {
        method: 'POST',
        credentials: 'same-origin',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ collection: collectionName, docId: docId, data })
      });
      if (!res.ok) {
        throw new Error(await parseApiError(res, "Could not update this item. Please try again."));
      }
    } catch (e: unknown) {
      const errMsg = e instanceof Error ? e.message : "Could not update this item. Please try again.";
      throw new Error(errMsg);
    }

    // Update in-memory cache
    const items = getLocalCollection(collectionName);
    const index = items.findIndex(item => item.id === docId || item.uid === docId);
    if (index !== -1) {
      items[index] = { ...items[index], ...data, updatedAt: new Date().toISOString() };
      saveLocalCollection(collectionName, items);
      triggerLocalListeners(collectionName);
    }
  },

  delete: async (collectionName: string, docId: string) => {
    // Write directly to Neon DB Postgres via API
    try {
      const res = await fetch('/api/db/delete', {
        method: 'POST',
        credentials: 'same-origin',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ collection: collectionName, docId: docId })
      });
      if (!res.ok) {
        throw new Error(await parseApiError(res, "Could not delete this item. Please try again."));
      }
    } catch (e: unknown) {
      const errMsg = e instanceof Error ? e.message : "Could not delete this item. Please try again.";
      throw new Error(errMsg);
    }

    // Update in-memory cache
    const items = getLocalCollection(collectionName);
    const updatedItems = items.filter(item => item.id !== docId && item.uid !== docId);
    saveLocalCollection(collectionName, updatedItems);
    triggerLocalListeners(collectionName);
  },

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  subscribe: (collectionName: string, constraints: QueryConstraint[], callback: (items: any[]) => void) => {
    const listener: Listener = {
      collectionName,
      constraints,
      callback
    };
    localListeners.push(listener);

    const emitData = (items: DbDoc[]) => {
      let filtered = [...items];
      constraints.forEach(c => {
        const { field, op, value } = c;
        filtered = filtered.filter(item => {
          const itemVal = Object.prototype.hasOwnProperty.call(item, field)
            ? Reflect.get(item, field)
            : undefined;
          return compareConstraint(itemVal, op, value);
        });
      });

      callback(filtered);
    };

    // 1. Trigger immediately with in-memory cache
    const localItems = getLocalCollection(collectionName);
    emitData(localItems);

    // 2. Fetch from Neon DB Postgres immediately to sync state
    const fetchFromBackend = async () => {
      try {
        const res = await fetch('/api/db/query/list', {
          method: 'POST',
          credentials: 'same-origin',
          headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({ collection: collectionName }),
        });
        if (res.ok) {
          const backendItems = (await res.json()) as DbDoc[];
          
          // Overwrite the in-memory cache directly with backend items
          saveLocalCollection(collectionName, backendItems);
          emitData(backendItems);
        }
      } catch (e: unknown) {
        console.warn(`Neon DB list fetch for ${collectionName} failed:`, e instanceof Error ? e.message : String(e));
      }
    };

    void fetchFromBackend();

    // 3. Set up periodic poll every 10 seconds to keep clients synchronized
    const intervalId = setInterval(() => {
      void fetchFromBackend();
    }, 10000);

    return () => {
      clearInterval(intervalId);
      const idx = localListeners.indexOf(listener);
      if (idx !== -1) {
        localListeners.splice(idx, 1);
      }
    };
  }
};

export async function syncLocalData() {
  // No-op: data is directly saved to Neon DB Postgres, no local storage sync required.
}
