"use strict";

const {describe, it, before, after} = require("node:test");
const assert = require("node:assert/strict");
const {initializeApp, getApps} = require("firebase-admin/app");
const {getFirestore} = require("firebase-admin/firestore");
const {getAuth} = require("firebase-admin/auth");
const {setAdminClaim} = require("../../src/modules/admin/claimsManager");

const PROJECT_ID = "nextgen-education-68702";
const AUTH_EMU = "http://127.0.0.1:9099";
const FIRESTORE_BASE =
  `http://127.0.0.1:8080/v1/projects/${PROJECT_ID}/databases/(default)/documents`;
const FUNCTIONS_BASE =
  `http://127.0.0.1:5001/${PROJECT_ID}/us-central1`;

/**
 * Verifies required Emulator environment variables are configured.
 */
function assertEmulatorsConfigured() {
  if (process.env.FIRESTORE_EMULATOR_HOST !== "127.0.0.1:8080" ||
      process.env.FIREBASE_AUTH_EMULATOR_HOST !== "127.0.0.1:9099") {
    throw new Error(
        "FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 and " +
        "FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 are required.",
    );
  }
}

/**
 * Calls an Auth Emulator IdentityToolkit endpoint.
 * @param {string} path - Endpoint path.
 * @param {object} body - JSON request body.
 * @return {Promise<object>} {status, json}.
 */
async function callAuthApi(path, body) {
  const url = `${AUTH_EMU}/identitytoolkit.googleapis.com/v1/` +
    `${path}?key=fake-emulator-key`;
  const res = await fetch(url, {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify(body),
  });
  const json = await res.json();
  return {status: res.status, json};
}

/**
 * Refreshes an ID token via the Auth Emulator securetoken endpoint.
 * @param {string} refreshToken - Firebase refresh token.
 * @return {Promise<object>} {status, json}.
 */
async function refreshIdToken(refreshToken) {
  const url = `${AUTH_EMU}/securetoken.googleapis.com/v1/` +
    "token?key=fake-emulator-key";
  const res = await fetch(url, {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify({
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    }),
  });
  const json = await res.json();
  return {status: res.status, json};
}

/**
 * Performs a Firestore Emulator REST request.
 * @param {string} docPath - Document path relative to /documents/.
 * @param {string} method - HTTP method.
 * @param {string|null} idToken - Optional Bearer ID token.
 * @param {object|null} body - Optional Firestore document payload.
 * @return {Promise<object>} {status, json}.
 */
async function callFirestore(
    docPath,
    method = "GET",
    idToken = null,
    body = null,
) {
  const headers = {"Content-Type": "application/json"};
  if (idToken) {
    headers.Authorization = `Bearer ${idToken}`;
  }
  const init = {method, headers};
  if (body) {
    init.body = JSON.stringify(body);
  }
  const res = await fetch(`${FIRESTORE_BASE}/${docPath}`, init);
  const text = await res.text();
  const json = text ? JSON.parse(text) : {};
  return {status: res.status, json};
}

/**
 * Calls a Cloud Function v2 callable endpoint in the Functions Emulator.
 * @param {string} name - Function name.
 * @param {object} data - Callable payload.
 * @param {string|null} idToken - Optional Bearer ID token.
 * @return {Promise<object>} {status, json}.
 */
async function callFunction(name, data, idToken = null) {
  const headers = {"Content-Type": "application/json"};
  if (idToken) {
    headers.Authorization = `Bearer ${idToken}`;
  }
  const res = await fetch(`${FUNCTIONS_BASE}/${name}`, {
    method: "POST",
    headers,
    body: JSON.stringify({data}),
  });
  const json = await res.json();
  return {status: res.status, json};
}

