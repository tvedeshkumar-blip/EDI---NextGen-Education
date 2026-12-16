import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

describe("Phase 6 Stage 3 Task 3: Search Modal Accessibility", () => {
  const src = fs.readFileSync(
    path.resolve("src/components/common/SearchModal.jsx"),
    "utf8"
  );
  const cssSrc = fs.readFileSync(path.resolve("src/index.css"), "utf8");

  it("should provide dialog semantics, aria-modal, and accessible title", () => {
    assert.match(src, /role="dialog"/);
    assert.match(src, /aria-modal="true"/);
    assert.match(src, /aria-labelledby="search-modal-title"/);
    assert.match(src, /id="search-modal-title"/);
  });

  it("should provide accessible labels for search input, clear button, and close button", () => {
    assert.match(src, /role="searchbox"/);
    assert.match(src, /aria-label="Search components, experiments, projects, videos, and quizzes"/);
    assert.match(src, /aria-label="Clear search query"/);
    assert.match(src, /aria-label="Close search dialog"/);
  });

  it("should trap Tab/Shift+Tab focus, handle Escape, and restore opener focus on close", () => {
    assert.match(src, /e\.key === "Escape"/);
    assert.match(src, /e\.key === "Tab"/);
    assert.match(src, /e\.shiftKey/);
    assert.match(src, /previousFocusRef\.current = document\.activeElement/);
    assert.match(src, /target\.focus\(\)/);
  });

  it("should render search results as semantic buttons with ArrowDown/ArrowUp navigation", () => {
    assert.match(src, /data-search-result="true"/);
    assert.match(src, /e\.key !== "ArrowDown" && e\.key !== "ArrowUp"/);
    assert.doesNotMatch(src, /<div[^>]*onClick=\{\(\) => handleSelect/);
  });

  it("should announce search results and empty states via polite live region and sr-only CSS", () => {
    assert.match(src, /role="status"/);
    assert.match(src, /aria-live="polite"/);
    assert.match(cssSrc, /\.sr-only\s*\{/);
  });
});
