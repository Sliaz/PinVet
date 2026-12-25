import { describe, expect, it } from "vitest";
import { createProgram, PINVET_VERSION } from "../src/index.js";

describe("PinVet CLI scaffold", () => {
  it("exports version and registers core commands", () => {
    expect(PINVET_VERSION).toBe("0.1.0");
    const program = createProgram();
    const commandNames = program.commands.map((c) => c.name());
    expect(commandNames).toEqual(["wizard", "scan", "init", "profile"]);
  });
});
