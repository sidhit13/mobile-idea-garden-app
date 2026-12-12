import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'io.github.sidhit13.ideagarden',
  appName: 'Idea Garden',
  webDir: 'dist',
  // Garden green behind the web page while it starts, so the launch screen hands off without a white flash.
  backgroundColor: '#1f4a2b',
  plugins: {
    SplashScreen: {
      // The lightbulb stays up until the app draws its first screen (see src/launchScreen.ts); this is
      // only the longest it can stay, in case the page never says it's ready.
      launchAutoHide: true,
      launchShowDuration: 10000,
      launchFadeOutDuration: 250,
      backgroundColor: '#1f4a2b',
      showSpinner: false,
    },
  },
};

export default config;
