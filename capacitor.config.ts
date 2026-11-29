import type { CapacitorConfig } from '@capacitor/cli';

const serverUrl = (process.env.CAPACITOR_SERVER_URL || '').trim();

const config: CapacitorConfig = {
  appId: 'com.caesar.app',
  appName: 'قيصر | CAESAR',
  webDir: 'dist',
  android: {
    allowMixedContent: true,
    backgroundColor: '#0C335C',
  },
  server: serverUrl
    ? {
        url: serverUrl,
        cleartext: serverUrl.startsWith('http://'),
      }
    : {
        androidScheme: 'https',
      },
};

export default config;
