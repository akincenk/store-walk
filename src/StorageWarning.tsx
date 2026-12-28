import { useEffect, useState } from "react";

type State = "ok" | "not-persistent" | "nearly-full";

async function check(): Promise<State> {
  const storage = navigator.storage as StorageManager | undefined; // missing on plain http
  const { usage = 0, quota = 0 } = (await storage?.estimate?.()) ?? {};
  if (quota > 0 && usage / quota > 0.9) return "nearly-full";
  return (await storage?.persisted?.()) ? "ok" : "not-persistent";
}

/** Asked when a walk starts: there is something to keep from then on, and Firefox shows its question only after a tap. */
export async function askToPersist(): Promise<void> {
  try {
    await navigator.storage?.persist?.();
  } catch {
    // The warning on the home screen covers a browser that refuses.
  }
}

export function StorageWarning() {
  const [state, setState] = useState<State>("ok");
  useEffect(() => {
    check().then(setState, () => setState("not-persistent"));
  }, []);
  if (state === "ok") return null;
  return (
    <p className="notice">
      {state === "nearly-full"
        ? "Storage for this app is nearly full, so new answers may not be saved. "
        : "This browser may delete walks if the device runs low on space or the app is not used for a while. "}
      <a
        href="#backup-heading"
        onClick={(e) => {
          e.preventDefault(); // the hash belongs to the open screen
          const heading = document.getElementById("backup-heading");
          heading?.focus();
          heading?.scrollIntoView?.();
        }}
      >
        Download a backup
      </a>
      {state === "nearly-full" ? " and free some space on the device." : " to keep a copy."}
    </p>
  );
}
