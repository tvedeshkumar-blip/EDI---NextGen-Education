import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { getNextMenuIndex } from "../src/components/common/navbarUtils.js";

describe("Phase 6 Stage 3 Task 2: Navigation Accessibility", () => {
  it("should wrap ArrowDown and ArrowUp across dropdown menu items", () => {
    assert.equal(getNextMenuIndex(-1, "ArrowDown", 4), 0);
    assert.equal(getNextMenuIndex(0, "ArrowDown", 4), 1);
    assert.equal(getNextMenuIndex(3, "ArrowDown", 4), 0);

    assert.equal(getNextMenuIndex(0, "ArrowUp", 4), 3);
    assert.equal(getNextMenuIndex(-1, "ArrowUp", 4), 3);
    assert.equal(getNextMenuIndex(2, "ArrowUp", 4), 1);
  });

  it("should jump to first and last items on Home and End", () => {
    assert.equal(getNextMenuIndex(2, "Home", 4), 0);
    assert.equal(getNextMenuIndex(0, "End", 4), 3);
    assert.equal(getNextMenuIndex(0, "ArrowDown", 0), -1);
  });

  it("should include required ARIA, keyboard, focus, and outside-click hooks in Navbar.jsx", () => {
    const navbarSrc = fs.readFileSync(
      path.resolve("src/components/common/Navbar.jsx"),
      "utf8"
    );
    assert.match(navbarSrc, /aria-label="Primary navigation"/);
    assert.match(navbarSrc, /aria-haspopup="menu"/);
    assert.match(navbarSrc, /aria-expanded=\{userDropdownOpen\}/);
    assert.match(navbarSrc, /aria-controls="user-account-menu"/);
    assert.match(navbarSrc, /role="menu"/);
    assert.match(navbarSrc, /role="menuitem"/);
    assert.match(navbarSrc, /aria-expanded=\{mobileMenuOpen\}/);
    assert.match(navbarSrc, /aria-controls="mobile-navigation-drawer"/);
    assert.match(navbarSrc, /e\.key === "Escape"/);
    assert.match(navbarSrc, /mousedown/);
  });

  it("should define :focus-visible indicators in index.css", () => {
    const cssSrc = fs.readFileSync(path.resolve("src/index.css"), "utf8");
    assert.match(cssSrc, /:focus-visible/);
  });
});
