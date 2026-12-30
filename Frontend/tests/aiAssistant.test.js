import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  WELCOME_MESSAGE,
  createInitialMessages,
  appendInitialQueryResponse
} from "../src/pages/aiAssistantUtils.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const aiAssistantPath = path.resolve(__dirname, "../src/pages/AIAssistant.jsx");

describe("AIAssistant initialQuery & Strict Mode Regression", () => {
  it("should initialize with only the welcome message when initialQuery is empty", () => {
    const msgs = createInitialMessages("");
    assert.equal(msgs.length, 1);
    assert.equal(msgs[0].id, WELCOME_MESSAGE.id);
  });

  it("should include the trimmed initialQuery user message on initial mount", () => {
    const msgs = createInitialMessages("  Explain ESP32 pinout  ");
    assert.equal(msgs.length, 2);
    assert.equal(msgs[1].sender, "user");
    assert.equal(msgs[1].text, "Explain ESP32 pinout");
  });

  it("should not duplicate the initial user message when appending the AI response", () => {
    const initial = createInitialMessages("Explain ESP32 pinout");
    const updated = appendInitialQueryResponse(initial, "Explain ESP32 pinout", {
      text: "ESP32 operates at 3.3V logic.",
      related: null
    });
    assert.equal(updated.length, 3);
    assert.equal(updated[1].sender, "user");
    assert.equal(updated[2].sender, "ai");
    assert.equal(updated[2].text, "ESP32 operates at 3.3V logic.");
  });

  it("should append both user and AI messages when initialQuery changes on route navigation", () => {
    const initial = createInitialMessages("Explain ESP32 pinout");
    const afterFirst = appendInitialQueryResponse(initial, "Explain ESP32 pinout", {
      text: "ESP32 operates at 3.3V logic.",
      related: null
    });
    const afterNav = appendInitialQueryResponse(afterFirst, "What is an LDR?", {
      text: "An LDR is a light-dependent resistor.",
      related: null
    });
    assert.equal(afterNav.length, 5);
    assert.equal(afterNav[3].sender, "user");
    assert.equal(afterNav[3].text, "What is an LDR?");
    assert.equal(afterNav[4].sender, "ai");
    assert.equal(afterNav[4].text, "An LDR is a light-dependent resistor.");
  });

  it("should guard against Strict Mode duplicate submissions and key session by initialQuery in AIAssistant.jsx", () => {
    const source = fs.readFileSync(aiAssistantPath, "utf8");
    assert.ok(source.includes("submittedInitialQueryRef"));
    assert.ok(source.includes("let cancelled = false;"));
    assert.ok(source.includes("key={initialQuery || \"__default__\"}"));
    assert.ok(!source.includes("eslint-disable"));
    assert.ok(source.includes('from "../context/toastContextInstance"'));
  });
});
