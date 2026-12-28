import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Notice } from "../src/editor/Notice";
import { saveFile } from "../src/editor/export";

const share = vi.hoisted(() => vi.fn());
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => true }, registerPlugin: () => ({}) }));
vi.mock("@capacitor/filesystem", () => ({ Directory: { Cache: "CACHE" }, Filesystem: { writeFile: async () => ({ uri: "file:///x" }) } }));
vi.mock("@capacitor/share", () => ({ Share: { share } }));

vi.stubGlobal("FileReader", class {
  result = "data:text/plain;base64,eA=="; onload = () => {};
  readAsDataURL() { queueMicrotask(() => this.onload()); }
});

describe("messages", () => {
  const html = (tone: "error" | "success", onClose?: () => void) => renderToStaticMarkup(createElement(Notice, { text: "hello", tone, onClose }));
  it("announces errors as alerts and successes as status", () => {
    expect(html("error")).toContain('role="alert"');
    expect(html("success")).toContain('role="status"');
  });
  it("offers a dismiss button only when it can close", () => {
    expect(html("error")).not.toContain("<button");
    expect(html("error", () => {})).toContain("Dismiss message");
  });
});

describe("saveFile", () => {
  it("reports success only when the share sheet was not cancelled", async () => {
    share.mockResolvedValueOnce({});
    expect(await saveFile("x", "a.txt", "text/plain")).toBe(true);
    share.mockRejectedValueOnce(new Error("Share canceled"));
    expect(await saveFile("x", "a.txt", "text/plain")).toBe(false);
    share.mockRejectedValueOnce(new Error("disk full"));
    await expect(saveFile("x", "a.txt", "text/plain")).rejects.toThrow("disk full");
  });
});

describe("design tokens", () => {
  it("editor.css writes no interface color directly", () => {
    expect(readFileSync("src/editor/editor.css", "utf8").match(/#[0-9a-f]{6}\b/gi)).toBeNull();
  });
});
