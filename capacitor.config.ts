import type { CapacitorConfig } from '@capacitor/cli';

const rawMode = String(
  process.env.APP_MODE || process.env.VITE_APP_MODE || 'admin'
)
  .trim()
  .toLowerCase();

const appIdentity =
  rawMode === 'message' || rawMode === 'gg-message'
    ? {
        appId: 'com.glamourgalleria.message',
        appName: 'GG MESSAGE',
      }
    : rawMode === 'storefront' || rawMode === 'customer'
      ? {
          appId: 'com.glamourgalleria.shopping',
          appName: 'GG SHOPPING',
        }
      : {
          appId: 'com.glamourgalleria.admin',
          appName: 'GG Admin Panel',
        };

const isMessageTarget = rawMode === 'message' || rawMode === 'gg-message';

const config: CapacitorConfig = {
  appId: appIdentity.appId,
  appName: appIdentity.appName,
  webDir: 'dist',
  server: {
    ...(isMessageTarget
      ? {
          url: 'https://message.glamourgalleria.top',
          cleartext: false,
          errorPath: 'offline.html',
        }
      : {}),
    androidScheme: 'https',
    allowNavigation: [
      'message.glamourgalleria.top',
      'ge.glamourgalleria.top',
      'glamourgalleria.top',
      '*.glamourgalleria.top',
      'ggadminpanel-jade.vercel.app',
      'rahul-bill.firebaseapp.com',
      '*.firebaseapp.com',
      'accounts.google.com',
      '*.googleapis.com',
      '*.google.com',
      'res.cloudinary.com',
      '*.cloudinary.com',
      'github.com',
      '*.github.com',
      '*.githubusercontent.com',
    ],
  },
  android: {
    allowMixedContent: true,
    captureInput: true,
    webContentsDebuggingEnabled: false,
    overrideUserAgent:
      'Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  },
};

export default config;
