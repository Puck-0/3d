import { beforeEach, describe, expect, test, vi } from "vitest";

const store = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
});

const { getBase, setBase, fileUrl } = await import("../src/api");

describe("backend address", () => {
  beforeEach(() => store.clear());
  test("is same-origin when nothing is saved", () => expect(getBase()).toBe(""));
  test("uses the saved address and strips a trailing slash", () => {
    setBase("https://api.example.com/");
    expect(getBase()).toBe("https://api.example.com");
  });
  test("clearing the field removes the saved address", () => {
    setBase("https://x.test"); setBase("  ");
    expect(getBase()).toBe("");
  });
  test("file URLs follow the saved address", () => {
    setBase("https://x.test");
    expect(fileUrl("p1", "images/a.png")).toBe("https://x.test/api/files/p1/images/a.png");
  });
});
