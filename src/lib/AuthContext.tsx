import React, { createContext, useContext, useState, useEffect } from 'react';
import { clear as clearIndexedDb } from 'idb-keyval';
import { authClient, dbClient } from './dbClient';

export type UserRole = 'consumer' | 'supplier';

export type User = {
  uid: string;
  name: string;
  email: string | null;
  role: UserRole;
  phone?: string;
  avatarUrl?: string;
  village?: string;
  state?: string;
  district?: string;
  city?: string;
  pincode?: string;
  pin?: string;
  landSize?: string;
};

export type PendingVerification = {
  step: 'PHONE' | 'OTP' | 'DETAILS';
  name: string;
  phone: string;
  email?: string;
  role?: UserRole;
  village?: string;
  city?: string;
  pincode?: string;
  state?: string;
  district?: string;
  landSize?: string;
} | null;

type AuthContextType = {
  user: User | null;
  loading: boolean;
  pendingVerification: PendingVerification;
  setPendingVerification: (data: PendingVerification) => void;
  login: (phone: string, pin: string) => Promise<boolean>;
  register: (data: Record<string, unknown>) => Promise<void>;
  setSessionUser: (userData: User, isLocalOnly?: boolean) => void;
  logout: () => void;
  updateUser: (updates: Partial<User>) => Promise<void>;
};

const AuthContext = createContext<AuthContextType | null>(null);

