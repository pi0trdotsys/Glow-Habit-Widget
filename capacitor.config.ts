import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "app.lovable.glow_habit_widget",
  appName: "Szpila",
  // Static, client-only SPA build produced by `bun run build:cap`.
  webDir: "dist/client",
  // Behind the page until its first paint, right after the splash screen (AppSplash.java).
  backgroundColor: "#0b0d11",
  android: {
    // Allow http://localhost asset serving (default) and keep it self-contained.
  },
  plugins: {
    // The page draws under the system bars (viewport-fit=cover). Until Capacitor finds that out it pads the whole
    // window, and the logo on the splash screen jumps by the height of the navigation bar.
    SystemBars: { initialViewportFitValueHint: "cover" },
    LocalNotifications: {
      // Status-bar icon: the cat with the pin (res/drawable/ic_stat_szpila.xml), Szpila red.
      smallIcon: "ic_stat_szpila",
      iconColor: "#FF4D5E",
    },
  },
};

export default config;
