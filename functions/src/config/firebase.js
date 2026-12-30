"use strict";

const {initializeApp, getApp, getApps} = require("firebase-admin/app");
const {getFirestore, FieldValue} = require("firebase-admin/firestore");
const {getAuth: getAdminAuth} = require("firebase-admin/auth");
const {getStorage: getAdminStorage} = require("firebase-admin/storage");

/**
 * Ensures the Firebase Admin SDK app is initialized once (singleton).
 * @return {object} Firebase Admin app instance.
 */
function ensureInitialized() {
  if (getApps().length === 0) {
    initializeApp();
  }
  return getApp();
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
    dbInstance = getFirestore();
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
    authInstance = getAdminAuth();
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
    storageInstance = getAdminStorage();
  }
  return storageInstance;
}

module.exports = {
  getApps,
  FieldValue,
  getDb,
  getAuth,
  getStorage,
};