const withTimeout = <T,>(promise: Promise<T>, ms: number = 15000): Promise<T> => {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => setTimeout(() => { reject(new Error('timeout')); }, ms))
  ]);
};

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const saveToLocalUsersCache = (userData: User) => {
    try {
      const cachedUsersJson = localStorage.getItem('ks_db_users');
      let cachedUsers: User[] = [];
      if (cachedUsersJson) {
        cachedUsers = JSON.parse(cachedUsersJson);
      }
      cachedUsers = cachedUsers.filter(u => u.uid !== userData.uid && u.phone !== userData.phone);
      cachedUsers.push(userData);
      localStorage.setItem('ks_db_users', JSON.stringify(cachedUsers));
    } catch (e) {
      console.warn("Failed to update ks_db_users cache", e);
    }
  };
  const [pendingVerificationState, setPendingVerificationState] = useState<PendingVerification>(() => {
    const pendingJson = localStorage.getItem('ks_pending_verification');
    if (pendingJson) {
      try {
        return JSON.parse(pendingJson);
      } catch (e) {}
    }
    return null;
  });

  useEffect(() => {
    // 1. Recover standard session immediately from localStorage for ultra-fast loading & offline fallback
    try {
      const localSession = localStorage.getItem('ks_session_user');
      const sessionExpiry = localStorage.getItem('ks_session_expiry');
      
      if (localSession) {
        if (sessionExpiry && Date.now() > parseInt(sessionExpiry)) {
          // Session expired after 7 days
          localStorage.removeItem('ks_session_user');
          localStorage.removeItem('ks_session_expiry');
          localStorage.removeItem('ks_is_local_only');
        } else {
          setUser(JSON.parse(localSession));
          setLoading(false);
        }
      }
    } catch (e) {
      console.warn("Failed to retrieve local user session", e);
    }

    // 2. Setup database auth listener
    const unsubscribe = authClient.onAuthStateChanged(async (sessionUser) => {
      if (sessionUser) {
        try {
          const docSnap = await dbClient.get('users', sessionUser.uid);
          if (docSnap.exists && docSnap.data) {
            const userData = docSnap.data as User;
            setUser(userData);
            localStorage.setItem('ks_session_user', JSON.stringify(userData));
            localStorage.setItem('ks_session_expiry', (Date.now() + 7 * 24 * 60 * 60 * 1000).toString());
            saveToLocalUsersCache(userData);
          }
        } catch (dbErr) {
          console.warn("User data fetch failed, sticking to session storage if available", dbErr);
        }
      } else {
        const isLocalOnly = localStorage.getItem('ks_is_local_only');
        if (!isLocalOnly) {
          setUser(null);
          localStorage.removeItem('ks_session_user');
          localStorage.removeItem('ks_session_expiry');
        }
      }
      setLoading(false);
    });
    return () => { unsubscribe(); };
  }, []);

  const setPendingVerification = (data: PendingVerification) => {
    setPendingVerificationState(data);
    if (data) {
      localStorage.setItem('ks_pending_verification', JSON.stringify(data));
    } else {
      localStorage.removeItem('ks_pending_verification');
    }
  };

  const getFakeEmail = (phone: string) => `${phone.replace(/\D/g, '')}@farm.app.local`;
  const getFakePassword = (pin: string) => `${pin}000000`.substring(0, 6);

  const login = async (phone: string, pin: string) => {
    try {
      const cleanedPhone = phone.replace(/\D/g, '');
      const email = getFakeEmail(cleanedPhone);
      try {
        await withTimeout(authClient.signIn(email, pin));
        return true;
      } catch (authErr: unknown) {
        const authErrMsg = authErr instanceof Error ? authErr.message : String(authErr);
        console.warn("Auth sign-in failed, checking safe local fallback:", authErrMsg);
        
        if (authErrMsg === 'Invalid PIN') {
          throw new Error("Invalid Security Code. Please try again.");
        }
        
        if (authErrMsg === 'timeout') {
          throw new Error("Connection timed out. Please try again.");
        }
        
        let userData: (User & { pin?: string }) | null = null;
        let foundUser = false;

        const localUsersJson = localStorage.getItem('ks_db_users');
        if (localUsersJson) {
          try {
            const localUsers = JSON.parse(localUsersJson) as Array<User & { pin?: string }>;
            const matched = localUsers.find((u) => u.phone && u.phone.replace(/\D/g, '') === cleanedPhone);
            if (matched) {
              userData = matched;
              foundUser = true;
            }
          } catch (err) {
            console.warn("Error parsing local users db", err);
          }
        }
        
        if (foundUser && userData) {
          if (userData.pin === pin || getFakePassword(userData.pin || '') === getFakePassword(pin)) {
            setUser(userData);
            localStorage.setItem('ks_session_user', JSON.stringify(userData));
            localStorage.setItem('ks_session_expiry', (Date.now() + 7 * 24 * 60 * 60 * 1000).toString());
            localStorage.setItem('ks_is_local_only', 'true');
            return true;
          } else {
             throw new Error("Invalid Security Code. Please try again.");
          }
        }
        
        throw new Error("No account found for this phone number. Please register first.");
      }
    } catch (e: unknown) {
      console.error(e);
      throw new Error(e instanceof Error ? e.message : "Failed to sign in. Check your phone and Security Code.");
    }
  };

  const register = async (data: Record<string, unknown>) => {
    const cleanedPhone = String(data.phone || '').replace(/\D/g, '');
    const email = getFakeEmail(cleanedPhone);

    const res = await fetch('/api/auth/register', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: data.name,
        phone: data.phone,
        email: data.email || null,
        pin: data.pin,
        role: data.role || 'supplier',
        village: data.village,
        state: data.state,
        district: data.district,
        city: data.city,
        pincode: data.pincode,
        landSize: data.landSize,
      }),
    });

    const payload = await res.json().catch(() => ({}));
    if (!res.ok || !payload.success || !payload.user) {
      throw new Error(payload.error || 'Failed to create account. Please try again.');
    }

    const registeredUser: User = {
      uid: payload.user.uid,
      name: payload.user.name,
      email: payload.user.email || null,
      role: payload.user.role || 'supplier',
      phone: payload.user.phone,
      village: payload.user.village,
      state: payload.user.state,
      district: payload.user.district,
      city: payload.user.city,
      pincode: payload.user.pincode,
      landSize: payload.user.landSize,
    };

    // Sync client-side auth session & cache using the server-created canonical user
    localStorage.setItem('ks_session_user', JSON.stringify(registeredUser));
    localStorage.setItem('ks_session_expiry', (Date.now() + 7 * 24 * 60 * 60 * 1000).toString());
    localStorage.removeItem('ks_is_local_only');
    saveToLocalUsersCache(registeredUser);
    await authClient.signUp(email, getFakePassword(String(data.pin || '')), {
      uid: registeredUser.uid,
      email: registeredUser.email,
      displayName: registeredUser.name,
      phoneNumber: registeredUser.phone || null,
    });
    setUser(registeredUser);
    setPendingVerification(null);
  };

  const setSessionUser = (userData: User, isLocalOnly: boolean = false) => {
    setUser(userData);
    localStorage.setItem('ks_session_user', JSON.stringify(userData));
    localStorage.setItem('ks_session_expiry', (Date.now() + 7 * 24 * 60 * 60 * 1000).toString());
    saveToLocalUsersCache(userData);
    if (isLocalOnly) {
      localStorage.setItem('ks_is_local_only', 'true');
    } else {
      localStorage.removeItem('ks_is_local_only');
    }
  };

  const logout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
    } catch {
      // ignore network error on logout
    }
    try {
      await authClient.signOut();
    } catch (e) {
      console.error(e);
    }
    try {
      await clearIndexedDb();
      localStorage.clear();
    } catch (e) {
      console.warn("Failed to clear local caches on logout:", e);
    }
    setUser(null);
    setPendingVerification(null);
    localStorage.removeItem('ks_session_user');
    localStorage.removeItem('ks_session_expiry');
    localStorage.removeItem('ks_is_local_only');
  };

  const updateUser = async (updates: Partial<User>) => {
    if (!user) return;
    const updatedUser = { ...user, ...updates };
    
    await dbClient.set('users', user.uid, updatedUser);
    
    setUser(updatedUser);
    localStorage.setItem('ks_session_user', JSON.stringify(updatedUser));
    saveToLocalUsersCache(updatedUser);
  };

  return (
    <AuthContext.Provider value={{ user, loading, pendingVerification: pendingVerificationState, setPendingVerification, login, register, setSessionUser, logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
};
