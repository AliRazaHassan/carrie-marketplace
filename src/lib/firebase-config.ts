export type FirebaseWebConfig = {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
};

/** Only public web-app configuration is passed to the sign-in button. */
export function getFirebaseWebConfig(): FirebaseWebConfig | null {
  if (process.env.FIREBASE_AUTH_ENABLED !== "true") return null;
  const apiKey = process.env.FIREBASE_WEB_API_KEY?.trim();
  const authDomain = process.env.FIREBASE_AUTH_DOMAIN?.trim();
  const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
  const appId = process.env.FIREBASE_APP_ID?.trim();
  if (!apiKey || !authDomain || !projectId || !appId) return null;
  return { apiKey, authDomain, projectId, appId };
}
