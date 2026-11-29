import { isCancelled } from "./presentation";

export type ImageToolOperation = "inspect" | "preview" | "queue";
interface Hooks {
  command<T>(name: string, args?: Record<string, unknown>): Promise<T>;
  render(): void;
}

let lastRequestId = 0;

export function nextImageRequestId() {
  lastRequestId = Math.max(Date.now() * 1000 + 704, lastRequestId + 1000);
  return lastRequestId;
}

export function createImageToolRequest(hooks: Hooks, report: (kind: ImageToolOperation, message: string | null) => void) {
  let active: { kind: ImageToolOperation; id: number } | null = null;

  async function run(kind: ImageToolOperation, work: (id: number, isCurrent: () => boolean) => Promise<void>) {
    if (active) return false;
    const operation = { kind, id: kind === "queue" ? 0 : nextImageRequestId() };
    const isCurrent = () => active === operation;
    active = operation;
    report(kind, null);
    hooks.render();
    try { await work(operation.id, isCurrent); }
    catch (cause) {
      if (isCurrent() && !isCancelled(cause)) report(kind, (cause instanceof Error ? cause.message : String(cause)).slice(0, 500));
    }
    if (!isCurrent()) return false;
    active = null;
    hooks.render();
    return true;
  }

  function cancel() {
    if (!active?.id) return;
    const requestId = active.id;
    active = null;
    void hooks.command("cancel_file_source_inspection", { requestId }).catch(() => {});
  }

  return { get busy() { return active?.kind ?? null; }, get requestId() { return active?.id ?? 0; }, run, cancel };
}
