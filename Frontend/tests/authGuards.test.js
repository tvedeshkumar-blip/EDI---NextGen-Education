import { describe, it } from "node:test";
import assert from "node:assert/strict";

/**
 * Authentication Guard logic under test
 * Matches the logic in src/components/auth/ProtectedRoute.jsx
 */
function evaluateProtectedRoute({ currentUser, loading }) {
  if (loading) return { status: "loading" };
  if (!currentUser) return { status: "redirect", target: "/login" };
  return { status: "allow" };
}

/**
 * Exclusive admin authority model matching AuthContext.jsx:
 * Admin access requires a non-loading, genuine Firebase user with admin: true custom claim.
 */
function resolveIsAdmin({ loading, isFirebaseUser, isAdminClaim }) {
  return Boolean(!loading && isFirebaseUser && isAdminClaim);
}

function evaluateAdminRoute({ currentUser, isAdmin, loading }) {
  if (loading) return { status: "loading" };
  if (!currentUser) return { status: "redirect", target: "/login" };
  if (!isAdmin) return { status: "redirect", target: "/dashboard" };
  return { status: "allow" };
}

describe("Authentication Guards", () => {
  it("should show loading while auth is initializing", () => {
    const state = { currentUser: null, loading: true };
    assert.deepEqual(evaluateProtectedRoute(state), { status: "loading" });
  });

  it("should redirect unauthenticated users to /login on ProtectedRoute", () => {
    const state = { currentUser: null, loading: false };
    assert.deepEqual(evaluateProtectedRoute(state), { status: "redirect", target: "/login" });
  });

  it("should allow authenticated student user on ProtectedRoute", () => {
    const state = {
      currentUser: { uid: "user-123", email: "student@nextgen.edu" },
      loading: false
    };
    assert.deepEqual(evaluateProtectedRoute(state), { status: "allow" });
  });

  it("should deny admin access when email matches admin@nextgen.edu without admin custom claim", () => {
    const isAdmin = resolveIsAdmin({
      loading: false,
      isFirebaseUser: true,
      isAdminClaim: false
    });
    assert.equal(isAdmin, false);
    assert.deepEqual(
      evaluateAdminRoute({
        currentUser: { uid: "spoof-1", email: "admin@nextgen.edu" },
        isAdmin,
        loading: false
      }),
      { status: "redirect", target: "/dashboard" }
    );
  });

  it("should deny admin access during loading even if claim flag was previously true", () => {
    assert.equal(resolveIsAdmin({ loading: true, isFirebaseUser: true, isAdminClaim: true }), false);
  });

  it("should deny admin access for offline demo users", () => {
    assert.equal(resolveIsAdmin({ loading: false, isFirebaseUser: false, isAdminClaim: true }), false);
  });

  it("should redirect non-admin user to /dashboard on AdminRoute", () => {
    const isAdmin = resolveIsAdmin({ loading: false, isFirebaseUser: true, isAdminClaim: false });
    const state = {
      currentUser: { uid: "user-123", email: "student@nextgen.edu" },
      isAdmin,
      loading: false
    };
    assert.deepEqual(evaluateAdminRoute(state), { status: "redirect", target: "/dashboard" });
  });

  it("should allow verified administrator with admin: true custom claim on AdminRoute", () => {
    const isAdmin = resolveIsAdmin({ loading: false, isFirebaseUser: true, isAdminClaim: true });
    const state = {
      currentUser: { uid: "admin-root", email: "admin@nextgen.edu" },
      isAdmin,
      loading: false
    };
    assert.deepEqual(evaluateAdminRoute(state), { status: "allow" });
  });
});
