import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.alihussain.qalamstudio',
  appName: 'Qalam Studio',
  webDir: 'dist',
  backgroundColor: '#09090b',
  server: {
    androidScheme: 'https',
    cleartext: false,
  },
  android: {
    allowMixedContent: true,
    backgroundColor: '#09090b',
  },
};

export default config;
