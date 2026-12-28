import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.shivagro.legder',
  appName: 'Legder',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    backgroundColor: '#F8FAFC',
    allowMixedContent: false,
  },
};

export default config;
