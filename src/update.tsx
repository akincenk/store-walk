import { useSyncExternalStore } from "react";

let waiting: ServiceWorker | null = null;
const listeners = new Set<() => void>();

export function setWaitingWorker(worker: ServiceWorker | null): void {
  waiting = worker;
  listeners.forEach((l) => l());
}

/** Calls onReady with a new service worker once it is installed and waiting to replace the current one. */
export function watchForUpdate(
  reg: ServiceWorkerRegistration,
  onReady: (worker: ServiceWorker) => void,
  hasController = () => Boolean(navigator.serviceWorker.controller),
): void {
  // Without a controller this is the first install, not an update.
  if (reg.waiting && hasController()) onReady(reg.waiting);
  reg.addEventListener("updatefound", () => {
    const worker = reg.installing;
    worker?.addEventListener("statechange", () => {
      if (worker.state === "installed" && hasController()) onReady(worker);
    });
  });
}

export function registerServiceWorker(): void {
  let reloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    // Only reload after the user asked for the update, not when the first install takes control.
    if (waiting && !reloading) {
      reloading = true;
      location.reload();
    }
  });
  void navigator.serviceWorker.register("/sw.js").then((reg) => watchForUpdate(reg, setWaitingWorker));
}

export function UpdateBanner() {
  const worker = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => waiting,
  );
  if (!worker) return null;
  return (
    <div role="status" className="update">
      A new version is ready. Answers already given are saved.{" "}
      <button onClick={() => worker.postMessage("skip-waiting")}>Reload</button>
    </div>
  );
}
