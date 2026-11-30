import { describe, expect, it } from "vitest";
import {
  assertPrDescriptionShape,
  missingPrDescriptionParts,
  PR_DESCRIPTION_GUIDE,
  PR_DESCRIPTION_TEMPLATE,
} from "./prDescription.js";

const valid = [
  "## Summary",
  "",
  "```diff",
  " save",
  "+  checkShape",
  "```",
  "",
  "## Evidence",
  "",
  "- **Before:** `rejects a bullet list` fails",
  "  **After:** passes",
  "",
  "## Merge Danger",
  "",
  "**Door:** two-way",
  "",
  "**Blast Radius:** Local",
].join("\n");

describe("missingPrDescriptionParts", () => {
  it("accepts a description that follows the template", () => {
    expect(missingPrDescriptionParts(valid)).toEqual([]);
  });

  it("accepts the template itself and the guide's copy of it", () => {
    expect(missingPrDescriptionParts(PR_DESCRIPTION_TEMPLATE)).toEqual([]);
    expect(PR_DESCRIPTION_GUIDE).toContain(PR_DESCRIPTION_TEMPLATE);
  });

  it("ignores heading case, trailing spaces and Windows line endings", () => {
    const loose = valid.replace("## Summary", "## summary  ").replace("## Merge Danger", "## Merge danger");
    expect(missingPrDescriptionParts(loose)).toEqual([]);
    expect(missingPrDescriptionParts(valid.replace(/\n/g, "\r\n"))).toEqual([]);
  });

  it("lists every missing part of a bullet-list description, in template order", () => {
    expect(missingPrDescriptionParts("- add a check\n- update prompts")).toEqual([
      "## Summary",
      "## Evidence",
      "## Merge Danger",
      "**Door:**",
      "**Blast Radius:**",
    ]);
  });

  it("reports a single missing section", () => {
    expect(missingPrDescriptionParts(valid.replace("## Evidence", "Evidence"))).toEqual(["## Evidence"]);
  });

  it("does not accept a heading of another level or with extra words", () => {
    expect(missingPrDescriptionParts(valid.replace("## Summary", "### Summary"))).toEqual(["## Summary"]);
    expect(missingPrDescriptionParts(valid.replace("## Summary", "## Summary of changes"))).toEqual(["## Summary"]);
  });

  it("reports a Merge Danger section without Door or Blast Radius", () => {
    const bare = valid.replace("**Door:** two-way", "Safe.").replace("**Blast Radius:** Local", "");
    expect(missingPrDescriptionParts(bare)).toEqual(["**Door:**", "**Blast Radius:**"]);
  });
});

describe("assertPrDescriptionShape", () => {
  it("passes a description that follows the template", () => {
    expect(() => assertPrDescriptionShape(valid)).not.toThrow();
  });

  it("names what is missing and includes the template and the freeform escape", () => {
    let message = "";
    try {
      assertPrDescriptionShape("## Summary\n\nJust a summary.");
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).toContain("Missing: ## Evidence, ## Merge Danger, **Door:**, **Blast Radius:**.");
    expect(message).toContain(PR_DESCRIPTION_TEMPLATE);
    expect(message).toContain("freeform: true");
  });
});
