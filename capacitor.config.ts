import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.voidapp.app',
  appName: 'VOID',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
};

export default config;
