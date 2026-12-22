import { useEffect, useState } from "react";
import { Home } from "./Home";
import { UpdateBanner } from "./update";
import { WalkView } from "./WalkView";

/** The open walk lives in the URL (#walk/<id>), so reload keeps it open and browser Back returns to the list. */
function walkIdFromHash(hash: string): string | null {
  const m = /^#walk\/(.+)$/.exec(hash);
  if (!m) return null;
  try {
    return decodeURIComponent(m[1]);
  } catch {
    return null; // malformed escape in a hand-typed URL
  }
}

export function App() {
  const [openId, setOpenId] = useState(() => walkIdFromHash(location.hash));

  useEffect(() => {
    const sync = () => setOpenId(walkIdFromHash(location.hash));
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);

  function open(id: string) {
    history.pushState({ walk: id }, "", `#walk/${encodeURIComponent(id)}`);
    setOpenId(id);
  }

  function back() {
    // Opened from the list in this tab: step back, so the history does not grow list, walk, list, walk.
    if ((history.state as { walk?: string } | null)?.walk === openId) {
      history.back();
    } else {
      history.replaceState(null, "", location.pathname + location.search);
      setOpenId(null);
    }
  }

  return (
    <>
      <UpdateBanner />
      {openId ? <WalkView id={openId} onBack={back} /> : <Home onOpen={open} />}
    </>
  );
}
