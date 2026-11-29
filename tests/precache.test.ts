import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { injectPrecache } from "../build/precache";

function fakeDist(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "store-walk-dist-"));
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(join(dir, name, ".."), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  return dir;
}

const sw = readFileSync("public/sw.js", "utf8");

describe("injectPrecache", () => {
  it("lists every built file except sw.js and names the cache after their contents", () => {
    const dir = fakeDist({ "index.html": "<html>", "assets/index-a1.js": "js", "icon.svg": "<svg>", "sw.js": sw });
    expect(injectPrecache(dir)).toEqual(["/assets/index-a1.js", "/icon.svg", "/"]);
    const out = readFileSync(join(dir, "sw.js"), "utf8");
    expect(out).toContain('const PRECACHE = ["/assets/index-a1.js","/icon.svg","/"];');
    const cache = out.match(/const CACHE = "(store-walk-[0-9a-f]{12})";/)?.[1];
    expect(cache).toBeTruthy();

    const changed = fakeDist({ "index.html": "<html>", "assets/index-a1.js": "js2", "icon.svg": "<svg>", "sw.js": sw });
    injectPrecache(changed);
    expect(readFileSync(join(changed, "sw.js"), "utf8")).not.toContain(cache!);
  });

  it("fails the build when sw.js has no markers, for example when run twice", () => {
    const dir = fakeDist({ "index.html": "<html>", "sw.js": sw });
    injectPrecache(dir);
    expect(() => injectPrecache(dir)).toThrow(/missing the precache markers/);
  });
});
