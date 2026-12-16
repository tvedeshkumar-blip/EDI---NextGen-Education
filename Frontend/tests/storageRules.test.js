import { describe, it } from "node:test";
import assert from "node:assert/strict";

const ALLOWED_USER_MIME_REGEX = /^(image\/(jpeg|png|webp|gif)|application\/pdf)$/;
const ALLOWED_ADMIN_MIME_REGEX = /^(image\/(jpeg|png|webp|gif)|application\/pdf|text\/plain|application\/json)$/;
const MAX_USER_BYTES = 5 * 1024 * 1024;
const MAX_ADMIN_BYTES = 20 * 1024 * 1024;

/**
 * Models Frontend/storage.rules evaluation logic for unit verification.
 */
function evaluateStorageRules({ path, operation, auth, resource }) {
  const isAuthenticated = auth !== null && auth?.uid !== undefined;
  const isAdmin = isAuthenticated && auth?.token?.admin === true;

  const userMatch = path.match(/^users\/([^/]+)\/.+$/);
  if (userMatch) {
    const targetUid = userMatch[1];
    const isOwner = isAuthenticated && auth.uid === targetUid;
    if (operation === "read" || operation === "delete") {
      return isOwner;
    }
    if (operation === "create" || operation === "update") {
      return Boolean(
        isOwner &&
        resource &&
        resource.size > 0 &&
        resource.size <= MAX_USER_BYTES &&
        typeof resource.contentType === "string" &&
        ALLOWED_USER_MIME_REGEX.test(resource.contentType)
      );
    }
    return false;
  }

  const adminMatch = path.match(/^admin\/.+$/);
  if (adminMatch) {
    if (operation === "read" || operation === "delete") {
      return isAdmin;
    }
    if (operation === "create" || operation === "update") {
      return Boolean(
        isAdmin &&
        resource &&
        resource.size > 0 &&
        resource.size <= MAX_ADMIN_BYTES &&
        typeof resource.contentType === "string" &&
        ALLOWED_ADMIN_MIME_REGEX.test(resource.contentType)
      );
    }
    return false;
  }

  return false;
}

describe("Firebase Storage Security Rules Verification", () => {
  const studentAuth = { uid: "student-1", token: { email: "student@nextgen.edu" } };
  const emailOnlyAdminAuth = {
    uid: "spoof-admin",
    token: { email: "admin@nextgen.edu", role: "admin" },
  };
  const verifiedAdminAuth = {
    uid: "real-admin",
    token: { email: "admin@nextgen.edu", admin: true },
  };

  describe("Administrator authorization (custom claim exclusive)", () => {
    it("should reject email-based admin@nextgen.edu and role=admin without admin: true claim", () => {
      assert.equal(
        evaluateStorageRules({
          path: "admin/datasheets/esp32.pdf",
          operation: "read",
          auth: emailOnlyAdminAuth,
        }),
        false
      );
      assert.equal(
        evaluateStorageRules({
          path: "admin/datasheets/esp32.pdf",
          operation: "create",
          auth: emailOnlyAdminAuth,
          resource: { size: 1024, contentType: "application/pdf" },
        }),
        false
      );
    });

    it("should allow verified admin with admin: true claim to read, upload, and delete admin assets", () => {
      assert.equal(
        evaluateStorageRules({
          path: "admin/datasheets/esp32.pdf",
          operation: "create",
          auth: verifiedAdminAuth,
          resource: { size: 2048, contentType: "application/pdf" },
        }),
        true
      );
      assert.equal(
        evaluateStorageRules({
          path: "admin/datasheets/esp32.pdf",
          operation: "read",
          auth: verifiedAdminAuth,
        }),
        true
      );
      assert.equal(
        evaluateStorageRules({
          path: "admin/datasheets/esp32.pdf",
          operation: "delete",
          auth: verifiedAdminAuth,
        }),
        true
      );
    });
  });

  describe("Student upload isolation, size, and content-type validation", () => {
    it("should allow student to upload valid PNG/JPEG/PDF under 5 MB to their own folder", () => {
      assert.equal(
        evaluateStorageRules({
          path: "users/student-1/labs/circuit.png",
          operation: "create",
          auth: studentAuth,
          resource: { size: 512 * 1024, contentType: "image/png" },
        }),
        true
      );
      assert.equal(
        evaluateStorageRules({
          path: "users/student-1/reports/lab1.pdf",
          operation: "create",
          auth: studentAuth,
          resource: { size: 2 * 1024 * 1024, contentType: "application/pdf" },
        }),
        true
      );
    });

    it("should reject oversized user uploads (> 5 MB) and disallowed MIME types (HTML, SVG, JS)", () => {
      assert.equal(
        evaluateStorageRules({
          path: "users/student-1/labs/huge.png",
          operation: "create",
          auth: studentAuth,
          resource: { size: 6 * 1024 * 1024, contentType: "image/png" },
        }),
        false
      );
      for (const badType of ["text/html", "image/svg+xml", "application/javascript"]) {
        assert.equal(
          evaluateStorageRules({
            path: "users/student-1/labs/payload",
            operation: "create",
            auth: studentAuth,
            resource: { size: 1024, contentType: badType },
          }),
          false
        );
      }
    });

    it("should isolate student files from other students and unauthenticated callers", () => {
      assert.equal(
        evaluateStorageRules({
          path: "users/other-student/labs/circuit.png",
          operation: "read",
          auth: studentAuth,
        }),
        false
      );
      assert.equal(
        evaluateStorageRules({
          path: "users/student-1/labs/circuit.png",
          operation: "read",
          auth: null,
        }),
        false
      );
    });
  });
});
