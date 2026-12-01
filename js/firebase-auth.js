// Real Firebase Google Auth Wrapper (uses Firebase CDN Modular SDK v11)
// Falls back gracefully if js/firebase-config.js is not configured yet.

let authInstance = null;
let googleProvider = null;
let allowedEmails = [];
let firebaseAuthModule = null;
let initStatus = 'NOT_CONFIGURED'; // 'READY' | 'NOT_CONFIGURED' | 'ERROR'
let initErrorMsg = '';

async function loadFirebaseConfig() {
  // 1) Local file (js/firebase-config.js)
  try {
    const cfgMod = await import('./firebase-config.js');
    if (cfgMod?.firebaseConfig?.apiKey && !cfgMod.firebaseConfig.apiKey.includes('여기에_')) {
      return {
        cfg: cfgMod.firebaseConfig,
        emails: (cfgMod.ALLOWED_ADMIN_EMAILS || []).map((e) => String(e).trim().toLowerCase())
      };
    }
  } catch {
    // Fallback to Vercel Serverless endpoint below
  }

  // 2) Vercel Serverless endpoint (/api/firebase-config)
  const resp = await fetch('/api/firebase-config', { cache: 'no-store' });
  if (resp.ok) {
    const json = await resp.json();
    if (json?.ok && json.firebaseConfig?.apiKey) {
      return {
        cfg: json.firebaseConfig,
        emails: json.allowedAdminEmails || []
      };
    }
  }
  return null;
}

export async function initFirebaseAuth() {
  if (initStatus === 'READY' && authInstance) {
    return { ready: true, auth: authInstance };
  }
  try {
    const loaded = await loadFirebaseConfig();
    if (!loaded) {
      initStatus = 'NOT_CONFIGURED';
      return { ready: false, reason: 'NOT_CONFIGURED' };
    }
    const { cfg, emails } = loaded;
    allowedEmails = emails;

    const appMod = await import('https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js');
    firebaseAuthModule = await import('https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js');

    const app = appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(cfg);
    authInstance = firebaseAuthModule.getAuth(app);
    googleProvider = new firebaseAuthModule.GoogleAuthProvider();
    googleProvider.setCustomParameters({ prompt: 'select_account' });
    initStatus = 'READY';
    return { ready: true, auth: authInstance };
  } catch (err) {
    initStatus = 'NOT_CONFIGURED';
    initErrorMsg = err?.message || 'firebase-config.js 없음';
    return { ready: false, reason: 'NOT_CONFIGURED', error: initErrorMsg };
  }
}

export async function signInWithGoogle() {
  const res = await initFirebaseAuth();
  if (!res.ready || !firebaseAuthModule) {
    return { ok: false, error: 'Firebase 설정 파일(js/firebase-config.js)이 아직 준비되지 않았습니다.' };
  }
  try {
    const cred = await firebaseAuthModule.signInWithPopup(authInstance, googleProvider);
    const user = cred.user;
    const email = (user.email || '').toLowerCase();

    // PRD §05, T15: 승인된 관리자 이메일 목록이 설정되어 있으면 검증
    if (allowedEmails.length > 0 && !allowedEmails.includes(email)) {
      await firebaseAuthModule.signOut(authInstance);
      return {
        ok: false,
        error: `승인되지 않은 구글 계정(${user.email})입니다. ALLOWED_ADMIN_EMAILS에 추가해 주세요.`
      };
    }

    return {
      ok: true,
      user: {
        uid: user.uid,
        email: user.email,
        name: user.displayName || user.email,
        role: 'OWNER',
        isRealGoogle: true
      }
    };
  } catch (err) {
    return { ok: false, error: err?.message || '구글 로그인 중 오류가 발생했습니다.' };
  }
}

export async function signOutGoogle() {
  if (authInstance && firebaseAuthModule) {
    try {
      await firebaseAuthModule.signOut(authInstance);
    } catch {
      // ignore
    }
  }
}

export function getFirebaseInitStatus() {
  return { status: initStatus, error: initErrorMsg };
}
