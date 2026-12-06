import { registerRootComponent } from "expo";
import * as SplashScreen from "expo-splash-screen";
import App from "./App";

// Hold the native Android OS splash until LaunchOverlay paints frame 0 (t = 0)
// so Android's launcher icon splash never overlaps the calligraphy reveal.
void SplashScreen.preventAutoHideAsync().catch(() => {
  // Ignore on runtimes where native splash locking is unsupported (e.g., web).
});

registerRootComponent(App);
