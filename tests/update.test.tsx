import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { setWaitingWorker, UpdateBanner, watchForUpdate } from "../src/update";

afterEach(cleanup);

class FakeWorker extends EventTarget {
  state = "installing";
  postMessage = vi.fn();
}

function fakeRegistration(waiting: FakeWorker | null = null) {
  const reg = Object.assign(new EventTarget(), { waiting, installing: null as FakeWorker | null });
  // The fake only has what watchForUpdate uses; tests set `installing` on it directly.
  return reg as unknown as Omit<ServiceWorkerRegistration, "installing"> & { installing: FakeWorker | null };
}

describe("watchForUpdate", () => {
  it("reports a worker that finished installing while a version is running", () => {
    const reg = fakeRegistration();
    const onReady = vi.fn();
    watchForUpdate(reg as unknown as ServiceWorkerRegistration, onReady, () => true);
    const worker = new FakeWorker();
    reg.installing = worker;
    reg.dispatchEvent(new Event("updatefound"));
    worker.state = "installed";
    worker.dispatchEvent(new Event("statechange"));
    expect(onReady).toHaveBeenCalledWith(worker);
  });

  it("reports a worker already waiting when the page loads", () => {
    const worker = new FakeWorker();
    const onReady = vi.fn();
    watchForUpdate(fakeRegistration(worker) as unknown as ServiceWorkerRegistration, onReady, () => true);
    expect(onReady).toHaveBeenCalledWith(worker);
  });

  it("stays quiet on the first install, when nothing controls the page yet", () => {
    const reg = fakeRegistration(new FakeWorker());
    const onReady = vi.fn();
    watchForUpdate(reg as unknown as ServiceWorkerRegistration, onReady, () => false);
    const worker = new FakeWorker();
    reg.installing = worker;
    reg.dispatchEvent(new Event("updatefound"));
    worker.state = "installed";
    worker.dispatchEvent(new Event("statechange"));
    expect(onReady).not.toHaveBeenCalled();
  });
});

describe("UpdateBanner", () => {
  it("shows when a new version waits and asks it to take over on Reload", async () => {
    const user = userEvent.setup();
    render(<UpdateBanner />);
    expect(screen.queryByRole("status")).toBeNull();
    const worker = new FakeWorker();
    act(() => setWaitingWorker(worker as unknown as ServiceWorker));
    expect(screen.getByRole("status").textContent).toMatch(/A new version is ready/);
    await user.click(screen.getByRole("button", { name: "Reload" }));
    expect(worker.postMessage).toHaveBeenCalledWith("skip-waiting");
    act(() => setWaitingWorker(null));
  });
});
