import { realpath, rm } from "node:fs/promises";
import path from "node:path";

export async function removeWebviewProfile(runDirectory) {
  const profile = path.join(runDirectory, "webview");
  try {
    const resolved = await realpath(profile);
    if (path.relative(profile, resolved) !== "") {
      throw new Error("Refusing to remove a redirected WebView2 test profile.");
    }
    await rm(resolved, { recursive: true, force: true, maxRetries: 8, retryDelay: 150 });
  } catch (error) {
    if (error.code === "ENOENT") return;
    console.error(`Could not clean up the WebView2 test profile at ${profile}:`, error);
    process.exitCode = 1;
  }
}
