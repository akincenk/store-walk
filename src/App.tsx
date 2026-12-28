import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Editor } from "./Editor";
import type { EditorMode } from "./edit";
import { Home } from "./Home";
import { lang, onLangChange } from "./i18n";
import { UpdateBanner } from "./update";
import { WalkView } from "./WalkView";

type Route = { view: "walk"; id: string } | { view: "editor"; mode: EditorMode; id: string };

/** The open screen lives in the URL, so reload keeps it open and browser Back returns to the list. */
function routeFromHash(hash: string): Route | null {
  const m = /^#(?:walk\/(.+)|checklist\/(?:(new)|(copy|edit)\/(.+)))$/.exec(hash);
  if (!m) return null;
  try {
    if (m[1]) return { view: "walk", id: decodeURIComponent(m[1]) };
    return { view: "editor", mode: (m[2] ?? m[3]) as EditorMode, id: decodeURIComponent(m[4] ?? "") };
  } catch {
    return null; // malformed escape in a hand-typed URL
  }
}

export function App() {
  useSyncExternalStore(onLangChange, lang); // every screen reads its texts while rendering
  const [hash, setHash] = useState(location.hash);

  const leaving = useRef(false);

  useEffect(() => {
    const sync = () => {
      leaving.current = false;
      setHash(location.hash);
    };
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);

  function go(to: string) {
    history.pushState({ opened: to }, "", to);
    setHash(to);
  }

  function back() {
    // Opened from the list in this tab: step back, so the history does not grow list, walk, list, walk.
    if ((history.state as { opened?: string } | null)?.opened === hash) {
      // The screen changes only when the browser is done; a second tap before that would leave the app.
      if (leaving.current) return;
      leaving.current = true;
      history.back();
    } else {
      history.replaceState(null, "", location.pathname + location.search);
      setHash("");
    }
  }

  const route = routeFromHash(hash);
  return (
    <>
      <UpdateBanner />
      {route?.view === "walk" ? (
        <WalkView key={route.id} id={route.id} onBack={back} />
      ) : route ? (
        <Editor key={hash} mode={route.mode} id={route.id} onBack={back} />
      ) : (
        <Home
          onOpen={(id) => go(`#walk/${encodeURIComponent(id)}`)}
          onEdit={(mode, id) =>
            go(id === undefined ? `#checklist/${mode}` : `#checklist/${mode}/${encodeURIComponent(id)}`)
          }
        />
      )}
    </>
  );
}
