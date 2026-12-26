import { registerRootComponent } from "expo";
import * as SplashScreen from "expo-splash-screen";
import App from "./App";

// Hold the native Android OS splash until App root lays out (with a hard 2.5 s
// safety ceiling in App.tsx) so deep links never freeze on the native splash.
void SplashScreen.preventAutoHideAsync().catch(() => {
  // Ignore on runtimes where native splash locking is unsupported (e.g., web).
});

registerRootComponent(App);
