import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

describe("Phase 6 Stage 3 Task 5: General Accessibility Audit", () => {
  it("should provide skip-to-content link and main landmark id in App.jsx and index.css", () => {
    const appSrc = fs.readFileSync(path.resolve("src/App.jsx"), "utf8");
    const cssSrc = fs.readFileSync(path.resolve("src/index.css"), "utf8");
    assert.match(appSrc, /href="#main-content" className="skip-link"/);
    assert.match(appSrc, /<main id="main-content"/);
    assert.match(cssSrc, /\.skip-link\s*\{/);
  });

  it("should use semantic radiogroup and radio buttons for quiz options in QuizDetail.jsx", () => {
    const quizSrc = fs.readFileSync(path.resolve("src/pages/QuizDetail.jsx"), "utf8");
    assert.match(quizSrc, /role="radiogroup"/);
    assert.match(quizSrc, /role="radio"/);
    assert.match(quizSrc, /aria-checked=\{isSelected\}/);
  });

  it("should provide role=alert on auth form error banners and label associations", () => {
    const loginSrc = fs.readFileSync(path.resolve("src/pages/Login.jsx"), "utf8");
    const registerSrc = fs.readFileSync(path.resolve("src/pages/Register.jsx"), "utf8");
    const forgotSrc = fs.readFileSync(path.resolve("src/pages/ForgotPassword.jsx"), "utf8");

    assert.match(loginSrc, /role="alert"/);
    assert.match(loginSrc, /htmlFor="login-email"/);
    assert.match(loginSrc, /htmlFor="login-password"/);
    assert.match(registerSrc, /role="alert"/);
    assert.match(forgotSrc, /role="alert"/);
    assert.match(forgotSrc, /role="status"/);
  });

  it("should provide tablist and dialog semantics in AdminDashboard.jsx", () => {
    const adminSrc = fs.readFileSync(path.resolve("src/pages/AdminDashboard.jsx"), "utf8");
    assert.match(adminSrc, /role="tablist"/);
    assert.match(adminSrc, /role="tab"/);
    assert.match(adminSrc, /aria-selected=\{activeTab === tab\.id\}/);
    assert.match(adminSrc, /role="dialog"/);
    assert.match(adminSrc, /aria-modal="true"/);
    assert.match(adminSrc, /aria-labelledby="add-component-modal-title"/);
  });
});
