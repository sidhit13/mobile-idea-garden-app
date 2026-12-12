import { SplashScreen } from "@capacitor/splash-screen";
import { createSupabaseAccount } from "./account";
import { mountApp } from "./app";
import { hideLaunchScreenOnceDrawn } from "./launchScreen";
import { startWithAccount } from "./signIn";
import "@fontsource-variable/nunito/wght.css";
import "./style.css";

const root = document.querySelector<HTMLElement>("#app");
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

if (root !== null) {
  // Watch before anything is drawn, so the iPhone app's launch screen hides on the first real screen.
  hideLaunchScreenOnceDrawn(root, () => SplashScreen.hide());
  if (supabaseUrl && supabaseKey) {
    const account = createSupabaseAccount(supabaseUrl, supabaseKey);
    void startWithAccount(root, window.localStorage, account, (session) =>
      mountApp(root, window.localStorage, window, undefined, undefined, undefined, session),
    );
  } else {
    // Without account settings (as in the screenshot checks), the app keeps ideas on this device only.
    mountApp(root, window.localStorage);
  }
}
