import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signOut,
  type Auth,
  type ConfirmationResult,
} from 'firebase/auth';

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
  messagingSenderId?: string;
  storageBucket?: string;
}

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedConfig: FirebaseWebConfig | null = null;
let recaptchaVerifier: RecaptchaVerifier | null = null;
let recaptchaContainerId: string | null = null;

function readViteConfig(): FirebaseWebConfig | null {
  const env = import.meta.env as Record<string, string | undefined>;
  const apiKey = String(env.VITE_FIREBASE_API_KEY || '').trim();
  const authDomain = String(env.VITE_FIREBASE_AUTH_DOMAIN || '').trim();
  const projectId = String(env.VITE_FIREBASE_PROJECT_ID || '').trim();
  const appId = String(env.VITE_FIREBASE_APP_ID || '').trim();
  const messagingSenderId = String(env.VITE_FIREBASE_MESSAGING_SENDER_ID || '').trim();
  const storageBucket = String(env.VITE_FIREBASE_STORAGE_BUCKET || '').trim();

  if (!apiKey || !authDomain || !projectId || !appId) {
    return null;
  }

  return {
    apiKey,
    authDomain,
    projectId,
    appId,
    ...(messagingSenderId ? { messagingSenderId } : {}),
    ...(storageBucket ? { storageBucket } : {}),
  };
}

export async function loadFirebaseConfig(): Promise<FirebaseWebConfig | null> {
  if (cachedConfig) return cachedConfig;

  const viteCfg = readViteConfig();
  if (viteCfg) {
    cachedConfig = viteCfg;
    return viteCfg;
  }

  try {
    const res = await fetch('/api/otp/firebase-config');
    if (!res.ok) return null;
    const data = await res.json().catch(() => ({}));
    if (data?.configured && data?.config?.apiKey && data?.config?.projectId) {
      cachedConfig = data.config as FirebaseWebConfig;
      return cachedConfig;
    }
    return null;
  } catch {
    return null;
  }
}

async function getFirebaseAuthInstance(): Promise<Auth> {
  if (cachedAuth) return cachedAuth;

  const config = await loadFirebaseConfig();
  if (!config) {
    throw new Error(
      'Firebase Phone Auth is not configured yet. Add FIREBASE_API_KEY, FIREBASE_AUTH_DOMAIN, FIREBASE_PROJECT_ID, and FIREBASE_APP_ID to .env and Render.'
    );
  }

  cachedApp = getApps().length > 0 ? getApps()[0] : initializeApp(config);
  cachedAuth = getAuth(cachedApp);
  cachedAuth.useDeviceLanguage();
  return cachedAuth;
}

export function clearFirebaseRecaptcha() {
  if (recaptchaVerifier) {
    try {
      recaptchaVerifier.clear();
    } catch {
      // Ignore cleanup errors when DOM node is already removed
    }
    recaptchaVerifier = null;
  }
  if (recaptchaContainerId) {
    const el = document.getElementById(recaptchaContainerId);
    if (el) el.innerHTML = '';
  }
  recaptchaContainerId = null;
}

export function mapFirebasePhoneError(err: unknown): string {
  const errObj = err as { code?: unknown; message?: unknown } | null;
  const code = String(errObj?.code || '');
  switch (code) {
    case 'auth/billing-not-enabled':
      return 'Firebase Blaze plan is required to send real SMS. Enable billing in Firebase Console (first 10 SMS/day free) or use a Firebase test phone number.';
    case 'auth/operation-not-allowed': {
      const msg = String(errObj?.message || '').toLowerCase();
      if (msg.includes('region')) {
        return 'SMS to this region is not enabled yet. Enable India (+91) in Firebase Console → Authentication → Settings → SMS region policy.';
      }
      return 'Phone Sign-in is disabled. Enable it in Firebase Console → Authentication → Sign-in method → Phone.';
    }
    case 'auth/unauthorized-domain':
      return 'This domain is not authorized in Firebase Console → Authentication → Settings → Authorized domains.';
    case 'auth/invalid-phone-number':
      return 'Invalid phone number. Please enter a valid 10-digit mobile number.';
    case 'auth/too-many-requests':
      return 'Too many SMS requests from this device/number. Please wait a while and try again.';
    case 'auth/quota-exceeded':
      return 'Daily Firebase SMS quota exceeded (10 free SMS/day on Blaze). Try again later.';
    case 'auth/captcha-check-failed':
    case 'auth/invalid-app-credential':
    case 'auth/missing-client-identifier':
      return 'reCAPTCHA verification failed. Refresh and try again.';
    case 'auth/invalid-verification-code':
      return 'Incorrect SMS OTP code. Please check and try again.';
    case 'auth/code-expired':
      return 'SMS OTP expired. Please tap Resend.';
    case 'auth/network-request-failed':
      return 'Network error while contacting Firebase. Check your internet connection.';
    case 'auth/app-not-authorized':
      return 'This app is not authorized for Firebase Phone Auth.';
    default:
      return String(errObj?.message || 'Firebase Phone verification failed.');
  }
}

export async function sendFirebasePhoneOtp(
  phoneE164: string,
  containerId: string
): Promise<ConfirmationResult> {
  const auth = await getFirebaseAuthInstance();
  clearFirebaseRecaptcha();

  const container = document.getElementById(containerId);
  if (!container) {
    throw new Error('reCAPTCHA container is missing. Please refresh the page and try again.');
  }

  recaptchaContainerId = containerId;
  recaptchaVerifier = new RecaptchaVerifier(auth, containerId, {
    size: 'invisible',
  });

  try {
    return await signInWithPhoneNumber(auth, phoneE164, recaptchaVerifier);
  } catch (err) {
    clearFirebaseRecaptcha();
    throw new Error(mapFirebasePhoneError(err));
  }
}

export async function confirmFirebasePhoneOtp(
  confirmationResult: ConfirmationResult,
  code: string
): Promise<{ idToken: string; phoneNumber: string | null }> {
  try {
    const credential = await confirmationResult.confirm(code);
    const idToken = await credential.user.getIdToken(true);
    const phoneNumber = credential.user.phoneNumber;
    // Sign out the temporary Firebase session so Kisan Saathi's own auth session remains isolated
    if (cachedAuth) {
      await signOut(cachedAuth).catch(() => {});
    }
    return { idToken, phoneNumber };
  } catch (err) {
    throw new Error(mapFirebasePhoneError(err));
  }
}
