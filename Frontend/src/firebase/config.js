import { initializeApp } from "firebase/app";
import { getAuth, connectAuthEmulator } from "firebase/auth";
import { getFirestore, connectFirestoreEmulator } from "firebase/firestore";
import { getStorage, connectStorageEmulator } from "firebase/storage";
import { getFunctions, connectFunctionsEmulator } from "firebase/functions";

const firebaseConfig = {
    apiKey: "AIzaSyBMlP-wDPpuoonmfXhCU70LDWPyn_FJLOU",
    authDomain: "nextgen-education-68702.firebaseapp.com",
    projectId: "nextgen-education-68702",
    storageBucket: "nextgen-education-68702.firebasestorage.app",
    messagingSenderId: "872475914326",
    appId: "1:872475914326:web:e47875370349e73c7bcbf7",
    measurementId: "G-64EXR104JL"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);
export const functions = getFunctions(app, "us-central1");

if (import.meta.env.DEV && !globalThis.__NEXTGEN_EMULATORS_CONNECTED__) {
    connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
    connectFirestoreEmulator(db, "127.0.0.1", 8080);
    connectStorageEmulator(storage, "127.0.0.1", 9199);
    connectFunctionsEmulator(functions, "127.0.0.1", 5001);
    globalThis.__NEXTGEN_EMULATORS_CONNECTED__ = true;
}

export default app;
