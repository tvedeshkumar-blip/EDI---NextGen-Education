import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const firebaseServicePath = path.resolve(__dirname, "../src/services/firebaseService.js");
const quizDetailPath = path.resolve(__dirname, "../src/pages/QuizDetail.jsx");

describe("Stage 4: Quiz Local Fallback Guard for Authenticated Users", () => {
  it("supports allowLocalFallback option in getQuizById and returns null when disabled", () => {
    const serviceSrc = fs.readFileSync(firebaseServicePath, "utf8");
    assert.ok(serviceSrc.includes("export async function getQuizById(id, { allowLocalFallback = true, isOfflineDemo = false } = {})"));
    assert.ok(serviceSrc.includes("if (!allowLocalFallback) {\n    return null;\n  }") ||
      serviceSrc.includes("if (!allowLocalFallback) {\r\n    return null;\r\n  }"));
  });

  it("disables local fallback for authenticated Firebase users and shows actionable feedback in QuizDetail.jsx", () => {
    const quizDetailSrc = fs.readFileSync(quizDetailPath, "utf8");
    assert.ok(quizDetailSrc.includes("allowLocalFallback: !isFirebaseUser"));
    assert.ok(quizDetailSrc.includes("getQuizById(id,"));
    assert.ok(quizDetailSrc.includes("Quiz Unavailable for Server Grading"));
    assert.ok(quizDetailSrc.includes("if (isFirebaseUser) {"));
    assert.ok(quizDetailSrc.includes("await submitQuizAnswersToServer("));
  });
});
