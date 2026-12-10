import { beforeEach, vi } from "vitest";

// Tests never touch the network: any real fetch fails loudly.
beforeEach(() => {
  vi.stubGlobal("fetch", () => {
    throw new Error("network access is blocked in tests");
  });
});