describe("Phase 6 Stage 5 Task 2: Auth & Firestore Emulator Tests", () => {
  let db;
  let auth;
  let runId;
  let student1Email;
  let student2Email;
  let spoofEmail;
  let student1Uid;
  let student2Uid;
  let spoofUid;
  let student1Token;
  let student1Refresh;
  let student2Token;
  let spoofToken;
  const createdUserUids = [];

  before(async () => {
    assertEmulatorsConfigured();
    if (getApps().length === 0) {
      initializeApp({projectId: PROJECT_ID});
    }
    db = getFirestore();
    auth = getAuth();
    runId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    student1Email = `s5.student1.${runId}@nextgen.edu`;
    student2Email = `s5.student2.${runId}@nextgen.edu`;
    spoofEmail = `admin.spoof.${runId}@nextgen.edu`;
  });

  after(async () => {
    const cleanup = [
      ...createdUserUids.map((uid) =>
        db.collection("users").doc(uid).delete().catch(() => {}),
      ),
      ...createdUserUids.map((uid) =>
        db.collection("progress").doc(uid).delete().catch(() => {}),
      ),
      ...createdUserUids.map((uid) =>
        db.collection("admins").doc(uid).delete().catch(() => {}),
      ),
      ...createdUserUids.map((uid) =>
        auth.deleteUser(uid).catch(() => {}),
      ),
    ];
    await Promise.all(cleanup);
  });

  it("1. Auth: signup, login, invalid credentials, reset, restore, switch",
      async () => {
        // Student signup
        const signupRes = await callAuthApi("accounts:signUp", {
          email: student1Email,
          password: "StudentPass123!",
          returnSecureToken: true,
        });
        assert.equal(signupRes.status, 200);
        assert.ok(signupRes.json.idToken);
        assert.ok(signupRes.json.localId);
        student1Uid = signupRes.json.localId;
        student1Token = signupRes.json.idToken;
        student1Refresh = signupRes.json.refreshToken;
        createdUserUids.push(student1Uid);

        // Invalid credentials rejected
        const badPassRes = await callAuthApi("accounts:signInWithPassword", {
          email: student1Email,
          password: "WrongPassword999!",
          returnSecureToken: true,
        });
        assert.equal(badPassRes.status, 400);

        // Valid login
        const loginRes = await callAuthApi("accounts:signInWithPassword", {
          email: student1Email,
          password: "StudentPass123!",
          returnSecureToken: true,
        });
        assert.equal(loginRes.status, 200);
        assert.equal(loginRes.json.localId, student1Uid);

        // Password reset request
        const resetRes = await callAuthApi("accounts:sendOobCode", {
          requestType: "PASSWORD_RESET",
          email: student1Email,
        });
        assert.equal(resetRes.status, 200);
        assert.equal(resetRes.json.email, student1Email);

        // Session restoration lookup
        const lookupRes = await callAuthApi("accounts:lookup", {
          idToken: student1Token,
        });
        assert.equal(lookupRes.status, 200);
        assert.equal(lookupRes.json.users[0].localId, student1Uid);

        // Second student signup + account switching
        const signup2 = await callAuthApi("accounts:signUp", {
          email: student2Email,
          password: "StudentTwo123!",
          returnSecureToken: true,
        });
        assert.equal(signup2.status, 200);
        student2Uid = signup2.json.localId;
        student2Token = signup2.json.idToken;
        createdUserUids.push(student2Uid);
        assert.notEqual(student2Uid, student1Uid);

        // Logout simulation: unauthenticated call has no token
        const unauthFn = await callFunction("adminSaveContent", {
          collectionName: "components",
          data: {id: "unauth-comp"},
        }, null);
        assert.equal(unauthFn.status, 401);
      });

  it("2. Admin authorization: claims, spoofing, token refresh, unauth",
      async () => {
        // Email spoofing without admin claim cannot grant admin access
        const spoofSignup = await callAuthApi("accounts:signUp", {
          email: spoofEmail,
          password: "SpoofPass123!",
          returnSecureToken: true,
        });
        assert.equal(spoofSignup.status, 200);
        spoofUid = spoofSignup.json.localId;
        spoofToken = spoofSignup.json.idToken;
        createdUserUids.push(spoofUid);

        const spoofAdminCall = await callFunction("adminSaveContent", {
          collectionName: "components",
          data: {id: "spoof-comp"},
        }, spoofToken);
        assert.equal(spoofAdminCall.status, 403);

        // Student cannot access admin-only operations
        const studentAdminCall = await callFunction("adminSaveContent", {
          collectionName: "components",
          data: {id: "student-comp"},
        }, student1Token);
        assert.equal(studentAdminCall.status, 403);

        // Grant admin custom claim via server claimsManager & refresh token
        await setAdminClaim(student1Uid, true);
        const refreshed = await refreshIdToken(student1Refresh);
        assert.equal(refreshed.status, 200);
        const adminIdToken = refreshed.json.id_token;
        assert.ok(adminIdToken);

        // Refreshed token now has admin: true and can read /admins/{uid}
        const adminDocRes = await callFirestore(
            `admins/${student1Uid}`,
            "GET",
            adminIdToken,
        );
        assert.equal(adminDocRes.status, 200);

        // Revoke admin claim & refresh token: admin access denied again
        await setAdminClaim(student1Uid, false);
        const revokedRefresh = await refreshIdToken(student1Refresh);
        assert.equal(revokedRefresh.status, 200);
        student1Token = revokedRefresh.json.id_token;

        const revokedCall = await callFunction("adminSaveContent", {
          collectionName: "components",
          data: {id: "revoked-comp"},
        }, student1Token);
        assert.equal(revokedCall.status, 403);
      });

  it("3. Firestore rules: profiles, isolation, admins, bookmarks, progress",
      async () => {
        // User can create and read their own student profile
        const createProfile = await callFirestore(
            `users/${student1Uid}`,
            "PATCH",
            student1Token,
            {
              fields: {
                uid: {stringValue: student1Uid},
                email: {stringValue: student1Email},
                name: {stringValue: "Student One"},
                role: {stringValue: "student"},
              },
            },
        );
        assert.equal(createProfile.status, 200);

        // User can update allowed profile fields (name)
        const updateProfile = await callFirestore(
            `users/${student1Uid}?updateMask.fieldPaths=name`,
            "PATCH",
            student1Token,
            {
              fields: {
                name: {stringValue: "Student One Updated"},
              },
            },
        );
        assert.equal(updateProfile.status, 200);

        // User cannot escalate role or set admin: true
        const escalateRole = await callFirestore(
            `users/${student1Uid}?updateMask.fieldPaths=role`,
            "PATCH",
            student1Token,
            {
              fields: {
                role: {stringValue: "admin"},
              },
            },
        );
        assert.equal(escalateRole.status, 403);

        // User cannot read another user's private profile
        const crossUserRead = await callFirestore(
            `users/${student1Uid}`,
            "GET",
            student2Token,
        );
        assert.equal(crossUserRead.status, 403);

        // Student cannot read or write /admins/{uid}
        const adminReadByStudent = await callFirestore(
            `admins/${student1Uid}`,
            "GET",
            student2Token,
        );
        assert.equal(adminReadByStudent.status, 403);

        const adminWriteByStudent = await callFirestore(
            `admins/${student2Uid}`,
            "PATCH",
            student2Token,
            {fields: {admin: {booleanValue: true}}},
        );
        assert.equal(adminWriteByStudent.status, 403);

        // Legacy /bookmarks collection remains inaccessible
        const legacyBookmarkWrite = await callFirestore(
            `bookmarks/${student1Uid}_bm1`,
            "PATCH",
            student1Token,
            {fields: {userId: {stringValue: student1Uid}}},
        );
        assert.equal(legacyBookmarkWrite.status, 403);

        const legacyBookmarkRead = await callFirestore(
            `bookmarks/${student1Uid}_bm1`,
            "GET",
            student1Token,
        );
        assert.equal(legacyBookmarkRead.status, 403);

        // Owner can create/update embedded progress bookmarks
        const createProgress = await callFirestore(
            `progress/${student1Uid}`,
            "PATCH",
            student1Token,
            {
              fields: {
                userId: {stringValue: student1Uid},
                bookmarks: {
                  arrayValue: {
                    values: [{
                      mapValue: {
                        fields: {
                          type: {stringValue: "quiz"},
                          id: {stringValue: "quiz-fundamentals"},
                        },
                      },
                    }],
                  },
                },
              },
            },
        );
        assert.equal(createProgress.status, 200);

        // Non-owner cannot read or modify another student's progress
        const otherProgressRead = await callFirestore(
            `progress/${student1Uid}`,
            "GET",
            student2Token,
        );
        assert.equal(otherProgressRead.status, 403);

        // Client cannot write server-managed quizResults or quizActivity
        const tamperQuizResults = await callFirestore(
            `progress/${student1Uid}?updateMask.fieldPaths=quizResults`,
            "PATCH",
            student1Token,
            {fields: {quizResults: {arrayValue: {values: []}}}},
        );
        assert.equal(tamperQuizResults.status, 403);

        const tamperQuizActivity = await callFirestore(
            `progress/${student1Uid}?updateMask.fieldPaths=quizActivity`,
            "PATCH",
            student1Token,
            {fields: {quizActivity: {arrayValue: {values: []}}}},
        );
        assert.equal(tamperQuizActivity.status, 403);
      });
});
