import { realpath, rm } from "node:fs/promises";
import path from "node:path";

export async function removeNativeWorkspace(workspace) {
  const resolved = await realpath(workspace).catch(error => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
  if (!resolved) return;
  if (path.relative(workspace, resolved) !== "") throw Error("Refusing to remove a redirected test workspace.");
  await rm(resolved, { recursive: true, force: true, maxRetries: 8, retryDelay: 150 });
}

export async function removeWebviewProfile(runDirectory) {
  const profile = path.join(runDirectory, "webview");
  try {
    await removeNativeWorkspace(profile);
  } catch (error) {
    console.error(`Could not clean up the WebView2 test profile at ${profile}:`, error);
    process.exitCode = 1;
  }
}
