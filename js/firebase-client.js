import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js";
import { getAI, getGenerativeModel, GoogleAIBackend } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-ai.js";
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-app-check.js";
import { firebaseConfig, appCheckConfig } from "./firebase-config.js?v=20261215-3";

export const app = initializeApp(firebaseConfig);

const onLocalhost = ["localhost", "127.0.0.1"].includes(globalThis.location?.hostname);
if (onLocalhost && appCheckConfig.recaptchaEnterpriseSiteKey) {
  // Firebase prints a one-time debug token in the browser console for local registration.
  // Never replace `true` with a literal token or commit a debug token.
  self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
}

export const appCheck = appCheckConfig.recaptchaEnterpriseSiteKey
  ? initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(appCheckConfig.recaptchaEnterpriseSiteKey),
      isTokenAutoRefreshEnabled: true,
    })
  : null;

export const auth = getAuth(app);
export const db = getFirestore(app);

export const aiModel = appCheck
  ? getGenerativeModel(getAI(app, {
      backend: new GoogleAIBackend(),
      useLimitedUseAppCheckTokens: true,
    }), {
      model: "gemini-3.8-flash",
      generationConfig: {
        candidateCount: 1,
        maxOutputTokens: 700,
        temperature: 0.25,
        responseMimeType: "application/json",
      },
    })
  : null;
