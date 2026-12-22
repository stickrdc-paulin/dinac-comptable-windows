import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "cd.stickrdc.dinac.android",
  appName: "DINAC Comptable",
  webDir: "dist",
  server: {
    androidScheme: "https",
  },
  android: {
    allowMixedContent: false,
  },
  // Contourne CORS WebView pour fetch → dinac.stickrdc.cd
  plugins: {
    CapacitorHttp: {
      enabled: true,
    },
  },
};

export default config;
