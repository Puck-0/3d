import { describe, expect, it, vi } from "vitest";
import { runInBackground } from "../src/code/background";

const fake = () => ({ postMessage: vi.fn(), terminate: vi.fn() }) as unknown as Worker;

describe("background scripts", () => {
  it("can be stopped", async () => {
    const worker = fake(), stop = new AbortController();
    const result = runInBackground(new ArrayBuffer(0), "", stop.signal, () => worker);
    stop.abort();
    await expect(result).rejects.toThrow("Stopped");
    expect(worker.terminate).toHaveBeenCalled();
  });
  it("times out", async () => {
    await expect(runInBackground(new ArrayBuffer(0), "", new AbortController().signal, fake, 5)).rejects.toThrow("too long");
  });
});
