// Firebase Service Integration Layer (firebase-config.js)
// Enables real-time synchronization with Cloud Firestore when configured.
// Automatically falls back to LocalStorage if credentials are not provided.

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

  // Attempt to load saved config from LocalStorage or fall back to built-in config
  tryAutoLoad() {
    // If the admin explicitly turned off Firebase cloud sync, don't auto-load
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

    // Fall back to built-in configuration (if configured by owner)
    if (DEFAULT_FIREBASE_CONFIG && DEFAULT_FIREBASE_CONFIG.apiKey && DEFAULT_FIREBASE_CONFIG.apiKey !== "YOUR_API_KEY") {
      console.log("Loading built-in Firebase configuration...");
      this.initialize(DEFAULT_FIREBASE_CONFIG);
    }
  }

  // Initialize Firebase with configuration keys
  initialize(config) {
    try {
      this.app = initializeApp(config);
      this.db = getFirestore(this.app);
      this.auth = getAuth(this.app);
      this.config = config;
      this.active = true;
      localStorage.setItem("firebase_config", JSON.stringify(config));
      localStorage.removeItem("firebase_disabled"); // Reset disabled flag
      
      // Bind auth state change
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

  // Clear Firebase config to disconnect
  clearConfig() {
    localStorage.removeItem("firebase_config");
    localStorage.setItem("firebase_disabled", "true"); // Prevent fallback from loading next time
    this.app = null;
    this.db = null;
    this.auth = null;
    this.active = false;
    this.config = null;
    console.log("Firebase disconnected.");
  }

  // Add Listener for Authentication changes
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

  // Register user
  async signUp(email, password) {
    if (!this.active) throw new Error("Firebase not initialized");
    return createUserWithEmailAndPassword(this.auth, email, password);
  }

  // Log in user
  async signIn(email, password) {
    if (!this.active) throw new Error("Firebase not initialized");
    return signInWithEmailAndPassword(this.auth, email, password);
  }

  // Log out user
  async logOut() {
    if (!this.active) return;
    return signOut(this.auth);
  }

  // Real-time synchronization of products
  syncProducts(onUpdate, onError) {
    if (!this.active || !this.db) return null;
    const colRef = collection(this.db, "products");
    return onSnapshot(colRef, (snapshot) => {
      const products = [];
      snapshot.forEach((doc) => {
        products.push({ id: doc.id, ...doc.data() });
      });
      onUpdate(products);
    }, (error) => {
      console.error("Firestore sync error (products):", error);
      if (onError) onError(error);
    });
  }

  // Real-time synchronization of master attars
  syncMasters(onUpdate, onError) {
    if (!this.active || !this.db) return null;
    const colRef = collection(this.db, "masters");
    return onSnapshot(colRef, (snapshot) => {
      const masters = [];
      snapshot.forEach((doc) => {
        masters.push({ id: doc.id, ...doc.data() });
      });
      masters.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
      onUpdate(masters);
    }, (error) => {
      console.error("Firestore sync error (masters):", error);
      if (onError) onError(error);
    });
  }

  // Real-time synchronization of restock logs
  syncRestocks(onUpdate, onError) {
    if (!this.active || !this.db) return null;
    const colRef = collection(this.db, "restocks");
    return onSnapshot(colRef, (snapshot) => {
      const logs = [];
      snapshot.forEach((doc) => {
        logs.push({ id: doc.id, ...doc.data() });
      });
      // Sort by date descending
      logs.sort((a, b) => new Date(b.date) - new Date(a.date));
      onUpdate(logs);
    }, (error) => {
      console.error("Firestore sync error (restocks):", error);
      if (onError) onError(error);
    });
  }

  // Real-time synchronization of fragrance profiles
  syncProfiles(onUpdate, onError) {
    if (!this.active || !this.db) return null;
    const colRef = collection(this.db, "profiles");
    return onSnapshot(colRef, (snapshot) => {
      const profiles = {};
      snapshot.forEach((doc) => {
        profiles[doc.id] = doc.data();
      });
      onUpdate(profiles);
    }, (error) => {
      console.error("Firestore sync error (profiles):", error);
      if (onError) onError(error);
    });
  }

  // Real-time synchronization of transactions
  syncTransactions(onUpdate, onError) {
    if (!this.active || !this.db) return null;
    const colRef = collection(this.db, "transactions");
    return onSnapshot(colRef, (snapshot) => {
      const logs = [];
      snapshot.forEach((doc) => {
        logs.push({ id: doc.id, ...doc.data() });
      });
      // Sort by date descending
      logs.sort((a, b) => new Date(b.date) - new Date(a.date));
      onUpdate(logs);
    }, (error) => {
      console.error("Firestore sync error (transactions):", error);
      if (onError) onError(error);
    });
  }

  // Real-time synchronization of withdrawals
  syncWithdrawals(onUpdate, onError) {
    if (!this.active || !this.db) return null;
    const colRef = collection(this.db, "withdrawals");
    return onSnapshot(colRef, (snapshot) => {
      const logs = [];
      snapshot.forEach((doc) => {
        logs.push({ id: doc.id, ...doc.data() });
      });
      // Sort by date descending
      logs.sort((a, b) => new Date(b.date) - new Date(a.date));
      onUpdate(logs);
    }, (error) => {
      console.error("Firestore sync error (withdrawals):", error);
      if (onError) onError(error);
    });
  }

  // Save single transaction
  async saveTransaction(logEntry) {
    if (!this.active || !this.db) return;
    const logId = logEntry.id || `tx_${Date.now()}`;
    const logRef = doc(this.db, "transactions", logId);
    await setDoc(logRef, {
      ...logEntry,
      id: logId,
      timestamp: serverTimestamp()
    });
  }

  // Save single withdrawal
  async saveWithdrawal(logEntry) {
    if (!this.active || !this.db) return;
    const logId = logEntry.id || `wd_${Date.now()}`;
    const logRef = doc(this.db, "withdrawals", logId);
    await setDoc(logRef, {
      ...logEntry,
      id: logId,
      timestamp: serverTimestamp()
    });
  }

  // Delete transaction
  async deleteTransaction(id) {
    if (!this.active || !this.db) return;
    const logRef = doc(this.db, "transactions", id);
    await deleteDoc(logRef);
  }

  // Delete withdrawal
  async deleteWithdrawal(id) {
    if (!this.active || !this.db) return;
    const logRef = doc(this.db, "withdrawals", id);
    await deleteDoc(logRef);
  }

  // Delete restock log
  async deleteRestockLog(id) {
    if (!this.active || !this.db) return;
    const logRef = doc(this.db, "restocks", id);
    await deleteDoc(logRef);
  }

  // Save restock log directly
  async saveRestockLogDirect(log) {
    if (!this.active || !this.db) return;
    const logId = log.id || `log_${new Date(log.date).getTime() || Date.now()}`;
    const logRef = doc(this.db, "restocks", logId);
    await setDoc(logRef, log);
  }

  // Save multiple products & log in one transaction (Batch Write)
  async saveRestockSession(logEntry, updatedProducts, newProfiles = {}) {
    if (!this.active || !this.db) {
      throw new Error("Firebase not active");
    }

    const batch = writeBatch(this.db);
    
    // 1. Add restock log
    const logId = `log_${Date.now()}`;
    const logRef = doc(this.db, "restocks", logId);
    batch.set(logRef, {
      ...logEntry,
      timestamp: serverTimestamp()
    });

    // 2. Set or update products
    updatedProducts.forEach(product => {
      const docKey = product.id || `${product.name.replace(/\s+/g, "_")}_${product.size}`;
      const prodRef = doc(this.db, "products", docKey);
      batch.set(prodRef, product);
    });

    // 3. Set new fragrance profiles
    Object.entries(newProfiles).forEach(([name, profile]) => {
      const profRef = doc(this.db, "profiles", name);
      batch.set(profRef, profile);
    });

    await batch.commit();
  }

  // Save single product
  async saveProduct(product) {
    if (!this.active || !this.db) return;
    const docKey = product.id || `${product.name.replace(/\s+/g, "_")}_${product.size}`;
    const prodRef = doc(this.db, "products", docKey);
    await setDoc(prodRef, product);
  }

  // Delete product
  async deleteProduct(product) {
    if (!this.active || !this.db) return;
    const docKey = product.id || `${product.name.replace(/\s+/g, "_")}_${product.size}`;
    const prodRef = doc(this.db, "products", docKey);
    await deleteDoc(prodRef);
  }

  // Save single master attar
  async saveMaster(master) {
    if (!this.active || !this.db) return;
    const docRef = doc(this.db, "masters", master.id);
    await setDoc(docRef, master);
  }

  // Delete master attar
  async deleteMaster(id) {
    if (!this.active || !this.db) return;
    const docRef = doc(this.db, "masters", id);
    await deleteDoc(docRef);
  }

  // Save profile
  async saveProfile(name, profile) {
    if (!this.active || !this.db) return;
    const profRef = doc(this.db, "profiles", name);
    await setDoc(profRef, profile);
  }

  // Save settings
  async saveSettings(settings) {
    if (!this.active || !this.db) return;
    const settingsRef = doc(this.db, "settings", "general");
    await setDoc(settingsRef, settings);
  }

  // Sync settings
  syncSettings(onUpdate, onError) {
    if (!this.active || !this.db) return null;
    const settingsRef = doc(this.db, "settings", "general");
    return onSnapshot(settingsRef, (docSnap) => {
      if (docSnap.exists()) {
        onUpdate(docSnap.data());
      } else {
        onUpdate({});
      }
    }, (error) => {
      console.error("Firestore sync error (settings):", error);
      if (onError) onError(error);
    });
  }
}

export const firebaseService = new FirebaseService();
export default firebaseService;
