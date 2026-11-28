"use strict";

const admin = require("firebase-admin");
const {FieldValue} = require("firebase-admin/firestore");

/**
 * Ensures the Firebase Admin SDK app is initialized once (singleton).
 * @return {object} Firebase Admin app instance.
 */
function ensureInitialized() {
  if (admin.apps.length === 0) {
    admin.initializeApp();
  }
  return admin.app();
}

// Initialize app reference safely without eagerly loading heavy services.
ensureInitialized();

let dbInstance = null;
let authInstance = null;
let storageInstance = null;

/**
 * Lazily returns the singleton Cloud Firestore instance.
 * @return {object} Firestore instance.
 */
function getDb() {
  ensureInitialized();
  if (!dbInstance) {
    dbInstance = admin.firestore();
  }
  return dbInstance;
}

/**
 * Lazily returns the singleton Firebase Auth instance.
 * @return {object} Auth instance.
 */
function getAuth() {
  ensureInitialized();
  if (!authInstance) {
    authInstance = admin.auth();
  }
  return authInstance;
}

/**
 * Lazily returns the singleton Firebase Storage instance.
 * @return {object} Storage instance.
 */
function getStorage() {
  ensureInitialized();
  if (!storageInstance) {
    storageInstance = admin.storage();
  }
  return storageInstance;
}

module.exports = {
  admin,
  FieldValue,
  getDb,
  getAuth,
  getStorage,
};

