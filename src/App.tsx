import { useState } from "react";
import { Home } from "./Home";
import { UpdateBanner } from "./update";
import { WalkView } from "./WalkView";

export function App() {
  const [openId, setOpenId] = useState<string | null>(null);
  return (
    <>
      <UpdateBanner />
      {openId ? <WalkView id={openId} onBack={() => setOpenId(null)} /> : <Home onOpen={setOpenId} />}
    </>
  );
}
