// Firebase Service Integration Layer (firebase-config.js)
// Enables real-time synchronization with Cloud Firestore when configured.
// Automatically falls back to LocalStorage if credentials are not provided.
//
// Schema v6 — Collections & BottleTypes are first-class entities.
// Settings are split into three focused documents (business / catalog / auth).
// All writes use soft-delete (deletedAt) and a UUID id strategy.

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import {
  getFirestore,
  doc,
  setDoc,
  onSnapshot,
  collection,
  writeBatch,
  deleteDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";

// Default fallback configuration for public visitors.
// Replace placeholders with your actual Firebase project credentials.
const DEFAULT_FIREBASE_CONFIG = {
  apiKey: "AIzaSyCH3_YMzzXMJ9QsI7VRezWVPm_jNiygAqc",
  authDomain: "aguru-attar-my.firebaseapp.com",
  projectId: "aguru-attar-my",
  storageBucket: "aguru-attar-my.firebasestorage.app",
  messagingSenderId: "386096878",
  appId: "1:386096878:web:8310599271384965739dff"
};

/**
 * Generate a collision-resistant id.
 * Prefers crypto.randomUUID() when available; falls back to a high-entropy
 * timestamp + random string so the same helper works everywhere (browser,
 * Firestore emulators, older runtimes).
 */
function newId(prefix) {
  let core;
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    core = crypto.randomUUID();
  } else {
    core = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}-${Math.random().toString(36).slice(2, 10)}`;
  }
  return prefix ? `${prefix}_${core}` : core;
}

class FirebaseService {
  constructor() {
    this.app = null;
    this.db = null;
    this.auth = null;
    this.active = false;
    this.config = null;
    this.authListeners = [];

    this.tryAutoLoad();
  }

  // ── Lifecycle helpers ──────────────────────────────────────
  // Return a snapshot of the currently-authenticated user for audit fields.
  // Falls back to a "local" identity for unauthenticated local-only writes.
  currentUserSnapshot() {
    if (this.active && this.auth && this.auth.currentUser) {
      const u = this.auth.currentUser;
      return {
        userId: u.uid,
        userName: u.displayName || (u.email ? u.email.split("@")[0] : "user"),
        userEmail: u.email || null
      };
    }
    return { userId: "local", userName: "Local User", userEmail: null };
  }

  // Stamp an entity with lifecycle + user-audit fields.
  // `isNew` true → also stamps createdAt/createdBy.
  stampForWrite(entity, isNew = true) {
    const now = new Date().toISOString();
    const who = this.currentUserSnapshot();
    const stamped = { ...entity };

    if (isNew) {
      stamped.createdAt  = stamped.createdAt  || now;
      stamped.createdBy  = stamped.createdBy  || who.userId;
      stamped.userId     = stamped.userId     || who.userId;
      stamped.userName   = stamped.userName   || who.userName;
      stamped.userEmail  = stamped.userEmail  !== undefined ? stamped.userEmail : who.userEmail;
    }
    stamped.updatedAt = now;
    stamped.updatedBy = who.userId;
    return stamped;
  }

  // ── Setup / teardown ──────────────────────────────────────
  tryAutoLoad() {
    if (localStorage.getItem("firebase_disabled") === "true") {
      console.log("Firebase is explicitly disabled in settings. Running local.");
      return;
    }
    const savedConfig = localStorage.getItem("firebase_config");
    if (savedConfig) {
      try {
        const parsed = JSON.parse(savedConfig);
        if (parsed && parsed.apiKey && parsed.projectId) {
          this.initialize(parsed);
          return;
        }
      } catch (e) {
        console.error("Failed to parse stored Firebase config:", e);
      }
    }
    if (DEFAULT_FIREBASE_CONFIG && DEFAULT_FIREBASE_CONFIG.apiKey && DEFAULT_FIREBASE_CONFIG.apiKey !== "YOUR_API_KEY") {
      console.log("Loading built-in Firebase configuration...");
      this.initialize(DEFAULT_FIREBASE_CONFIG);
    }
  }

  initialize(config) {
    try {
      this.app = initializeApp(config);
      this.db = getFirestore(this.app);
      this.auth = getAuth(this.app);
      this.config = config;
      this.active = true;
      localStorage.setItem("firebase_config", JSON.stringify(config));
      localStorage.removeItem("firebase_disabled");
      onAuthStateChanged(this.auth, (user) => {
        this.authListeners.forEach(cb => cb(user));
      });
      console.log("Firebase initialized successfully.");
      return true;
    } catch (error) {
      console.error("Firebase initialization failed:", error);
      this.clearConfig();
      return false;
    }
  }

  clearConfig() {
    localStorage.removeItem("firebase_config");
    localStorage.setItem("firebase_disabled", "true");
    this.app = null;
    this.db = null;
    this.auth = null;
    this.active = false;
    this.config = null;
    console.log("Firebase disconnected.");
  }

  // ── Auth ──────────────────────────────────────────────────
  onAuthChange(callback) {
    this.authListeners.push(callback);
    if (this.active && this.auth) {
      callback(this.auth.currentUser);
    } else {
      callback(null);
    }
    return () => {
      this.authListeners = this.authListeners.filter(cb => cb !== callback);
    };
  }

  async signUp(email, password) {
    if (!this.active) throw new Error("Firebase not initialized");
    return createUserWithEmailAndPassword(this.auth, email, password);
  }

  async signIn(email, password) {
    if (!this.active) throw new Error("Firebase not initialized");
    return signInWithEmailAndPassword(this.auth, email, password);
  }

  async signOut() {
    if (!this.active) return;
    return signOut(this.auth);
  }

  // ── Generic helpers ───────────────────────────────────────
  _idFor(entity, fallbackPrefix) {
    return entity.id || newId(fallbackPrefix);
  }

  async _save(colName, docId, payload) {
    if (!this.active || !this.db) return;
    await setDoc(doc(this.db, colName, docId), payload);
  }

  async _delete(colName, docId) {
    if (!this.active || !this.db) return;
    await deleteDoc(doc(this.db, colName, docId));
  }

  _syncCollection(colName, onUpdate, onError) {
    if (!this.active || !this.db) return null;
    const colRef = collection(this.db, colName);
    return onSnapshot(colRef, (snapshot) => {
      const rows = [];
      snapshot.forEach((d) => rows.push({ id: d.id, ...d.data() }));
      onUpdate(rows);
    }, (err) => {
      console.error(`Firestore sync error (${colName}):`, err);
      if (onError) onError(err);
    });
  }

  // ── Collections (new entity, v6) ──────────────────────────
  syncCollections(onUpdate, onError)        { return this._syncCollection("collections", onUpdate, onError); }
  async saveCollection(entity)              { const id = this._idFor(entity, "col"); return this._save("collections", id, this.stampForWrite({ ...entity, id }, !entity.id)); }
  async deleteCollection(id)                { return this._delete("collections", id); }

  // ── Bottle types (new entity, v6) ─────────────────────────
  syncBottleTypes(onUpdate, onError)        { return this._syncCollection("bottleTypes", onUpdate, onError); }
  async saveBottleType(entity)              { const id = this._idFor(entity, "bt");  return this._save("bottleTypes", id, this.stampForWrite({ ...entity, id }, !entity.id)); }
  async deleteBottleType(id)                { return this._delete("bottleTypes", id); }

  // ── Settings — split into 3 docs (v6) ─────────────────────
  // settings/business  (defaultMarkup, defaultCurrency, taxRate)
  // settings/catalog   (defaultBottleTypeId, defaultCollectionId, sizeOptions)
  // settings/auth      (localPasscode, sessionTimeoutMin, requireAuthFor)
  async saveSettingsBusiness(s)              { return this._save("settings", "business", this.stampForWrite({ ...s }, false)); }
  async saveSettingsCatalog(s)               { return this._save("settings", "catalog",  this.stampForWrite({ ...s }, false)); }
  async saveSettingsAuth(s)                  { return this._save("settings", "auth",     this.stampForWrite({ ...s }, false)); }

  // Legacy single-doc settings — kept for backward compatibility, but new
  // code should use the three split docs above.
  async saveSettings(settings) {
    if (!this.active || !this.db) return;
    const settingsRef = doc(this.db, "settings", "general");
    await setDoc(settingsRef, this.stampForWrite({ ...settings }, false));
  }

  syncSettingsBusiness(onUpdate, onError) {
    if (!this.active || !this.db) return null;
    return onSnapshot(doc(this.db, "settings", "business"),
      (snap) => onUpdate(snap.exists() ? snap.data() : {}),
      (err)  => { console.error("Firestore sync error (settings/business):", err); if (onError) onError(err); });
  }
  syncSettingsCatalog(onUpdate, onError) {
    if (!this.active || !this.db) return null;
    return onSnapshot(doc(this.db, "settings", "catalog"),
      (snap) => onUpdate(snap.exists() ? snap.data() : {}),
      (err)  => { console.error("Firestore sync error (settings/catalog):", err); if (onError) onError(err); });
  }
  syncSettingsAuth(onUpdate, onError) {
    if (!this.active || !this.db) return null;
    return onSnapshot(doc(this.db, "settings", "auth"),
      (snap) => onUpdate(snap.exists() ? snap.data() : {}),
      (err)  => { console.error("Firestore sync error (settings/auth):", err); if (onError) onError(err); });
  }

  // Legacy single-doc sync (used during migration only)
  syncSettings(onUpdate, onError) {
    if (!this.active || !this.db) return null;
    const settingsRef = doc(this.db, "settings", "general");
    return onSnapshot(settingsRef, (docSnap) => {
      if (docSnap.exists()) onUpdate(docSnap.data()); else onUpdate({});
    }, (err) => {
      console.error("Firestore sync error (settings):", err);
      if (onError) onError(err);
    });
  }

  // ── Products / Masters / Restocks / Profiles / Logs ──────
  syncProducts(onUpdate, onError)        { return this._syncCollection("products", onUpdate, onError); }
  async saveProduct(product) {
    const id = this._idFor(product, "variant");
    return this._save("products", id, this.stampForWrite({ ...product, id }, !product.id));
  }
  async deleteProduct(product) {
    const id = this._idFor(product, "variant");
    return this._delete("products", id);
  }

  syncMasters(onUpdate, onError)         { return this._syncCollection("masters", onUpdate, onError); }
  async saveMaster(master) {
    const id = this._idFor(master, "master");
    return this._save("masters", id, this.stampForWrite({ ...master, id }, !master.id));
  }
  async deleteMaster(id)                 { return this._delete("masters", id); }

  syncRestocks(onUpdate, onError)        { return this._syncCollection("restocks", onUpdate, onError); }
  async saveRestockLogDirect(log) {
    const id = this._idFor(log, "log");
    return this._save("restocks", id, this.stampForWrite({ ...log, id }, !log.id));
  }
  async deleteRestockLog(id)             { return this._delete("restocks", id); }

  // Profiles are now keyed by masterId.
  syncProfiles(onUpdate, onError) {
    if (!this.active || !this.db) return null;
    const colRef = collection(this.db, "profiles");
    return onSnapshot(colRef, (snapshot) => {
      const profiles = {};
      snapshot.forEach((d) => { profiles[d.id] = d.data(); });
      onUpdate(profiles);
    }, (err) => { console.error("Firestore sync error (profiles):", err); if (onError) onError(err); });
  }
  async saveProfile(masterId, profile)   { return this._save("profiles", masterId, this.stampForWrite({ ...profile }, false)); }
  async deleteProfile(masterId)          { return this._delete("profiles", masterId); }

  syncTransactions(onUpdate, onError)    { return this._syncCollection("transactions", onUpdate, onError); }
  async saveTransaction(logEntry) {
    const id = logEntry.id || newId("tx");
    const stamped = this.stampForWrite({ ...logEntry, id }, !logEntry.id);
    if (!this.active || !this.db) return;
    await setDoc(doc(this.db, "transactions", id), {
      ...stamped,
      timestamp: serverTimestamp()
    });
  }
  async deleteTransaction(id)            { return this._delete("transactions", id); }

  syncWithdrawals(onUpdate, onError)     { return this._syncCollection("withdrawals", onUpdate, onError); }
  async saveWithdrawal(logEntry) {
    const id = logEntry.id || newId("wd");
    const stamped = this.stampForWrite({ ...logEntry, id }, !logEntry.id);
    if (!this.active || !this.db) return;
    await setDoc(doc(this.db, "withdrawals", id), {
      ...stamped,
      timestamp: serverTimestamp()
    });
  }
  async deleteWithdrawal(id)             { return this._delete("withdrawals", id); }

  // ── Atomic restock write (log + variants + new profiles) ──
  async saveRestockSession(logEntry, updatedProducts, newProfiles = {}) {
    if (!this.active || !this.db) throw new Error("Firebase not active");
    const batch = writeBatch(this.db);

    const logId = logEntry.id || newId("log");
    const logRef = doc(this.db, "restocks", logId);
    batch.set(logRef, {
      ...this.stampForWrite({ ...logEntry, id: logId }, !logEntry.id),
      timestamp: serverTimestamp()
    });

    updatedProducts.forEach((product) => {
      const docKey = product.id || newId("variant");
      const prodRef = doc(this.db, "products", docKey);
      batch.set(prodRef, this.stampForWrite({ ...product, id: docKey }, !product.id));
    });

    Object.entries(newProfiles).forEach(([masterId, profile]) => {
      const profRef = doc(this.db, "profiles", masterId);
      batch.set(profRef, this.stampForWrite({ ...profile }, false));
    });

    await batch.commit();
  }
}

export const firebaseService = new FirebaseService();
export default firebaseService;
export { newId };
