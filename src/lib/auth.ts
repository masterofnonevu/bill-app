import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/drive.file',
];

let authInstance: ReturnType<typeof getAuth> | null = null;
let providerInstance: GoogleAuthProvider | null = null;

function getAuthSafely() {
  if (authInstance && providerInstance) {
    return { auth: authInstance, provider: providerInstance };
  }
  const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  authInstance = getAuth(app);
  providerInstance = new GoogleAuthProvider();
  for (const scope of WORKSPACE_SCOPES) {
    providerInstance.addScope(scope);
  }
  providerInstance.setCustomParameters({ prompt: 'select_account' });
  return { auth: authInstance, provider: providerInstance };
}

let isSigningIn = false;
// Keep OAuth access token strictly in memory — never in localStorage or sessionStorage.
let cachedAccessToken: string | null = null;

export const initAuth = (
  onAuthSuccess: (user: User, token: string) => void,
  onAuthFailure: () => void
) => {
  try {
    const { auth } = getAuthSafely();
    return onAuthStateChanged(
      auth,
      (user: User | null) => {
        if (user) {
          if (cachedAccessToken) {
            onAuthSuccess(user, cachedAccessToken);
          } else if (!isSigningIn) {
            cachedAccessToken = null;
            onAuthFailure();
          }
        } else {
          cachedAccessToken = null;
          onAuthFailure();
        }
      },
      () => {
        cachedAccessToken = null;
        onAuthFailure();
      }
    );
  } catch {
    onAuthFailure();
    return () => {};
  }
};

export const googleSignIn = async (): Promise<{ user: User; accessToken: string } | null> => {
  try {
    isSigningIn = true;
    const { auth, provider } = getAuthSafely();
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Could not retrieve Google access token. Please try signing in again.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = async (): Promise<string | null> => {
  return cachedAccessToken;
};

export const clearCachedToken = () => {
  cachedAccessToken = null;
};

export const logout = async () => {
  try {
    const { auth } = getAuthSafely();
    await auth.signOut();
  } catch {
    // ignore offline sign-out errors
  }
  cachedAccessToken = null;
};
