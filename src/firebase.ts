// Import the functions you need from the SDKs you need
import { initializeApp, type FirebaseApp } from "firebase/app";
import { getAnalytics, type Analytics } from "firebase/analytics";

// Firebase configuration from environment variables
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
};

// Check if Firebase is configured
const isFirebaseConfigured = firebaseConfig.apiKey && firebaseConfig.projectId;

// Production bundles use the same Firebase config during local Hosting QA.
// URL.hostname normalizes IPv4 literals and brackets IPv6 literals.
function isLocalPreview(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  return host === "localhost" || host.endsWith(".localhost") ||
    /^127(?:\.\d{1,3}){3}$/.test(host) || host === "[::1]" ||
    host === "0.0.0.0" || host === "[::]";
}

// Initialize Firebase only if configured
let app: FirebaseApp | null = null;
let analytics: Analytics | null = null;

if (isFirebaseConfigured) {
  const configuredApp = initializeApp(firebaseConfig);
  app = configuredApp;
  // Storage adapters still need the app when analytics is disabled.
  if (typeof window !== 'undefined' && !isLocalPreview(window.location.hostname)) {
    // Installations rejects its initial request if the browser starts offline.
    if (window.navigator?.onLine === false) {
      const onReconnect = () => {
        if (!window.navigator.onLine) return;
        window.removeEventListener('online', onReconnect);
        analytics = getAnalytics(configuredApp);
      };
      window.addEventListener('online', onReconnect);
    } else {
      analytics = getAnalytics(configuredApp);
    }
  }
} else {
  console.warn('[Firebase] Not configured. Set VITE_FIREBASE_* environment variables to enable Firebase.');
}

export { app, analytics };
