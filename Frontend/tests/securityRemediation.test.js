import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { quizzesData } from "../src/data/quizzesData.js";
import { demoQuizzesData } from "../src/data/demoQuizzesData.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");
const authContextPath = path.resolve(frontendRoot, "src/context/AuthContext.jsx");
const firebaseServicePath = path.resolve(frontendRoot, "src/services/firebaseService.js");
const quizDetailPath = path.resolve(frontendRoot, "src/pages/QuizDetail.jsx");
const serverQuizzesPath = path.resolve(frontendRoot, "../functions/src/modules/quizzes/serverQuizzesData.sample.json");

function collectFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  return entries.flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? collectFiles(full) : [full];
  });
}

describe("Stage 5C.1: SEC-01 Quiz Confidentiality & SEC-02 Demo Auth Regression", () => {
  it("excludes correctIndex and explanation from public Frontend quizzesData", () => {
    assert.equal(quizzesData.length, 10);
    for (const quiz of quizzesData) {
      for (const q of quiz.questions) {
        assert.equal("correctIndex" in q, false, `correctIndex leaked in ${quiz.id}/${q.id}`);
        assert.equal("explanation" in q, false, `explanation leaked in ${quiz.id}/${q.id}`);
      }
    }
  });

  it("keeps demoQuizzesData IDs, question IDs, and questions distinct from server quizzes", () => {
    const serverQuizzes = JSON.parse(fs.readFileSync(serverQuizzesPath, "utf8"));
    const serverQuizIds = new Set(serverQuizzes.map((q) => q.id));
    const serverQuestionIds = new Set(serverQuizzes.flatMap((q) => q.questions.map((qq) => qq.id)));
    const serverQuestionTexts = new Set(serverQuizzes.flatMap((q) => q.questions.map((qq) => qq.question)));

    assert.ok(demoQuizzesData.length >= 3);
    for (const dq of demoQuizzesData) {
      assert.equal(serverQuizIds.has(dq.id), false, `Demo quiz ID overlaps server ID: ${dq.id}`);
      assert.equal(dq.isDemoOnly, true);
      for (const q of dq.questions) {
        assert.equal(serverQuestionIds.has(q.id), false, `Demo question ID overlaps server ID: ${q.id}`);
        assert.equal(serverQuestionTexts.has(q.question), false, `Demo question text overlaps server question`);
      }
    }
  });

  it("ensures no frontend source file imports backend serverQuizzesData", () => {
    const srcFiles = collectFiles(path.resolve(frontendRoot, "src"));
    for (const file of srcFiles) {
      const content = fs.readFileSync(file, "utf8");
      assert.equal(content.includes("serverQuizzesData"), false, `Frontend file references serverQuizzesData: ${file}`);
    }
  });

  it("ensures production dist/ and public/ do not contain server quiz explanations or hardcoded demo credentials", () => {
    const serverQuizzes = JSON.parse(fs.readFileSync(serverQuizzesPath, "utf8"));
    const sampleExplanations = serverQuizzes.flatMap((q) => q.questions.map((qq) => qq.explanation));
    const distFiles = collectFiles(path.resolve(frontendRoot, "dist"));
    const publicFiles = collectFiles(path.resolve(frontendRoot, "public"));
    const assetsToCheck = [...distFiles, ...publicFiles].filter((f) => /\.(js|html|json|css)$/i.test(f));

    assert.ok(distFiles.length > 0, "Frontend/dist must exist before bundle confidentiality verification");
    for (const file of assetsToCheck) {
      const content = fs.readFileSync(file, "utf8");
      assert.equal(content.includes("Student@NextGen2026!"), false, `Hardcoded demo password found in ${file}`);
      assert.equal(content.includes("student.alex@nextgen.edu"), false, `Hardcoded demo email found in ${file}`);
      for (const expl of sampleExplanations) {
        assert.equal(content.includes(expl), false, `Server quiz explanation leaked in ${file}`);
      }
    }
  });

  it("ensures AuthContext loginAsDemo uses pure Offline Demo Mode without Firebase sign-in and clears active Firebase sessions", () => {
    const authSrc = fs.readFileSync(authContextPath, "utf8");
    const demoFnStart = authSrc.indexOf("async function loginAsDemo");
    const logoutFnStart = authSrc.indexOf("async function logout");
    const demoFnBody = authSrc.slice(demoFnStart, logoutFnStart);

    assert.equal(demoFnBody.includes("signInWithEmailAndPassword"), false);
    assert.equal(demoFnBody.includes("Student@NextGen2026!"), false);
    assert.equal(demoFnBody.includes("student.alex@nextgen.edu"), false);
    assert.ok(demoFnBody.includes("await signOut(auth)"));
    assert.ok(demoFnBody.includes("isOfflineDemo: true"));
  });

  it("preserves server-side grading exclusivity for authenticated users in QuizDetail and firebaseService", () => {
    const serviceSrc = fs.readFileSync(firebaseServicePath, "utf8");
    const detailSrc = fs.readFileSync(quizDetailPath, "utf8");
    assert.ok(serviceSrc.includes("isOfflineDemo = false"));
    assert.ok(detailSrc.includes("allowLocalFallback: !isFirebaseUser"));
    assert.ok(detailSrc.includes("await submitQuizAnswersToServer("));
  });

  it("uses placeholder API keys and database URLs in educational snippets (SEC-03)", () => {
    const expSrc = fs.readFileSync(path.resolve(frontendRoot, "src/data/experimentsData.js"), "utf8");
    const projSrc = fs.readFileSync(path.resolve(frontendRoot, "src/data/projectsData.js"), "utf8");
    for (const src of [expSrc, projSrc]) {
      assert.ok(src.includes('API_KEY "YOUR_FIREBASE_API_KEY"'));
      assert.ok(src.includes('DATABASE_URL "YOUR_PROJECT_ID.firebaseio.com"'));
      assert.equal(src.includes("nextgen-education-68702.firebaseio.com"), false);
    }
  });

  it("configures restrictive CSP-Report-Only and security headers in nginx.conf (SEC-05)", () => {
    const nginxSrc = fs.readFileSync(path.resolve(frontendRoot, "nginx.conf"), "utf8");
    assert.ok(nginxSrc.includes("Content-Security-Policy-Report-Only"));
    assert.ok(nginxSrc.includes("object-src 'none'"));
    assert.ok(nginxSrc.includes("base-uri 'self'"));
    assert.ok(nginxSrc.includes("frame-ancestors 'self'"));
    assert.ok(nginxSrc.includes("Permissions-Policy"));
    assert.equal(nginxSrc.includes("unsafe-eval"), false);
    assert.match(nginxSrc, /script-src 'self';/);
  });

  it("keeps optional Gemini API key in ephemeral memory with Clear Key support (SEC-06)", () => {
    const aiSrc = fs.readFileSync(path.resolve(frontendRoot, "src/pages/AIAssistant.jsx"), "utf8");
    assert.equal(aiSrc.includes("sessionStorage"), false);
    assert.equal(aiSrc.includes("localStorage"), false);
    assert.ok(aiSrc.includes("handleClearApiKey"));
    assert.ok(aiSrc.includes("Clear Key"));
  });

  it("uses demoQuizzesData in SearchModal and RelatedResources when in Offline Demo Mode (FUNC-01)", () => {
    const searchSrc = fs.readFileSync(path.resolve(frontendRoot, "src/components/common/SearchModal.jsx"), "utf8");
    const relatedSrc = fs.readFileSync(path.resolve(frontendRoot, "src/components/common/RelatedResources.jsx"), "utf8");
    for (const src of [searchSrc, relatedSrc]) {
      assert.ok(src.includes("demoQuizzesData"));
      assert.ok(src.includes("currentUser?.isOfflineDemo"));
    }
  });
});
