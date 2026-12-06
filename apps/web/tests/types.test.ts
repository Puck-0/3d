import { describe, expect, test } from "vitest";
import { DEFAULT_SETTINGS, VIEWS } from "../src/types";

describe("defaults", () => {
  test("GLB is always requested", () => expect(DEFAULT_SETTINGS.target_formats).toContain("glb"));
  test("front view is the first listed angle", () => expect(VIEWS[0].value).toBe("front"));
  test("view values are unique", () => expect(new Set(VIEWS.map(v => v.value)).size).toBe(VIEWS.length));
});
