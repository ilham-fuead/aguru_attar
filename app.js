// Application Core Logic (app.js)
// Handles state management, UI rendering, calculations, events, and Firebase integration.

import "./data.js";
import firebaseService from "./firebase-config.js";

// v6 — schema split: settings/business, settings/catalog, settings/auth; plus
// collections & bottleTypes as first-class entities. profiles keyed by masterId.
let state = {
  // Entity collections
  products: [],
  masters: [],
  restockLogs: [],
  profiles: {},          // keyed by masterId (v6) — was: by name in v5
  transactions: [],
  withdrawals: [],
  collections: [],       // NEW (v6)
  bottleTypes: [],       // NEW (v6)
  // Settings — split into three focused docs
  settingsBusiness: { defaultMarkup: 40, defaultCurrency: "MYR", taxRate: 0 },
  settingsCatalog:  { defaultBottleTypeId: "classic", defaultCollectionId: "elixirs", sizeOptions: ["2ml", "3ml", "6ml", "12ml"] },
  settingsAuth:     { localPasscode: "admin123", sessionTimeoutMin: 60, requireAuthFor: ["settings", "release-management"] },
  // Legacy single-doc bag — kept around for the v5→v6 migration window only.
  settings: { defaultMarkup: 40, bottleTypes: ["Voyage", "Classic", "Luxury"], localPasscode: "admin123" },
  // Local session
  localUnlocked: sessionStorage.getItem("local_unlocked") === "true"
};

let locallyDeletedIds = new Set();

// UI Filters State
let filters = {
  search: "",
  category: "all",
  stockStatus: "all" // "all", "instock", "lowstock", "outofstock"
};

// Currently selected tab
let activeTab = "cloud-sync";

// Active Firebase unsubscribe listeners
let firebaseUnsubscribes = [];

// Image Upload & Carousel State
let currentCarouselImages = [];
let currentCarouselIndex = 0;
let editedImages = [];
let activeDetailLogId = null;

// --- Init Application ---
document.addEventListener("DOMContentLoaded", () => {
  initTabs();
  initFilters();
  initReleaseBuilderPage();
  initRestockForm();
  initReferenceModal();
  initTransactionModal();
  initRestockDetailModal();
  initSettingsPanel();
  
  // Load initial data
  loadData();
});

// --- Tab Navigation ---
function initTabs() {
  const tabs = document.querySelectorAll(".nav-tab");
  tabs.forEach(tab => {
    tab.addEventListener("click", () => {
      const targetTab = tab.dataset.tab;
      switchTab(targetTab);
    });
  });
}

function switchTab(tabId) {
  activeTab = tabId;
  
  // Update nav buttons
  document.querySelectorAll(".nav-tab").forEach(tab => {
    if (tab.dataset.tab === tabId) {
      tab.classList.add("active");
    } else {
      tab.classList.remove("active");
    }
  });

  // Update content sections
  document.querySelectorAll(".tab-content").forEach(content => {
    if (content.id === `${tabId}-tab`) {
      content.classList.add("active");
    } else {
      content.classList.remove("active");
    }
  });

  // Perform context-specific renders
  if (tabId === "dashboard") {
    renderDashboard();
  } else if (tabId === "stock-sheet") {
    renderStockTable();
  } else if (tabId === "release-management") {
    renderReleaseManagement();
  } else if (tabId === "restock-log") {
    renderRestockLogs();
    renderSalesLogs();
    renderWithdrawalLogs();
  } else if (tabId === "reference-guide") {
    renderReferenceCatalog();
  }
}

// --- Data Loading & Syncing ---
// SCHEMA_VERSION comes from data.js (currently "v7").
// Bumping it forces a re-seed of local data; migration logic in migrateV5toV6
// runs once on the transition to upgrade the v5 shape in-place.
const SCHEMA_VERSION = window.SCHEMA_VERSION || "v7";
const LS_VERSION_KEY = "attar_schema_version";

function migrateV5toV6() {
  // Idempotent — safe to call multiple times.
  const stamp = (e, isNew = true) => {
    const now = new Date().toISOString();
    if (!e) return e;
    if (isNew) {
      e.createdAt = e.createdAt || now;
      e.createdBy = e.createdBy || "local";
    }
    e.updatedAt = e.updatedAt || now;
    e.updatedBy = e.updatedBy || "local";
    e.deletedAt = e.deletedAt ?? null;
    return e;
  };

  // 1) Migrate masters: string "collection" → "collectionId"
  const collectionNameToId = {
    "Elixirs":        "elixirs",
    "Heritage Line":  "heritage_line"
  };
  state.masters.forEach(m => {
    if (m.collection && !m.collectionId) {
      m.collectionId = collectionNameToId[m.collection] || slugify(m.collection);
    }
    stamp(m);
  });

  // 2) Migrate products: prevStock→openingStock, collection→collectionId, bottleType→bottleTypeId
  const bottleTypeNameToId = {
    "Voyage":  "voyage",
    "Classic": "classic",
    "Luxury":  "luxury"
  };
  state.products.forEach(p => {
    if (p.prevStock !== undefined && p.openingStock === undefined) {
      p.openingStock = Number(p.prevStock) || 0;
    }
    // Drop the per-variant counters — they are derived from logs.
    delete p.prevStock;
    delete p.buy;
    delete p.sold;
    delete p.personal;

    if (p.collection && !p.collectionId) {
      p.collectionId = collectionNameToId[p.collection] || slugify(p.collection);
    }
    if (p.bottleType && !p.bottleTypeId) {
      p.bottleTypeId = bottleTypeNameToId[p.bottleType] || slugify(p.bottleType);
    }
    stamp(p);
  });

  // 3) Re-key profiles by masterId
  const newProfiles = {};
  state.masters.forEach(m => {
    if (state.profiles[m.name]) {
      newProfiles[m.id] = state.profiles[m.name];
    }
  });
  state.profiles = newProfiles;

  // 4) Migrate restock log items
  state.restockLogs.forEach(log => {
    (log.items || []).forEach(it => {
      if (it.variantId) {
        const p = state.products.find(pp => pp.id === it.variantId);
        if (p) {
          it.masterId = it.masterId || p.masterId;
          it.collectionId = it.collectionId || p.collectionId;
          it.bottleTypeId = it.bottleTypeId || p.bottleTypeId;
        }
      } else {
        const p = state.products.find(pp =>
          pp.name.toLowerCase() === it.name.toLowerCase() && pp.size === it.size
        );
        if (p) {
          it.variantId = it.variantId || p.id;
          it.masterId = it.masterId || p.masterId;
          it.collectionId = it.collectionId || p.collectionId;
          it.bottleTypeId = it.bottleTypeId || p.bottleTypeId;
        }
      }
    });
    stamp(log);
  });

  // 5) Migrate transactions & withdrawals: add variantId, masterId, collectionId
  [...state.transactions, ...state.withdrawals].forEach(entry => {
    if (!entry.variantId) {
      const p = state.products.find(pp =>
        pp.name.toLowerCase() === entry.name.toLowerCase() && pp.size === entry.size
      );
      if (p) {
        entry.variantId = p.id;
        entry.masterId = p.masterId;
        entry.collectionId = p.collectionId;
      }
    }
    stamp(entry);
  });

  // 6) Split the legacy settings bag
  if (state.settings && !state.settingsBusiness.defaultMarkup) {
    state.settingsBusiness = {
      ...state.settingsBusiness,
      defaultMarkup: state.settings.defaultMarkup ?? 40
    };
  }
  if (state.settings && state.settings.bottleTypes) {
    state.settingsCatalog = { ...state.settingsCatalog };
  }
  if (state.settings && state.settings.localPasscode) {
    state.settingsAuth = { ...state.settingsAuth, localPasscode: state.settings.localPasscode };
  }
}

function slugify(s) {
  return String(s || "").toLowerCase().trim().replace(/\s+/g, "_").replace(/[^a-z0-9_]/g, "");
}

function ensureCollectionsAndBottleTypes() {
  // Make sure state.collections and state.bottleTypes are populated.
  if (!state.collections || state.collections.length === 0) {
    state.collections = [...window.DEFAULT_COLLECTIONS];
  }
  if (!state.bottleTypes || state.bottleTypes.length === 0) {
    state.bottleTypes = [...window.DEFAULT_BOTTLE_TYPES];
  }
  // Make sure every product has a known collectionId/bottleTypeId — fall back to defaults.
  const defaultCol = state.collections[0]?.id || "elixirs";
  const defaultBt  = state.bottleTypes[0]?.id || "classic";
  state.products.forEach(p => {
    if (!p.collectionId || !state.collections.find(c => c.id === p.collectionId)) p.collectionId = defaultCol;
    if (!p.bottleTypeId || !state.bottleTypes.find(b => b.id === p.bottleTypeId))  p.bottleTypeId  = defaultBt;
  });
}

function loadData() {
  // Bump the schema version if needed. We DON'T nuke local data — migrateV5toV6
  // upgrades it in place. If a user wants a clean slate, "Reset to demo" in
  // settings still works.
  const currentLocal = localStorage.getItem(LS_VERSION_KEY);
  if (currentLocal !== SCHEMA_VERSION) {
    console.log(`[schema] Local data is at ${currentLocal || "none"}, app expects ${SCHEMA_VERSION}.`);
    // Pre-load legacy v5 data first so migrateV5toV6 can transform it.
    loadLocalDataRaw();
    try {
      migrateV5toV6();
      if (currentLocal === "v6") {
        console.log("[schema] Upgrading v6 to v7: Zeroing out openingStock to establish single source of truth...");
        state.products.forEach(p => {
          p.openingStock = 0;
        });
      }
    } catch (e) {
      console.error("[schema] Migration failed; falling back to fresh seed.", e);
      // Hard reset path — wipe and re-seed
      ["attar_masters","attar_products","attar_profiles","attar_restocks",
       "attar_transactions","attar_withdrawals","attar_settings",
       "attar_collections","attar_bottle_types",
       "attar_settings_business","attar_settings_catalog","attar_settings_auth"
      ].forEach(k => localStorage.removeItem(k));
      loadLocalDataRaw();
    }
    persistAllLocal();
    localStorage.setItem(LS_VERSION_KEY, SCHEMA_VERSION);
  }

  if (!firebaseService.active) {
    loadLocalData();
  }
}

function loadLocalDataRaw() {
  // Low-level loader — bypasses migration. Used by both the normal path and the
  // migration step itself. Reads each LS key into state if present, else leaves
  // whatever was already in state (typically a fresh default seed).
  const get = (key) => {
    try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : null; }
    catch { return null; }
  };
  if (!state.masters || state.masters.length === 0)      state.masters      = get("attar_masters")      || [...window.DEFAULT_ATTAR_MASTERS];
  if (!state.products || state.products.length === 0)    state.products     = get("attar_products")     || [...window.DEFAULT_ATTAR_PRODUCTS];
  if (!state.restockLogs || state.restockLogs.length === 0) state.restockLogs = get("attar_restocks")     || [...window.DEFAULT_RESTOCK_LOGS];
  if (!state.profiles || Object.keys(state.profiles).length === 0) state.profiles = get("attar_profiles") || { ...window.DEFAULT_ATTAR_PROFILES };
  if (!state.transactions)   state.transactions   = get("attar_transactions")   || [];
  if (!state.withdrawals)    state.withdrawals    = get("attar_withdrawals")    || [];
  if (!state.collections || state.collections.length === 0)   state.collections   = get("attar_collections")   || [...window.DEFAULT_COLLECTIONS];
  if (!state.bottleTypes || state.bottleTypes.length === 0)   state.bottleTypes   = get("attar_bottle_types")  || [...window.DEFAULT_BOTTLE_TYPES];
  if (!state.settingsBusiness || Object.keys(state.settingsBusiness).length === 0)
    state.settingsBusiness = get("attar_settings_business") || { ...window.DEFAULT_SETTINGS_BUSINESS };
  if (!state.settingsCatalog  || Object.keys(state.settingsCatalog).length === 0)
    state.settingsCatalog  = get("attar_settings_catalog")  || { ...window.DEFAULT_SETTINGS_CATALOG  };
  if (!state.settingsAuth     || Object.keys(state.settingsAuth).length === 0)
    state.settingsAuth     = get("attar_settings_auth")     || { ...window.DEFAULT_SETTINGS_AUTH     };
  // Legacy single-doc bag — only used as a temporary bridge during the migration.
  if (!state.settings) state.settings = get("attar_settings") || { defaultMarkup: state.settingsBusiness.defaultMarkup, bottleTypes: state.bottleTypes.map(b => b.name), localPasscode: state.settingsAuth.localPasscode };
}

function loadLocalData() {
  console.log("Loading data from local storage...");
  loadLocalDataRaw();
  ensureCollectionsAndBottleTypes();

  // Settings UI hooks
  const markupInput = document.getElementById("settings-default-markup");
  if (markupInput) markupInput.value = state.settingsBusiness.defaultMarkup;
  renderBottleTypesSettings();
  renderCollectionsSettings();

  // Initial UI Render
  recalculateAllProducts();
  updateSyncStatus("offline");
  refreshRestockSelectors();
  switchTab(activeTab);
}

function persistAllLocal() {
  localStorage.setItem("attar_masters",           JSON.stringify(state.masters));
  localStorage.setItem("attar_products",          JSON.stringify(state.products));
  localStorage.setItem("attar_restocks",          JSON.stringify(state.restockLogs));
  localStorage.setItem("attar_profiles",          JSON.stringify(state.profiles));
  localStorage.setItem("attar_transactions",      JSON.stringify(state.transactions));
  localStorage.setItem("attar_withdrawals",       JSON.stringify(state.withdrawals));
  localStorage.setItem("attar_collections",       JSON.stringify(state.collections));
  localStorage.setItem("attar_bottle_types",      JSON.stringify(state.bottleTypes));
  localStorage.setItem("attar_settings_business", JSON.stringify(state.settingsBusiness));
  localStorage.setItem("attar_settings_catalog",  JSON.stringify(state.settingsCatalog));
  localStorage.setItem("attar_settings_auth",     JSON.stringify(state.settingsAuth));
}

function setupFirebaseSync() {
  if (firebaseUnsubscribes.length > 0) return;
  // Clear any existing subscriptions first
  cleanupFirebaseSync();

  console.log("Setting up Firebase Firestore listeners...");
  updateSyncStatus("online", "Connecting...");

  const handleSyncError = (colName, err) => {
    console.error(`Sync error on '${colName}' collection:`, err);
    updateSyncStatus("error", `Sync Error (${colName})`);
    if (err.code === "permission-denied" || err.message.toLowerCase().includes("permission")) {
      alert(`Firestore access denied on '${colName}' collection.\n\nError: ${err.message}\n\nPlease check your Firestore Security Rules to ensure reads/writes are allowed.`);
    } else {
      alert(`Firestore sync error on '${colName}' collection: ${err.message}`);
    }
  };

  let isProductsLoaded = false;
  let isBusinessLoaded = false;
  let hasCheckedMigration = false;

  const checkAndMigrateCloud = async () => {
    if (hasCheckedMigration) return;
    if (isProductsLoaded && isBusinessLoaded) {
      if (state.settingsBusiness.schemaVersion !== "v7") {
        hasCheckedMigration = true;
        console.log("[schema] Cloud database is below v7. Performing Firestore migration...");
        try {
          // Zero out openingStock for all products in state and save to Firestore
          for (const p of state.products) {
            p.openingStock = 0;
            await firebaseService.saveProduct(p);
          }
          // Set business settings schema version to v7 and save to Firestore
          state.settingsBusiness.schemaVersion = "v7";
          await firebaseService.saveSettingsBusiness(state.settingsBusiness);
          console.log("[schema] Firestore migration to v7 completed successfully.");
          alert("Cloud Database successfully migrated to v7 (Single Source of Truth)!");
          
          recalculateAllProducts();
          renderActiveTab();
        } catch (err) {
          console.error("Cloud database migration failed:", err);
          hasCheckedMigration = false;
        }
      }
    }
  };

  // Sync Collections
  const unsubCollections = firebaseService.syncCollections((cloud) => {
    state.collections = cloud.length ? cloud : [...window.DEFAULT_COLLECTIONS];
    renderCollectionsSettings();
    renderActiveTab();
    updateSyncStatus("online");
  }, (err) => handleSyncError("collections", err));
  firebaseUnsubscribes.push(unsubCollections);

  // Sync Bottle Types
  const unsubBottleTypes = firebaseService.syncBottleTypes((cloud) => {
    state.bottleTypes = cloud.length ? cloud : [...window.DEFAULT_BOTTLE_TYPES];
    renderBottleTypesSettings();
    renderActiveTab();
    updateSyncStatus("online");
  }, (err) => handleSyncError("bottleTypes", err));
  firebaseUnsubscribes.push(unsubBottleTypes);

  // Sync Products
  const unsubProducts = firebaseService.syncProducts((cloudProducts) => {
    state.products = cloudProducts;
    isProductsLoaded = true;
    checkAndMigrateCloud();
    recalculateAllProducts();
    refreshRestockSelectors();
    renderActiveTab();
    updateSyncStatus("online");
  }, (err) => handleSyncError("products", err));
  firebaseUnsubscribes.push(unsubProducts);

  // Sync Masters
  let hasCheckedBootstrap = false;
  const unsubMasters = firebaseService.syncMasters((cloudMasters) => {
    state.masters = cloudMasters;
    
    // Check for bootstrap once when we get the first snapshot response from the server
    if (!hasCheckedBootstrap) {
      hasCheckedBootstrap = true;
      if (cloudMasters.length === 0) {
        bootstrapCloudDefaultsOnce();
      }
    }

    if (activeTab === "release-management") renderReleaseManagement();
    refreshRestockSelectors();
    renderActiveTab();
    updateSyncStatus("online");
  }, (err) => handleSyncError("masters", err));
  firebaseUnsubscribes.push(unsubMasters);

  // Sync Restocks
  const unsubRestocks = firebaseService.syncRestocks((cloudLogs) => {
    state.restockLogs = cloudLogs.filter(rl => !rl.deletedAt).filter(rl => !locallyDeletedIds.has(rl.id));
    recalculateAllProducts();
    renderActiveTab();
    updateSyncStatus("online");
  }, (err) => handleSyncError("restocks", err));
  firebaseUnsubscribes.push(unsubRestocks);

  // Sync Profiles
  const unsubProfiles = firebaseService.syncProfiles((cloudProfiles) => {
    state.profiles = cloudProfiles;
    renderActiveTab();
  }, (err) => handleSyncError("profiles", err));
  firebaseUnsubscribes.push(unsubProfiles);

  // Sync Transactions
  const unsubTransactions = firebaseService.syncTransactions((cloudTransactions) => {
    state.transactions = cloudTransactions.filter(t => !t.deletedAt).filter(tx => !locallyDeletedIds.has(tx.id));
    recalculateAllProducts();
    renderActiveTab();
  }, (err) => handleSyncError("transactions", err));
  firebaseUnsubscribes.push(unsubTransactions);

  // Sync Withdrawals
  const unsubWithdrawals = firebaseService.syncWithdrawals((cloudWithdrawals) => {
    state.withdrawals = cloudWithdrawals.filter(w => !w.deletedAt).filter(wd => !locallyDeletedIds.has(wd.id));
    recalculateAllProducts();
    renderActiveTab();
  }, (err) => handleSyncError("withdrawals", err));
  firebaseUnsubscribes.push(unsubWithdrawals);

  // Sync Settings (split into 3 docs)
  const unsubBusiness = firebaseService.syncSettingsBusiness((cloud) => {
    if (cloud && Object.keys(cloud).length) {
      state.settingsBusiness = { ...state.settingsBusiness, ...cloud };
    } else {
      // Seed if empty
      console.log("Firestore settings/business is empty — bootstrapping defaults.");
      firebaseService.saveSettingsBusiness(state.settingsBusiness);
    }
    const m = document.getElementById("settings-default-markup");
    if (m) m.value = state.settingsBusiness.defaultMarkup;

    isBusinessLoaded = true;
    checkAndMigrateCloud();
  }, (err) => handleSyncError("settings/business", err));
  firebaseUnsubscribes.push(unsubBusiness);

  // Sync Settings Catalog
  const unsubCatalog = firebaseService.syncSettingsCatalog((cloud) => {
    if (cloud && Object.keys(cloud).length) state.settingsCatalog = { ...state.settingsCatalog, ...cloud };
    else firebaseService.saveSettingsCatalog(state.settingsCatalog);
  }, (err) => handleSyncError("settings/catalog", err));
  firebaseUnsubscribes.push(unsubCatalog);

  // Sync Settings Auth
  const unsubAuth = firebaseService.syncSettingsAuth((cloud) => {
    if (cloud && Object.keys(cloud).length) state.settingsAuth = { ...state.settingsAuth, ...cloud };
    else firebaseService.saveSettingsAuth(state.settingsAuth);
  }, (err) => handleSyncError("settings/auth", err));
  firebaseUnsubscribes.push(unsubAuth);
}

async function bootstrapCloudDefaultsOnce() {
  // If we have no masters yet in cloud, push the whole seed dataset once.
  // We use a small LS flag to avoid re-seeding on every reload.
  if (localStorage.getItem("attar_bootstrap_v7") === "done") return;
  try {
    console.log("[bootstrap] Firestore is empty. Bootstrapping defaults...");
    window.DEFAULT_ATTAR_MASTERS.forEach(m => firebaseService.saveMaster(m));
    window.DEFAULT_COLLECTIONS.forEach(c => firebaseService.saveCollection(c));
    window.DEFAULT_BOTTLE_TYPES.forEach(b => firebaseService.saveBottleType(b));
    window.DEFAULT_RESTOCK_LOGS.forEach(log => firebaseService.saveRestockLogDirect(log));
    window.DEFAULT_ATTAR_PRODUCTS.forEach(p => firebaseService.saveProduct(p));
    Object.entries(window.DEFAULT_ATTAR_PROFILES).forEach(([masterId, prof]) => {
      firebaseService.saveProfile(masterId, prof);
    });
    localStorage.setItem("attar_bootstrap_v7", "done");
    console.log("[bootstrap] Cloud defaults seeded.");
  } catch (e) {
    console.error("Cloud bootstrap failed:", e);
  }
}

function cleanupFirebaseSync() {
  firebaseUnsubscribes.forEach(unsub => {
    if (unsub) unsub();
  });
  firebaseUnsubscribes = [];
}

function renderActiveTab() {
  if (activeTab === "dashboard") {
    renderDashboard();
  } else if (activeTab === "stock-sheet") {
    renderStockTable();
  } else if (activeTab === "release-management") {
    renderReleaseManagement();
  } else if (activeTab === "restock-log") {
    renderRestockLogs();
    renderSalesLogs();
    renderWithdrawalLogs();
  } else if (activeTab === "reference-guide") {
    renderReferenceCatalog();
  }
}



function updateSyncStatus(status, customMsg = "") {
  const dot = document.getElementById("sync-status-dot");
  const label = document.getElementById("sync-status-text");
  if (!dot || !label) return;

  if (status === "online" || status === true) {
    dot.className = "sync-dot online";
    label.innerText = customMsg || "Cloud Synced";
  } else if (status === "error") {
    dot.className = "sync-dot error";
    label.innerText = customMsg || "Sync Error";
  } else {
    dot.className = "sync-dot offline";
    label.innerText = customMsg || "Local Only";
  }
}

// --- Formulas & Calculations ---
// v6: stock is derived purely from logs + openingStock. The counters on each
// product (buy / sold / personal) are populated by recalculateAllProducts and
// are NOT persisted.
function calculateStockMetrics(product) {
  const opening = Number(product.openingStock) || 0;
  const buy      = Number(product.buy)      || 0;
  const sold     = Number(product.sold)     || 0;
  const personal = Number(product.personal) || 0;

  const balance = opening + buy;
  const inStock = balance - sold - personal;

  return { balance, inStock };
}

function getBatchRemainingStock(attarName, size, restockLogId) {
  const log = (state.restockLogs || []).find(r => r.id === restockLogId);
  if (!log) return 0;
  
  const item = (log.items || []).find(it => it.name.toLowerCase() === attarName.toLowerCase() && it.size === size);
  if (!item) return 0;
  
  const initialQty = Number(item.qty) || 0;
  
  const soldQty = (state.transactions || [])
    .filter(tx => tx.name.toLowerCase() === attarName.toLowerCase() && tx.size === size && tx.restockLogId === restockLogId)
    .reduce((sum, tx) => sum + (Number(tx.qty) || 0), 0);
    
  const personalQty = (state.withdrawals || [])
    .filter(wd => wd.name.toLowerCase() === attarName.toLowerCase() && wd.size === size && wd.restockLogId === restockLogId)
    .reduce((sum, wd) => sum + (Number(wd.qty) || 0), 0);
    
  return Math.max(0, initialQty - soldQty - personalQty);
}

function recalculateAllProducts() {
  // Initialize counts for all variants in the state
  state.products.forEach(p => {
    p.buy = 0;
    p.sold = 0;
    p.personal = 0;
    p.balance = 0;
    p.inStock = 0;
  });

  // Calculate buy (restock quantities) and find latest price details
  (state.restockLogs || []).forEach(log => {
    const exchangeRate = Number(log.exchangeRate) || 0.2042339473;
    const discountPercent = Number(log.discountPercent) || 0;
    
    (log.items || []).forEach(item => {
      // Find variant by variantId or name+size+bottleType
      let p = null;
      if (item.variantId) {
        p = state.products.find(prod => prod.id === item.variantId);
      }
      if (!p) {
        p = state.products.find(prod => 
          prod.name.toLowerCase() === item.name.toLowerCase() &&
          prod.size === item.size
        );
      }

      if (p) {
        p.buy += Number(item.qty) || 0;

        // If this is the latest price info (logs are ordered desc/by date),
        // we can set price details only if it hasn't been set yet.
        if (!p._latestPriceSet) {
          const discountedUSD = Number(item.price) * (1 - discountPercent / 100);
          const costPriceMYR = Math.round((discountedUSD / exchangeRate) * 100) / 100;
          p.costPriceMYR = costPriceMYR;
          p.unitPriceUSD = Number(item.price) || 0;
          
          const markup = Number(state.settingsBusiness?.defaultMarkup) || 40;
          const nonDiscountedMYR = exchangeRate > 0 ? (Number(item.price) / exchangeRate) : 0;
          p.retailPriceMYR = Math.round((nonDiscountedMYR * (1 + markup / 100)) * 100) / 100;
          
          p._latestPriceSet = true;
        }
      }
    });
  });

  // Clear the temporary flag
  state.products.forEach(p => {
    delete p._latestPriceSet;
  });

  // Calculate sold (transactions)
  (state.transactions || []).forEach(tx => {
    let p = null;
    if (tx.variantId) {
      p = state.products.find(prod => prod.id === tx.variantId);
    }
    if (!p) {
      p = state.products.find(prod => 
        prod.name.toLowerCase() === tx.name.toLowerCase() && 
        prod.size === tx.size
      );
    }
    if (p) {
      p.sold += Number(tx.qty) || 0;
    }
  });

  // Calculate personal (withdrawals)
  (state.withdrawals || []).forEach(wd => {
    let p = null;
    if (wd.variantId) {
      p = state.products.find(prod => prod.id === wd.variantId);
    }
    if (!p) {
      p = state.products.find(prod =>
        prod.name.toLowerCase() === wd.name.toLowerCase() &&
        prod.size === wd.size
      );
    }
    if (p) {
      p.personal += Number(wd.qty) || 0;
    }
  });

  // Re-calculate final balance and in-stock numbers
  state.products.forEach(p => {
    const metrics = calculateStockMetrics(p);
    p.balance = metrics.balance;
    p.inStock = metrics.inStock;
  });
}

// Persist single product change
async function saveProductState(product) {
  recalculateAllProducts();
  if (firebaseService.active) {
    try {
      await firebaseService.saveProduct(product);
    } catch (e) {
      console.error("Failed to sync product updates to cloud:", e);
    }
  } else {
    localStorage.setItem("attar_products", JSON.stringify(state.products));
    renderActiveTab();
  }
}

// --- Dashboard Render ---
function renderDashboard() {
  recalculateAllProducts();
  
  let totalVariants = state.products.length;
  let totalInStock = 0;
  let lowStockAlerts = 0;
  let totalSold = 0;
  let totalSpent = 0;

  state.products.forEach(p => {
    totalInStock += p.inStock;
    totalSold += (p.sold || 0);
    
    if (p.inStock <= 1) {
      lowStockAlerts++;
    }
  });

  let totalSpentUSD = 0;
  let totalSpentMYR = 0;

  // Calculate total spent from restock logs
  state.restockLogs.forEach(log => {
    const exchangeRate = log.exchangeRate !== undefined ? log.exchangeRate : 0.2042339473;
    const discUSD = log.discountedTotalUSD !== undefined ? log.discountedTotalUSD : (log.totalCost || 0);
    const discMYR = log.discountedTotalMYR !== undefined ? log.discountedTotalMYR : (discUSD / exchangeRate);
    
    totalSpentUSD += discUSD;
    totalSpentMYR += discMYR;
  });
  
  // If no restock logs exist (local mode), estimate spent using current products buy * costPriceMYR
  if (totalSpentUSD === 0 && totalSpentMYR === 0) {
    state.products.forEach(p => {
      const costMYR = p.costPriceMYR || 0;
      totalSpentMYR += (p.buy || 0) * costMYR;
      totalSpentUSD += ((p.buy || 0) * costMYR) * 0.2042339473;
    });
  }

  // Update UI values
  document.getElementById("dashboard-variants").innerText = totalVariants;
  document.getElementById("dashboard-instock").innerText = totalInStock;
  document.getElementById("dashboard-alerts").innerText = lowStockAlerts;
  document.getElementById("dashboard-sold").innerText = totalSold;
  
  const formattedUSD = `$${totalSpentUSD.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
  const formattedMYR = `RM${totalSpentMYR.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
  document.getElementById("dashboard-spent").innerText = `${formattedUSD} / ${formattedMYR}`;

  // Populate category list counts
  renderCategoryBreakdown();
}

function getCollectionName(collectionId) {
  const c = (state.collections || []).find(x => x.id === collectionId);
  return c ? c.name : "Uncategorized";
}
function getBottleTypeName(bottleTypeId) {
  const b = (state.bottleTypes || []).find(x => x.id === bottleTypeId);
  return b ? b.name : "Classic";
}

function renderCategoryBreakdown() {
  const listEl = document.getElementById("dashboard-categories-list");
  listEl.innerHTML = "";

  const breakdown = {};
  state.products.forEach(p => {
    const cat = getCollectionName(p.collectionId);
    if (!breakdown[cat]) breakdown[cat] = { count: 0, stock: 0 };
    breakdown[cat].count++;
    breakdown[cat].stock += p.inStock;
  });

  Object.entries(breakdown).forEach(([cat, data]) => {
    const item = document.createElement("div");
    item.className = "log-item";
    item.style.padding = "12px 16px";
    item.style.display = "flex";
    item.style.justifyContent = "space-between";
    item.style.alignItems = "center";
    
    item.innerHTML = `
      <div>
        <span style="font-weight: 600; color: var(--color-text-bright);">${cat}</span>
        <span style="font-size: 12px; color: var(--color-text-muted); margin-left: 8px;">(${data.count} sizes/SKUs)</span>
      </div>
      <span class="badge ${data.stock > 0 ? 'instock' : 'outofstock'}">${data.stock} In-Stock</span>
    `;
    listEl.appendChild(item);
  });
}

// --- Interactive Stock Sheet (Table) ---
function initFilters() {
  const searchInput = document.getElementById("table-search");
  searchInput.addEventListener("input", (e) => {
    filters.search = e.target.value.toLowerCase();
    renderStockTable();
  });

  const categoryFilter = document.getElementById("table-category-filter");
  categoryFilter.addEventListener("change", (e) => {
    filters.category = e.target.value;
    renderStockTable();
  });

  const statusBtns = document.querySelectorAll(".stock-filter-btn");
  statusBtns.forEach(btn => {
    btn.addEventListener("click", () => {
      statusBtns.forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      filters.stockStatus = btn.dataset.status;
      renderStockTable();
    });
  });
}

function updateCategoryDropdowns() {
  const el = document.getElementById("table-category-filter");
  if (!el) return;
  const currentVal = el.value;
  el.innerHTML = `<option value="all">All Collections</option>`;
  (state.collections || [])
    .slice()
    .sort((a, b) => (a.sortOrder || 99) - (b.sortOrder || 99))
    .forEach(c => {
      const opt = document.createElement("option");
      opt.value = c.name;
      opt.innerText = c.name;
      el.appendChild(opt);
    });
  if (currentVal && el.querySelector(`option[value="${currentVal}"]`)) el.value = currentVal;
}

function renderStockTable() {
  recalculateAllProducts();
  updateCategoryDropdowns();

  const tbody = document.getElementById("stock-table-body");
  tbody.innerHTML = "";

  // Apply filters
  const filtered = state.products.filter(p => {
    // 1. Search text filter
    const matchesSearch = p.name.toLowerCase().includes(filters.search) ||
                          p.size.toLowerCase().includes(filters.search) ||
                          (p.collectionId && getCollectionName(p.collectionId).toLowerCase().includes(filters.search));

    // 2. Category filter (compare by collection name for UI friendliness)
    const colName = p.collectionId ? getCollectionName(p.collectionId) : "";
    const matchesCategory = filters.category === "all" || colName === filters.category;

    // 3. Stock status filter
    let matchesStatus = true;
    if (filters.stockStatus === "instock") matchesStatus = p.inStock > 1;
    else if (filters.stockStatus === "lowstock") matchesStatus = p.inStock === 1;
    else if (filters.stockStatus === "outofstock") matchesStatus = p.inStock === 0;

    return matchesSearch && matchesCategory && matchesStatus;
  });

  // Sort by Name, then by size (numerically descending e.g. 12ml, 6ml, 3ml, 2ml)
  filtered.sort((a, b) => {
    if (a.name.localeCompare(b.name) !== 0) return a.name.localeCompare(b.name);
    const valA = parseInt(a.size) || 0;
    const valB = parseInt(b.size) || 0;
    return valB - valA;
  });

  filtered.forEach(p => {
    const tr = document.createElement("tr");

    if (p.inStock === 0) tr.className = "out-of-stock";
    else if (p.inStock === 1) tr.className = "low-stock";

    let statusBadge = "";
    if (p.inStock === 0) statusBadge = `<span class="badge outofstock">Out of Stock</span>`;
    else if (p.inStock === 1) statusBadge = `<span class="badge lowstock">Low Stock (1)</span>`;
    else statusBadge = `<span class="badge instock">${p.inStock} In-stock</span>`;

    // Bottle type dropdown sourced from the BottleType entity
    const bottleTypeOptions = (state.bottleTypes || [])
      .map(b => `<option value="${b.id}" ${p.bottleTypeId === b.id ? "selected" : ""}>${b.name}</option>`)
      .join("");

    tr.innerHTML = `
      <td class="product-name-cell" data-name="${p.name}">${p.name}</td>
      <td><span class="badge badge-collection">${getCollectionName(p.collectionId)}</span></td>
      <td>
        <select class="grid-input bottle-type-select" data-id="${p.id}" style="background: transparent; border: 1px solid rgba(255,255,255,0.1); border-radius: 4px; color: var(--color-text-bright); padding: 2px 5px; font-family: inherit;">
          ${bottleTypeOptions}
        </select>
      </td>
      <td style="text-align: center; font-weight: 600; color: var(--color-gold);">${p.size}</td>
      <td class="col-num" style="text-align: center; font-weight: 500;">${p.buy || 0}</td>
      <td class="col-num">
        <div class="number-adjuster log-driven">
          <span style="font-weight: 500;">${p.sold || 0}</span>
          <button class="log-add-btn" data-id="${p.id}" data-type="sale" title="Log Sale Transaction">+</button>
        </div>
      </td>
      <td class="col-num">
        <div class="number-adjuster log-driven">
          <span style="font-weight: 500;">${p.personal || 0}</span>
          <button class="log-add-btn" data-id="${p.id}" data-type="personal" title="Log Personal Withdrawal">+</button>
        </div>
      </td>
      <td class="col-in-stock" style="text-align:center;">${statusBadge}</td>
      <td class="col-num" style="color: var(--color-text-normal); font-family: monospace; text-align: right;">
        $${(p.unitPriceUSD !== undefined ? p.unitPriceUSD : Math.round(((p.costPriceMYR || 0) * 0.2042339473) * 100) / 100).toFixed(2)}
      </td>
      <td class="col-num" style="color: var(--color-text-normal); font-family: monospace; text-align: right;">
        RM${(p.costPriceMYR || 0).toFixed(2)}
      </td>
      <td class="col-num" style="text-align: center;">
        <input type="number" class="grid-input retail-price-input" data-id="${p.id}" value="${(p.retailPriceMYR || 0).toFixed(2)}" step="0.01" min="0" style="width: 80px; text-align: right; background: transparent; border: 1px solid rgba(255,255,255,0.1); border-radius: 4px; color: var(--color-text-bright); padding: 2px 5px; font-family: monospace;">
      </td>
      <td class="col-num" style="text-align: center;">
        <input type="number" class="grid-input discount-price-input" data-id="${p.id}" value="${p.discountPriceMYR !== undefined && p.discountPriceMYR !== null ? Number(p.discountPriceMYR).toFixed(2) : ''}" placeholder="None" step="0.01" min="0" style="width: 80px; text-align: right; background: transparent; border: 1px solid rgba(255,255,255,0.1); border-radius: 4px; color: var(--color-text-bright); padding: 2px 5px; font-family: monospace;">
      </td>
    `;

    tr.querySelector(".product-name-cell").addEventListener("click", () => {
      openReferenceModal(p.name);
    });

    tbody.appendChild(tr);
  });

  // Event hooks
  tbody.querySelectorAll(".log-add-btn").forEach(btn => {
    btn.addEventListener("click", (e) => {
      const id = btn.dataset.id;
      const type = btn.dataset.type;
      openTransactionModal(id, type);
    });
  });

  tbody.querySelectorAll(".retail-price-input").forEach(input => {
    input.addEventListener("change", (e) => {
      const id = input.dataset.id;
      const newVal = parseFloat(e.target.value) || 0;
      const prod = state.products.find(item => item.id === id);
      if (prod) {
        prod.retailPriceMYR = newVal;
        saveProductState(prod);
      }
    });
  });

  tbody.querySelectorAll(".discount-price-input").forEach(input => {
    input.addEventListener("change", (e) => {
      const id = input.dataset.id;
      const valStr = input.value.trim();
      const newVal = valStr === "" ? null : parseFloat(valStr);
      const prod = state.products.find(item => item.id === id);
      if (prod) {
        prod.discountPriceMYR = newVal;
        saveProductState(prod);
      }
    });
  });

  tbody.querySelectorAll(".bottle-type-select").forEach(select => {
    select.addEventListener("change", (e) => {
      const id = select.dataset.id;
      const newVal = e.target.value; // bottleTypeId
      const prod = state.products.find(item => item.id === id);
      if (prod) {
        prod.bottleTypeId = newVal;
        saveProductState(prod);
      }
    });
  });
}



// --- Restock Registry Form & Logs ---
let restockItemsCount = 0;

function updateRowMYR(row) {
  const usdInput = row.querySelector(".restock-item-price");
  const myrInput = row.querySelector(".restock-item-price-myr");
  const rate = Number(document.getElementById("restock-exchange-rate").value) || 0.2042339473;
  const usdVal = Number(usdInput.value) || 0;
  if (rate > 0) {
    myrInput.value = (usdVal / rate).toFixed(2);
  } else {
    myrInput.value = "0.00";
  }
}

function updateAllRestockRowsMYR() {
  const rows = document.querySelectorAll("#restock-form-items tr");
  rows.forEach(row => {
    updateRowMYR(row);
  });
  calculateRestockFormTotals();
}

function calculateRestockFormTotals() {
  const rows = document.querySelectorAll("#restock-form-items tr");
  let subtotalUSD = 0;
  
  rows.forEach(row => {
    const priceUSD = Number(row.querySelector(".restock-item-price").value) || 0;
    const qty = Number(row.querySelector(".restock-item-qty").value) || 0;
    subtotalUSD += priceUSD * qty;
  });

  const discountPercent = Number(document.getElementById("restock-discount-percent").value) || 0;
  const exchangeRate = Number(document.getElementById("restock-exchange-rate").value) || 0.2042339473;

  const discountUSD = subtotalUSD * (discountPercent / 100);
  const totalUSD = subtotalUSD - discountUSD;

  let subtotalMYR = 0;
  let discountMYR = 0;
  let totalMYR = 0;

  if (exchangeRate > 0) {
    subtotalMYR = subtotalUSD / exchangeRate;
    discountMYR = discountUSD / exchangeRate;
    totalMYR = totalUSD / exchangeRate;
  }

  document.getElementById("summary-subtotal-usd").innerText = `$${subtotalUSD.toFixed(2)}`;
  document.getElementById("summary-subtotal-myr").innerText = `RM${subtotalMYR.toFixed(2)}`;
  
  document.getElementById("summary-discount-usd").innerText = `$${discountUSD.toFixed(2)}`;
  document.getElementById("summary-discount-myr").innerText = `RM${discountMYR.toFixed(2)}`;

  document.getElementById("summary-total-usd").innerText = `$${totalUSD.toFixed(2)}`;
  document.getElementById("summary-total-myr").innerText = `RM${totalMYR.toFixed(2)}`;
}

function refreshRestockSelectors() {
  const selectors = document.querySelectorAll(".restock-variant-selector");
  const sortedVariants = [...(state.products || [])].sort((a, b) => {
    if (a.name.localeCompare(b.name) !== 0) {
      return a.name.localeCompare(b.name);
    }
    const sizeA = parseInt(a.size) || 0;
    const sizeB = parseInt(b.size) || 0;
    return sizeB - sizeA;
  });

  let selectorOptions = `<option value="">-- Select Variant --</option>`;
  sortedVariants.forEach(v => {
    selectorOptions += `<option value="${v.id}">${v.name} (${v.size} • ${getBottleTypeName(v.bottleTypeId)})</option>`;
  });

  selectors.forEach(sel => {
    const currentVal = sel.value;
    sel.innerHTML = selectorOptions;
    if (currentVal && state.products.some(p => p.id === currentVal)) {
      sel.value = currentVal;
    } else {
      sel.value = "";
    }
  });
}

function initRestockForm() {
  const addLineBtn = document.getElementById("restock-add-item-btn");
  addLineBtn.addEventListener("click", () => {
    addRestockItemRow();
  });

  const form = document.getElementById("restock-form");
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    submitRestockForm();
  });

  // Set today's date in form as default
  document.getElementById("restock-date").value = new Date().toISOString().split("T")[0];

  // Add listeners to exchange rate and discount fields
  document.getElementById("restock-exchange-rate").addEventListener("input", updateAllRestockRowsMYR);
  document.getElementById("restock-discount-percent").addEventListener("input", calculateRestockFormTotals);

  // Load first item line
  addRestockItemRow();
}

function addRestockItemRow() {
  restockItemsCount++;
  const tbody = document.getElementById("restock-form-items");
  const tr = document.createElement("tr");
  tr.id = `restock-row-${restockItemsCount}`;

  const sortedVariants = [...(state.products || [])].sort((a, b) => {
    if (a.name.localeCompare(b.name) !== 0) {
      return a.name.localeCompare(b.name);
    }
    const sizeA = parseInt(a.size) || 0;
    const sizeB = parseInt(b.size) || 0;
    return sizeB - sizeA;
  });

  let selectorOptions = `<option value="">-- Select Variant --</option>`;
  sortedVariants.forEach(v => {
    selectorOptions += `<option value="${v.id}">${v.name} (${v.size} • ${getBottleTypeName(v.bottleTypeId)})</option>`;
  });

  tr.innerHTML = `
    <td>
      <select class="filter-select restock-variant-selector" style="width: 100%; border-radius: 8px;" required>
        ${selectorOptions}
      </select>
    </td>
    <td style="text-align: center; vertical-align: middle;">
      <span class="restock-item-size" style="font-weight: 600; color: var(--color-gold);">N/A</span>
    </td>
    <td style="text-align: center; vertical-align: middle;">
      <span class="badge badge-collection restock-item-collection">N/A</span>
    </td>
    <td style="text-align: center; vertical-align: middle;">
      <span class="restock-item-bottle-type" style="color: var(--color-text-normal);">N/A</span>
    </td>
    <td>
      <input type="number" class="form-input restock-item-price" placeholder="15.00" step="0.01" min="0" required>
    </td>
    <td>
      <input type="number" class="form-input restock-item-price-myr" placeholder="73.45" step="0.01" readonly style="background: rgba(255,255,255,0.05); color: var(--color-text-muted);">
    </td>
    <td>
      <input type="number" class="form-input restock-item-qty" placeholder="1" min="1" required>
    </td>
    <td style="text-align: center;">
      <button type="button" class="remove-item-btn" data-row-id="${restockItemsCount}">×</button>
    </td>
  `;

  const selector = tr.querySelector(".restock-variant-selector");
  const sizeLabel = tr.querySelector(".restock-item-size");
  const colLabel = tr.querySelector(".restock-item-collection");
  const btLabel = tr.querySelector(".restock-item-bottle-type");
  const priceInput = tr.querySelector(".restock-item-price");
  const qtyInput = tr.querySelector(".restock-item-qty");

  selector.addEventListener("change", (e) => {
    const variantId = e.target.value;
    if (variantId) {
      const variant = state.products.find(p => p.id === variantId);
      if (variant) {
        sizeLabel.innerText = variant.size;
        colLabel.innerText = getCollectionName(variant.collectionId);
        btLabel.innerText = getBottleTypeName(variant.bottleTypeId);

        // Reconstruct default USD price from costPriceMYR
        let defaultUSD = 0;
        if (variant.costPriceMYR) {
          const currentRate = Number(document.getElementById("restock-exchange-rate").value) || 0.2042339473;
          const currentDiscount = Number(document.getElementById("restock-discount-percent").value) || 40;
          const discountFactor = (1 - currentDiscount / 100);
          if (discountFactor > 0 && currentRate > 0) {
            defaultUSD = (variant.costPriceMYR * currentRate) / discountFactor;
            defaultUSD = Math.round(defaultUSD * 100) / 100;
          }
        } else if (variant.unitPriceUSD) {
          defaultUSD = variant.unitPriceUSD;
        }
        priceInput.value = defaultUSD || "";
      }
    } else {
      sizeLabel.innerText = "N/A";
      colLabel.innerText = "N/A";
      btLabel.innerText = "N/A";
      priceInput.value = "";
    }
    updateRowMYR(tr);
    calculateRestockFormTotals();
  });

  priceInput.addEventListener("input", () => {
    updateRowMYR(tr);
    calculateRestockFormTotals();
  });
  qtyInput.addEventListener("input", calculateRestockFormTotals);

  // Remove row handler
  tr.querySelector(".remove-item-btn").addEventListener("click", () => {
    tr.remove();
    calculateRestockFormTotals();
  });

  tbody.appendChild(tr);
}

async function submitRestockForm() {
  const dateVal = document.getElementById("restock-date").value;
  const rows = document.querySelectorAll("#restock-form-items tr");

  if (rows.length === 0) {
    alert("Please add at least one acquired Attar to the restock log.");
    return;
  }

  const items = [];
  const updatedProductsToSync = [];

  const discountPercent = Number(document.getElementById("restock-discount-percent").value) || 0;
  const exchangeRate = Number(document.getElementById("restock-exchange-rate").value) || 0.2042339473;
  const markup = Number(state.settingsBusiness?.defaultMarkup) || 40;

  let subtotalUSD = 0;

  for (const row of rows) {
    const selector = row.querySelector(".restock-variant-selector");
    const variantId = selector.value;

    if (!variantId) {
      alert("Please select a valid Variant Attar for each line.");
      return;
    }

    const p = state.products.find(prod => prod.id === variantId);
    if (!p) {
      alert("Error: Selected variant not found in local database.");
      return;
    }

    const price = Number(row.querySelector(".restock-item-price").value) || 0;
    const qty = Number(row.querySelector(".restock-item-qty").value) || 0;

    subtotalUSD += price * qty;

    // Snapshot the variant fields at restock time — survives future renames.
    items.push({
      variantId: p.id,
      masterId: p.masterId,
      name: p.name,
      size: p.size,
      collectionId: p.collectionId,
      collection: getCollectionName(p.collectionId),
      bottleTypeId: p.bottleTypeId,
      bottleType: getBottleTypeName(p.bottleTypeId),
      price: price,
      qty: qty
    });

    // Update product with latest purchase pricing.
    const discountedUSD = price * (1 - discountPercent / 100);
    p.costPriceMYR = Math.round((discountedUSD / exchangeRate) * 100) / 100;
    p.unitPriceUSD = price;
    const nonDiscountedMYR = exchangeRate > 0 ? (price / exchangeRate) : 0;
    p.retailPriceMYR = Math.round((nonDiscountedMYR * (1 + markup / 100)) * 100) / 100;

    // Audit / lifecycle stamp (Firestore-side; harmless on local).
    p.updatedAt = new Date().toISOString();
    p.updatedBy = "local";

    updatedProductsToSync.push(p);
  }

  const discountUSD = subtotalUSD * (discountPercent / 100);
  const totalUSD = subtotalUSD - discountUSD;

  let subtotalMYR = 0;
  let totalMYR = 0;
  if (exchangeRate > 0) {
    subtotalMYR = subtotalUSD / exchangeRate;
    totalMYR = totalUSD / exchangeRate;
  }

  // Create Log Entry — UUID id, lifecycle fields, user attribution
  const nowIso = new Date().toISOString();
  const logEntry = {
    id: (window.crypto && crypto.randomUUID) ? `log_${crypto.randomUUID()}` : `log_${Date.now()}_${Math.random().toString(36).slice(2,8)}`,
    date: dateVal,
    items: items,
    discountPercent: discountPercent,
    exchangeRate: exchangeRate,
    originalTotalUSD: subtotalUSD,
    discountUSD: discountUSD,
    discountedTotalUSD: totalUSD,
    originalTotalMYR: subtotalMYR,
    discountedTotalMYR: totalMYR,
    createdAt: nowIso,
    updatedAt: nowIso,
    createdBy: "local",
    updatedBy: "local",
    deletedAt: null
  };

  // Save locally first (optimistic UI)
  state.restockLogs.unshift(logEntry);
  localStorage.setItem("attar_restocks", JSON.stringify(state.restockLogs));
  localStorage.setItem("attar_products", JSON.stringify(state.products));

  if (firebaseService.active) {
    try {
      await firebaseService.saveRestockSession(logEntry, updatedProductsToSync, {});
      console.log("Restock logged in Firebase Firestore successfully.");
    } catch (e) {
      console.error("Cloud restock logging failed:", e);
      alert("Cloud sync failed. Data was not saved. Check connections.");
      state.restockLogs = state.restockLogs.filter(rl => rl.id !== logEntry.id);
      localStorage.setItem("attar_restocks", JSON.stringify(state.restockLogs));
      recalculateAllProducts();
      switchTab("stock-sheet");
      return;
    }
  }

  // Reset form
  document.getElementById("restock-form-items").innerHTML = "";
  document.getElementById("restock-exchange-rate").value = "0.2042339473";
  document.getElementById("restock-discount-percent").value = "40";
  addRestockItemRow();

  alert("Restock successfully logged!");

  // Refresh and switch tab
  recalculateAllProducts();
  switchTab("stock-sheet");
}

function renderRestockLogs() {
  const container = document.getElementById("logs-container");
  container.innerHTML = "";

  if (state.restockLogs.length === 0) {
    container.innerHTML = `<div style="text-align: center; color: var(--color-text-muted); margin-top: 20px;">No restocking logs recorded yet. Use the form above to record restocks.</div>`;
    return;
  }

  state.restockLogs.forEach(log => {
    const item = document.createElement("div");
    item.className = "log-item";
    item.style.cursor = "pointer";
    item.style.transition = "background 0.2s ease";
    item.style.position = "relative";
    
    item.addEventListener("mouseenter", () => {
      item.style.background = "rgba(255, 255, 255, 0.04)";
    });
    item.addEventListener("mouseleave", () => {
      item.style.background = "transparent";
    });

    const discountPercent = log.discountPercent !== undefined ? log.discountPercent : 0;
    const exchangeRate = log.exchangeRate !== undefined ? log.exchangeRate : 0.2042339473;
    const origUSD = log.originalTotalUSD !== undefined ? log.originalTotalUSD : (log.subtotalUSD !== undefined ? log.subtotalUSD : (log.totalCost || 0));
    const discUSD = log.discountedTotalUSD !== undefined ? log.discountedTotalUSD : (log.totalCostUSD !== undefined ? log.totalCostUSD : (log.totalCost || 0));
    const origMYR = log.originalTotalMYR !== undefined ? log.originalTotalMYR : (log.subtotalMYR !== undefined ? log.subtotalMYR : (origUSD / exchangeRate));
    const discMYR = log.discountedTotalMYR !== undefined ? log.discountedTotalMYR : (log.totalCostMYR !== undefined ? log.totalCostMYR : (discUSD / exchangeRate));

    item.innerHTML = `
      <div class="log-header" style="flex-direction: column; align-items: flex-start; gap: 4px; padding-right: 30px;">
        <button class="delete-log-btn" data-id="${log.id}" style="position: absolute; right: 12px; top: 12px; background: none; border: none; color: var(--color-outofstock-text); cursor: pointer; font-size: 16px; line-height: 1; z-index: 10;">×</button>
        <div style="font-weight: bold; color: var(--color-gold); font-size: 14px;">📅 Date: ${log.date}</div>
        <div style="font-weight: bold; color: var(--color-text-bright); font-size: 13px; margin-top: 2px;">Total Cost: $${discUSD.toFixed(2)} / RM${discMYR.toFixed(2)}</div>
        <div style="font-size: 11px; color: var(--color-text-muted); margin-top: 4px;">Click to view ${log.items.length} item(s) details</div>
      </div>
    `;

    // Click the card to open detail modal, ignore delete click
    item.addEventListener("click", (e) => {
      if (e.target.classList.contains("delete-log-btn")) {
        return;
      }
      openRestockDetailModal(log.id);
    });

    item.querySelector(".delete-log-btn").addEventListener("click", () => {
      deleteLogEntry(log.id, "restock");
    });

    container.appendChild(item);
  });
}

function openRestockDetailModal(logId) {
  const log = (state.restockLogs || []).find(r => r.id === logId);
  if (!log) return;

  activeDetailLogId = logId;

  // Reset to View Mode and default modal width
  document.getElementById("restock-detail-view-mode").style.display = "block";
  document.getElementById("restock-detail-edit-mode").style.display = "none";
  document.querySelector("#restock-detail-modal .modal-content").style.maxWidth = "500px";

  const discountPercent = log.discountPercent !== undefined ? log.discountPercent : 0;
  const exchangeRate = log.exchangeRate !== undefined ? log.exchangeRate : 0.2042339473;
  const origUSD = log.originalTotalUSD !== undefined ? log.originalTotalUSD : (log.subtotalUSD !== undefined ? log.subtotalUSD : (log.totalCost || 0));
  const discUSD = log.discountedTotalUSD !== undefined ? log.discountedTotalUSD : (log.totalCostUSD !== undefined ? log.totalCostUSD : (log.totalCost || 0));
  const origMYR = log.originalTotalMYR !== undefined ? log.originalTotalMYR : (log.subtotalMYR !== undefined ? log.subtotalMYR : (origUSD / exchangeRate));
  const discMYR = log.discountedTotalMYR !== undefined ? log.discountedTotalMYR : (log.totalCostMYR !== undefined ? log.totalCostMYR : (discUSD / exchangeRate));

  document.getElementById("restock-detail-date").innerText = log.date;
  document.getElementById("restock-detail-total").innerText = `$${discUSD.toFixed(2)} / RM${discMYR.toFixed(2)}`;
  document.getElementById("restock-detail-original").innerText = `$${origUSD.toFixed(2)} / RM${origMYR.toFixed(2)}`;
  document.getElementById("restock-detail-discount").innerText = `${discountPercent}%`;
  document.getElementById("restock-detail-rate").innerText = exchangeRate.toFixed(10);

  const itemsList = document.getElementById("restock-detail-items");
  itemsList.innerHTML = log.items.map(it => `
    <li style="display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid rgba(255,255,255,0.05);">
      <div>
        <strong style="color: var(--color-text-bright);">${it.name}</strong> 
        <span style="color: var(--color-gold); font-size:11px; margin-left: 5px;">${it.size}</span>
        <div style="font-size: 11px; color: var(--color-text-muted);">${it.collection || getCollectionName(it.collectionId) || 'Uncategorized'} ${it.bottleType ? `• ${it.bottleType}` : ''}</div>
      </div>
      <span style="font-weight: 500; color: var(--color-text-bright);">${it.qty} pcs @ $${(it.price || 0).toFixed(2)}</span>
    </li>
  `).join("");

  document.getElementById("restock-detail-modal").classList.add("active");
}

function initRestockDetailModal() {
  const modal = document.getElementById("restock-detail-modal");
  const closeBtn = document.getElementById("restock-detail-close");
  const closeBtn2 = document.getElementById("restock-detail-close-btn");

  const editBtn = document.getElementById("restock-detail-edit-btn");
  const cancelEditBtn = document.getElementById("restock-detail-edit-cancel");
  const addRowBtn = document.getElementById("restock-detail-edit-add-row");
  const editForm = document.getElementById("restock-detail-edit-form");
  const editTbody = document.getElementById("restock-detail-edit-items-body");

  const closeModal = () => {
    modal.classList.remove("active");
  };

  if (closeBtn) closeBtn.addEventListener("click", closeModal);
  if (closeBtn2) closeBtn2.addEventListener("click", closeModal);

  modal.addEventListener("click", (e) => {
    if (e.target === modal) {
      closeModal();
    }
  });

  // Switch to Edit Mode
  if (editBtn) {
    editBtn.addEventListener("click", () => {
      const log = (state.restockLogs || []).find(r => r.id === activeDetailLogId);
      if (!log) return;

      document.getElementById("restock-detail-view-mode").style.display = "none";
      document.getElementById("restock-detail-edit-mode").style.display = "block";
      document.querySelector("#restock-detail-modal .modal-content").style.maxWidth = "750px";

      renderRestockDetailEditForm(log);
    });
  }

  // Cancel Editing
  if (cancelEditBtn) {
    cancelEditBtn.addEventListener("click", () => {
      document.getElementById("restock-detail-view-mode").style.display = "block";
      document.getElementById("restock-detail-edit-mode").style.display = "none";
      document.querySelector("#restock-detail-modal .modal-content").style.maxWidth = "500px";
    });
  }

  // Add Item Row in Edit Mode
  if (addRowBtn) {
    addRowBtn.addEventListener("click", () => {
      addRestockDetailEditRow(editTbody);
    });
  }

  // Save Edit Changes
  if (editForm) {
    editForm.addEventListener("submit", saveRestockDetailChanges);
  }
}

function renderRestockDetailEditForm(log) {
  document.getElementById("restock-detail-edit-date").value = log.date;
  document.getElementById("restock-detail-edit-discount").value = log.discountPercent !== undefined ? log.discountPercent : 0;
  document.getElementById("restock-detail-edit-rate").value = log.exchangeRate !== undefined ? log.exchangeRate : 0.2042339473;

  const tbody = document.getElementById("restock-detail-edit-items-body");
  tbody.innerHTML = "";

  (log.items || []).forEach(item => {
    addRestockDetailEditRow(tbody, item);
  });
}

function addRestockDetailEditRow(tbody, itemData = null) {
  const tr = document.createElement("tr");
  tr.className = "restock-edit-row";

  const attarNames = [...new Set(state.products.map(p => p.name))].sort();
  // v6: collection comes from the collections entity
  const collectionOptions = (state.collections || [])
    .slice()
    .sort((a, b) => (a.sortOrder || 99) - (b.sortOrder || 99));

  let selectorOptions = `<option value="">-- Name --</option>`;
  attarNames.forEach(name => {
    selectorOptions += `<option value="${name}">${name}</option>`;
  });
  selectorOptions += `<option value="__NEW__" style="color: var(--color-gold); font-weight: bold;">+ New...</option>`;

  let colSelectorOptions = `<option value="">-- Collection --</option>`;
  collectionOptions.forEach(col => {
    colSelectorOptions += `<option value="${col.id}">${col.name}</option>`;
  });
  colSelectorOptions += `<option value="__NEW_COL__" style="color: var(--color-gold); font-weight: bold;">+ New...</option>`;

  const bottleTypeOptions = state.bottleTypes || [];
  let bottleSelectorOptions = "";
  bottleTypeOptions.forEach(t => {
    bottleSelectorOptions += `<option value="${t.id}">${t.name}</option>`;
  });

  tr.innerHTML = `
    <td>
      <select class="filter-select edit-row-name-select" style="width: 100%; border-radius: 6px; font-size: 11px; padding: 4px 6px;" required>
        ${selectorOptions}
      </select>
      <input type="text" class="form-input edit-row-name-input" placeholder="New Attar Name" style="display: none; margin-top: 4px; font-size: 11px; padding: 4px 6px;">
    </td>
    <td>
      <select class="filter-select edit-row-size-select" style="width: 100%; border-radius: 6px; font-size: 11px; padding: 4px 6px;" required>
        <option value="2ml">2ml</option>
        <option value="3ml">3ml</option>
        <option value="6ml">6ml</option>
        <option value="12ml">12ml</option>
      </select>
    </td>
    <td>
      <select class="filter-select edit-row-collection-select" style="width: 100%; border-radius: 6px; font-size: 11px; padding: 4px 6px;" required>
        ${colSelectorOptions}
      </select>
      <input type="text" class="form-input edit-row-collection-input" placeholder="New Col" style="display: none; margin-top: 4px; font-size: 11px; padding: 4px 6px;">
    </td>
    <td>
      <select class="filter-select edit-row-bottle-select" style="width: 100%; border-radius: 6px; font-size: 11px; padding: 4px 6px;" required>
        ${bottleSelectorOptions}
      </select>
    </td>
    <td>
      <input type="number" class="form-input edit-row-price-input" placeholder="0.00" step="0.01" min="0" style="width: 100%; font-size: 11px; padding: 4px 6px;" required>
    </td>
    <td>
      <input type="number" class="form-input edit-row-qty-input" placeholder="1" min="1" style="width: 100%; font-size: 11px; padding: 4px 6px;" required>
    </td>
    <td style="text-align: center;">
      <button type="button" class="remove-item-btn edit-row-remove-btn" style="font-size: 14px; padding: 0 4px; background: transparent; border: none; color: var(--color-outofstock-text); cursor: pointer;">×</button>
    </td>
  `;

  const nameSelect = tr.querySelector(".edit-row-name-select");
  const nameInput = tr.querySelector(".edit-row-name-input");
  const sizeSelect = tr.querySelector(".edit-row-size-select");
  const colSelect = tr.querySelector(".edit-row-collection-select");
  const colInput = tr.querySelector(".edit-row-collection-input");
  const bottleSelect = tr.querySelector(".edit-row-bottle-select");
  const priceInput = tr.querySelector(".edit-row-price-input");
  const qtyInput = tr.querySelector(".edit-row-qty-input");
  const removeBtn = tr.querySelector(".edit-row-remove-btn");

  nameSelect.addEventListener("change", (e) => {
    if (e.target.value === "__NEW__") {
      nameInput.style.display = "block";
      nameInput.required = true;
    } else {
      nameInput.style.display = "none";
      nameInput.required = false;
    }
  });

  colSelect.addEventListener("change", (e) => {
    if (e.target.value === "__NEW_COL__") {
      colInput.style.display = "block";
      colInput.required = true;
    } else {
      colInput.style.display = "none";
      colInput.required = false;
    }
  });

  removeBtn.addEventListener("click", () => {
    tr.remove();
  });

  if (itemData) {
    if (attarNames.includes(itemData.name)) {
      nameSelect.value = itemData.name;
    } else {
      nameSelect.value = "__NEW__";
      nameInput.value = itemData.name;
      nameInput.style.display = "block";
      nameInput.required = true;
    }

    sizeSelect.value = itemData.size || "3ml";

    // Resolve collectionId for the edit form
    const itemColId = itemData.collectionId ||
                      (itemData.collection ? collectionOptions.find(c => c.name === itemData.collection)?.id : null);
    if (itemColId && collectionOptions.find(c => c.id === itemColId)) {
      colSelect.value = itemColId;
    } else if (itemData.collection) {
      colSelect.value = "__NEW_COL__";
      colInput.value = itemData.collection;
      colInput.style.display = "block";
      colInput.required = true;
    }

    // Resolve bottleTypeId (FK) for the edit form
    const itemBtId = itemData.bottleTypeId ||
                     (itemData.bottleType ? bottleTypeOptions.find(b => b.name === itemData.bottleType)?.id : null);
    if (itemBtId && bottleTypeOptions.find(b => b.id === itemBtId)) {
      bottleSelect.value = itemBtId;
    } else if (itemData.bottleType) {
      bottleSelect.value = "__NEW_COL__";  // not directly supported here; fall back to first type
      bottleSelect.value = bottleTypeOptions[0]?.id || "";
    } else {
      bottleSelect.value = bottleTypeOptions[0]?.id || "";
    }
    priceInput.value = itemData.price || 0;
    qtyInput.value = itemData.qty || 1;
  }

  tbody.appendChild(tr);
}

async function saveRestockDetailChanges(e) {
  e.preventDefault();
  
  const log = (state.restockLogs || []).find(r => r.id === activeDetailLogId);
  if (!log) return;

  const dateVal = document.getElementById("restock-detail-edit-date").value;
  const discountPercent = Number(document.getElementById("restock-detail-edit-discount").value) || 0;
  const exchangeRate = Number(document.getElementById("restock-detail-edit-rate").value) || 0.2042339473;

  if (exchangeRate <= 0) {
    alert("Exchange rate must be greater than zero.");
    return;
  }

  const rows = document.querySelectorAll(".restock-edit-row");
  const items = [];
  let subtotalUSD = 0;

  for (const row of rows) {
    const nameSelect = row.querySelector(".edit-row-name-select");
    const nameInput = row.querySelector(".edit-row-name-input");
    const name = nameSelect.value === "__NEW__" ? nameInput.value.trim() : nameSelect.value;

    const size = row.querySelector(".edit-row-size-select").value;

    const colSelect = row.querySelector(".edit-row-collection-select");
    const colInput = row.querySelector(".edit-row-collection-input");
    // v6: collection is an FK. "__NEW_COL__" → ad-hoc create flow; otherwise it's a collectionId.
    let collectionId, collectionName;
    if (colSelect.value === "__NEW_COL__") {
      collectionName = colInput.value.trim();
      collectionId = slugify(collectionName);
    } else {
      collectionId = colSelect.value;
      collectionName = getCollectionName(collectionId);
    }

    const bottleTypeId = row.querySelector(".edit-row-bottle-select").value;
    const bottleTypeName = getBottleTypeName(bottleTypeId);
    const price = Number(row.querySelector(".edit-row-price-input").value) || 0;
    const qty = Number(row.querySelector(".edit-row-qty-input").value) || 0;

    if (!name) { alert("Please ensure all item names are specified."); return; }
    if (!collectionId) { alert("Please ensure all item collections are specified."); return; }

    // Best-effort variantId lookup by name+size for FK integrity.
    const variant = state.products.find(p => p.name.toLowerCase() === name.toLowerCase() && p.size === size);
    const variantId = variant ? variant.id : null;
    const masterId = variant ? variant.masterId : null;

    subtotalUSD += price * qty;
    items.push({
      variantId, masterId,
      name, size,
      collectionId, collection: collectionName,
      bottleTypeId, bottleType: bottleTypeName,
      price, qty
    });
  }

  if (items.length === 0) {
    alert("Please add at least one attar item to the restock session.");
    return;
  }

  const discountUSD = subtotalUSD * (discountPercent / 100);
  const totalUSD = subtotalUSD - discountUSD;

  const subtotalMYR = subtotalUSD / exchangeRate;
  const totalMYR = totalUSD / exchangeRate;

  // Update log fields in place
  log.date = dateVal;
  log.exchangeRate = exchangeRate;
  log.discountPercent = discountPercent;
  log.originalTotalUSD = subtotalUSD;
  log.discountUSD = discountUSD;
  log.discountedTotalUSD = totalUSD;
  log.originalTotalMYR = subtotalMYR;
  log.discountedTotalMYR = totalMYR;
  log.items = items;

  // Save the updated log
  if (firebaseService.active) {
    try {
      // Recalculate locally first to prepare updated product values (quantities, retail prices)
      recalculateAllProducts();
      
      // Save the updated log doc
      await firebaseService.saveRestockLogDirect(log);
      
      // Sync all updated products to Firestore so the public catalog reflects the edits
      for (const p of state.products) {
        await firebaseService.saveProduct(p);
      }
      
      alert("Restock session updated successfully in Cloud!");
    } catch (err) {
      console.error("Failed to update restock session in Firestore:", err);
      alert(`Failed to save changes: ${err.message}`);
      return;
    }
  } else {
    // Local storage save
    localStorage.setItem("attar_restocks", JSON.stringify(state.restockLogs));
    recalculateAllProducts();
    renderStockTable();
    renderRestockLogs();
    alert("Restock session updated successfully locally!");
  }

  // Switch back to view mode and reload details
  openRestockDetailModal(activeDetailLogId);
}

// --- Olfactory Reference Guide ---
function renderReferenceCatalog() {
  const grid = document.getElementById("reference-cards-grid");
  grid.innerHTML = "";

  // v6: profiles are keyed by masterId. Display by attar name; collect every
  // masterId that has a profile (and any name keys for backward compatibility).
  const rows = [];
  const seen = new Set();
  for (const m of state.masters) {
    if (state.profiles[m.id]) rows.push({ name: m.name, profile: state.profiles[m.id] });
    seen.add(m.name);
  }
  // Backstop: legacy name-keyed profiles whose masterId wasn't migrated.
  for (const k of Object.keys(state.profiles)) {
    const m = state.masters.find(mm => mm.id === k);
    if (m) continue;
    if (seen.has(k)) continue;
    rows.push({ name: k, profile: state.profiles[k] });
    seen.add(k);
  }
  rows.sort((a, b) => a.name.localeCompare(b.name));

  if (rows.length === 0) {
    grid.innerHTML = `<div style="text-align:center; color: var(--color-text-muted); width: 100%;">No fragrance reference profiles configured.</div>`;
    return;
  }

  rows.forEach(({ name, profile }) => {
    const card = document.createElement("div");
    card.className = "fragrance-card";

    const sizesAvailable = state.products
      .filter(p => p.name.toLowerCase() === name.toLowerCase())
      .map(p => `${p.size} (${p.inStock || 0})`);

    const sizesStr = sizesAvailable.length > 0
      ? sizesAvailable.map(s => `<span>${s}</span>`).join("")
      : `<span style="color: var(--color-text-muted);">None in stock</span>`;

    card.innerHTML = `
      <div class="card-body">
        <div class="card-family">${profile.family || "Oriental"}</div>
        <h3 class="card-title">${name}</h3>
        <p class="card-desc">${profile.description || "No description provided yet."}</p>

        <div class="notes-preview">
          <div class="note-row">
            <span class="label">Top:</span>
            <span class="vals">${profile.top ? profile.top.join(", ") : "N/A"}</span>
          </div>
          <div class="note-row">
            <span class="label">Heart:</span>
            <span class="vals">${profile.heart ? profile.heart.join(", ") : "N/A"}</span>
          </div>
          <div class="note-row">
            <span class="label">Base:</span>
            <span class="vals">${profile.base ? profile.base.join(", ") : "N/A"}</span>
          </div>
        </div>
      </div>
      <div class="card-footer">
        <div class="card-sizes">
          ${sizesStr}
        </div>
        <button class="btn btn-secondary view-notes-btn" style="padding: 6px 12px; font-size:12px;" data-name="${name}">View Details</button>
      </div>
    `;

    card.querySelector(".view-notes-btn").addEventListener("click", () => {
      openReferenceModal(name);
    });

    grid.appendChild(card);
  });
}

// --- Olfactory Profile Modals & Customization ---
function initReferenceModal() {
  const modal = document.getElementById("notes-modal");
  const closeBtn = document.getElementById("notes-modal-close");
  closeBtn.addEventListener("click", () => {
    modal.classList.remove("active");
  });

  // Close when clicking outside content box
  modal.addEventListener("click", (e) => {
    if (e.target === modal) {
      modal.classList.remove("active");
    }
  });

  // Edit Profile triggers
  const editBtn = document.getElementById("profile-edit-btn");
  editBtn.addEventListener("click", () => {
    const name = editBtn.dataset.name;
    openProfileEditor(name);
  });

  const saveBtn = document.getElementById("profile-save-btn");
  saveBtn.addEventListener("click", () => {
    saveProfileEdits();
  });

  const cancelBtn = document.getElementById("profile-cancel-btn");
  cancelBtn.addEventListener("click", () => {
    const name = cancelBtn.dataset.name;
    toggleProfileViewEdit(false);
    openReferenceModal(name);
  });

  // Carousel Arrow event listeners
  document.getElementById("modal-carousel-prev").addEventListener("click", () => {
    navigateCarousel(-1);
  });
  document.getElementById("modal-carousel-next").addEventListener("click", () => {
    navigateCarousel(1);
  });

  // File Upload input listener
  const fileInput = document.getElementById("edit-profile-images-input");
  fileInput.addEventListener("change", (e) => {
    const files = e.target.files;
    if (!files) return;

    for (let i = 0; i < files.length; i++) {
      if (editedImages.length >= 6) {
        alert("Maximum 6 images are allowed per Attar.");
        break;
      }
      
      const file = files[i];
      const reader = new FileReader();
      reader.onload = (evt) => {
        if (editedImages.length < 6) {
          editedImages.push(evt.target.result);
          renderUploadPreviews();
        }
      };
      reader.readAsDataURL(file);
    }
    // Reset file input value so same files can be re-uploaded if removed
    fileInput.value = "";
  });
}

function openReferenceModal(nameOrMasterId) {
  // v6: profile can live under masterId, name, or both. Resolve both.
  const master = state.masters.find(m => m.id === nameOrMasterId || m.name === nameOrMasterId);
  const displayName = master ? master.name : nameOrMasterId;
  const key = master ? master.id : nameOrMasterId;
  const profile = state.profiles[key] || state.profiles[nameOrMasterId];
  if (!profile) return;

  const modal = document.getElementById("notes-modal");

  // Set headers and datasets
  document.getElementById("notes-modal-title").innerText = displayName;
  document.getElementById("profile-edit-btn").dataset.name = key;
  document.getElementById("profile-cancel-btn").dataset.name = displayName;
  document.getElementById("profile-save-btn").dataset.name = key;

  // Render viewing details
  document.getElementById("modal-desc-view").innerText = profile.description || "No description provided.";
  document.getElementById("modal-family-view").innerText = profile.family || "N/A";
  
  // Set lists
  document.getElementById("top-notes-list").innerHTML = profile.top && profile.top.length ? profile.top.map(n => `<span>${n}</span>`).join("") : "N/A";
  document.getElementById("heart-notes-list").innerHTML = profile.heart && profile.heart.length ? profile.heart.map(n => `<span>${n}</span>`).join("") : "N/A";
  document.getElementById("base-notes-list").innerHTML = profile.base && profile.base.length ? profile.base.map(n => `<span>${n}</span>`).join("") : "N/A";

  // Attributes
  document.getElementById("modal-longevity-view").innerText = profile.longevity || "Moderate";
  document.getElementById("modal-projection-view").innerText = profile.projection || "Moderate";
  document.getElementById("modal-season-view").innerText = profile.season || "All Seasons";

  // Setup Image Carousel
  currentCarouselImages = profile.images || [];
  currentCarouselIndex = 0;
  
  const container = document.getElementById("modal-carousel-container");
  const track = document.getElementById("modal-carousel-track");
  const dotsContainer = document.getElementById("modal-carousel-dots");
  
  if (currentCarouselImages.length > 0) {
    container.style.display = "block";
    track.innerHTML = "";
    dotsContainer.innerHTML = "";
    
    currentCarouselImages.forEach((src, idx) => {
      const slide = document.createElement("div");
      slide.className = "carousel-slide";
      const img = document.createElement("img");
      img.src = src;
      slide.appendChild(img);
      track.appendChild(slide);
      
      const dot = document.createElement("span");
      dot.className = `carousel-dot ${idx === 0 ? 'active' : ''}`;
      dot.addEventListener("click", () => {
        jumpToCarousel(idx);
      });
      dotsContainer.appendChild(dot);
    });
    
    updateCarouselPosition();
  } else {
    container.style.display = "none";
  }

  // Show Viewing container
  toggleProfileViewEdit(false);
  modal.classList.add("active");
}

function updateCarouselPosition() {
  const track = document.getElementById("modal-carousel-track");
  if (!track) return;
  track.style.transform = `translateX(-${currentCarouselIndex * 100}%)`;
  
  const dots = document.querySelectorAll(".carousel-dot");
  dots.forEach((dot, idx) => {
    if (idx === currentCarouselIndex) {
      dot.classList.add("active");
    } else {
      dot.classList.remove("active");
    }
  });
}

function navigateCarousel(direction) {
  if (currentCarouselImages.length === 0) return;
  currentCarouselIndex = (currentCarouselIndex + direction + currentCarouselImages.length) % currentCarouselImages.length;
  updateCarouselPosition();
}

function jumpToCarousel(idx) {
  currentCarouselIndex = idx;
  updateCarouselPosition();
}

function renderUploadPreviews() {
  const container = document.getElementById("image-upload-preview");
  const warning = document.getElementById("upload-limit-warning");
  if (!container || !warning) return;
  
  container.innerHTML = "";
  warning.innerText = `${editedImages.length} / 6 uploaded`;

  editedImages.forEach((src, idx) => {
    const thumb = document.createElement("div");
    thumb.className = "upload-preview-thumb";
    thumb.style.backgroundImage = `url(${src})`;
    
    const removeBtn = document.createElement("button");
    removeBtn.className = "remove-thumb-btn";
    removeBtn.innerHTML = "×";
    removeBtn.type = "button";
    removeBtn.addEventListener("click", () => {
      editedImages.splice(idx, 1);
      renderUploadPreviews();
    });
    
    thumb.appendChild(removeBtn);
    container.appendChild(thumb);
  });
}

function toggleProfileViewEdit(isEditing) {
  const viewCont = document.getElementById("modal-profile-view");
  const editCont = document.getElementById("modal-profile-edit");
  const editBtn = document.getElementById("profile-edit-btn");
  const saveBtn = document.getElementById("profile-save-btn");
  const cancelBtn = document.getElementById("profile-cancel-btn");

  if (isEditing) {
    viewCont.style.display = "none";
    editCont.style.display = "block";
    editBtn.style.display = "none";
    saveBtn.style.display = "inline-block";
    cancelBtn.style.display = "inline-block";
  } else {
    viewCont.style.display = "block";
    editCont.style.display = "none";
    editBtn.style.display = "inline-block";
    saveBtn.style.display = "none";
    cancelBtn.style.display = "none";
  }
}

function openProfileEditor(nameOrMasterId) {
  const master = state.masters.find(m => m.id === nameOrMasterId || m.name === nameOrMasterId);
  const key = master ? master.id : nameOrMasterId;
  const profile = state.profiles[key] || state.profiles[nameOrMasterId];
  if (!profile) return;

  toggleProfileViewEdit(true);

  // Fill in form inputs
  document.getElementById("edit-profile-family").value = profile.family || "";
  document.getElementById("edit-profile-desc").value = profile.description || "";
  document.getElementById("edit-profile-top").value = profile.top ? profile.top.join(", ") : "";
  document.getElementById("edit-profile-heart").value = profile.heart ? profile.heart.join(", ") : "";
  document.getElementById("edit-profile-base").value = profile.base ? profile.base.join(", ") : "";
  document.getElementById("edit-profile-longevity").value = profile.longevity || "Moderate";
  document.getElementById("edit-profile-projection").value = profile.projection || "Moderate";
  document.getElementById("edit-profile-season").value = profile.season || "All Seasons";

  // Setup upload images state
  editedImages = [...(profile.images || [])];
  renderUploadPreviews();
}

async function saveProfileEdits() {
  // v6: profile save button stores the masterId (not the attar name) on the
  // dataset. Falls back to name-based lookup for legacy markup if needed.
  const key = document.getElementById("profile-save-btn").dataset.name;
  if (!key) return;

  // Resolve masterId — accept either masterId (v6) or attar name (legacy)
  const master = state.masters.find(m => m.id === key) ||
                 state.masters.find(m => m.name === key);
  if (!master) return;
  const masterId = master.id;

  const familyVal = document.getElementById("edit-profile-family").value.trim();
  const descVal = document.getElementById("edit-profile-desc").value.trim();
  const parseNotes = (str) => str.split(",").map(n => n.trim()).filter(n => n !== "");
  const topVal = parseNotes(document.getElementById("edit-profile-top").value);
  const heartVal = parseNotes(document.getElementById("edit-profile-heart").value);
  const baseVal = parseNotes(document.getElementById("edit-profile-base").value);
  const longevityVal = document.getElementById("edit-profile-longevity").value;
  const projectionVal = document.getElementById("edit-profile-projection").value;
  const seasonVal = document.getElementById("edit-profile-season").value.trim();

  const nowIso = new Date().toISOString();
  const updatedProfile = {
    family: familyVal,
    description: descVal,
    top: topVal,
    heart: heartVal,
    base: baseVal,
    longevity: longevityVal,
    projection: projectionVal,
    season: seasonVal,
    images: editedImages,
    updatedAt: nowIso,
    updatedBy: "local"
  };

  state.profiles[masterId] = updatedProfile;
  // Legacy: also mirror to the name key so old openReferenceModal(name) calls still work.
  if (master.name !== masterId) state.profiles[master.name] = updatedProfile;

  if (firebaseService.active) {
    try {
      await firebaseService.saveProfile(masterId, updatedProfile);
    } catch (e) {
      console.error("Failed to sync profile to cloud:", e);
      alert("Could not sync profile to Firebase. Local UI is updated but might revert on load.");
    }
  } else {
    localStorage.setItem("attar_profiles", JSON.stringify(state.profiles));
  }

  toggleProfileViewEdit(false);
  openReferenceModal(master.name);
  renderReferenceCatalog();
}

// --- Settings & Configurations (Firebase & Backup) ---
function initSettingsPanel() {
  const connectBtn = document.getElementById("firebase-connect-btn");
  connectBtn.addEventListener("click", () => {
    connectFirebase();
  });

  const disconnectBtn = document.getElementById("firebase-disconnect-btn");
  disconnectBtn.addEventListener("click", () => {
    disconnectFirebase();
  });

  const loginForm = document.getElementById("settings-auth-form");
  loginForm.addEventListener("submit", (e) => {
    e.preventDefault();
    loginUser();
  });

  const signupBtn = document.getElementById("auth-signup-btn");
  signupBtn.addEventListener("click", () => {
    registerUser();
  });

  const logoutBtn = document.getElementById("auth-logout-btn");
  logoutBtn.addEventListener("click", () => {
    logoutUser();
  });

  // Local backups handlers
  document.getElementById("backup-export-btn").addEventListener("click", () => {
    exportBackup();
  });

  document.getElementById("backup-import-file").addEventListener("change", (e) => {
    importBackup(e);
  });

  // Danger zone reset
  document.getElementById("danger-reset-btn").addEventListener("click", () => {
    resetDemoData();
  });

  // Populate config fields if exists
  const storedConfig = localStorage.getItem("firebase_config");
  if (storedConfig) {
    try {
      const cfg = JSON.parse(storedConfig);
      document.getElementById("fb-apikey").value = cfg.apiKey || "";
      document.getElementById("fb-authdomain").value = cfg.authDomain || "";
      document.getElementById("fb-projectid").value = cfg.projectId || "";
      document.getElementById("fb-storagebucket").value = cfg.storageBucket || "";
      document.getElementById("fb-messagingsenderid").value = cfg.messagingSenderId || "";
      document.getElementById("fb-appid").value = cfg.appId || "";
    } catch(e) {}
  }

  // Firebase Config Export
  const exportFbBtn = document.getElementById("firebase-export-btn");
  if (exportFbBtn) {
    exportFbBtn.addEventListener("click", () => {
      const config = {
        apiKey: document.getElementById("fb-apikey").value.trim(),
        authDomain: document.getElementById("fb-authdomain").value.trim(),
        projectId: document.getElementById("fb-projectid").value.trim(),
        storageBucket: document.getElementById("fb-storagebucket").value.trim(),
        messagingSenderId: document.getElementById("fb-messagingsenderid").value.trim(),
        appId: document.getElementById("fb-appid").value.trim()
      };
      if (!config.apiKey || !config.projectId || !config.appId) {
        alert("Please enter at least API Key, Project ID, and App ID to export.");
        return;
      }
      const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(config, null, 2));
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute("href", dataStr);
      downloadAnchor.setAttribute("download", `firebase-config-${config.projectId}.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
    });
  }

  // Firebase Config Import File
  const importFbFile = document.getElementById("firebase-import-file");
  if (importFbFile) {
    importFbFile.addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = (evt) => {
        try {
          const data = JSON.parse(evt.target.result);
          document.getElementById("fb-apikey").value = data.apiKey || "";
          document.getElementById("fb-authdomain").value = data.authDomain || "";
          document.getElementById("fb-projectid").value = data.projectId || "";
          document.getElementById("fb-storagebucket").value = data.storageBucket || "";
          document.getElementById("fb-messagingsenderid").value = data.messagingSenderId || "";
          document.getElementById("fb-appid").value = data.appId || "";
          alert("Firebase configuration loaded from JSON! Click 'Connect Cloud Sync' to apply.");
        } catch (err) {
          alert("Invalid JSON format in configuration file.");
        }
      };
      reader.readAsText(file);
      importFbFile.value = ""; // Reset file selector
    });
  }

  // Firebase Config Paste Web Snippet
  const pasteFbBtn = document.getElementById("firebase-paste-btn");
  const pasteModal = document.getElementById("firebase-paste-modal");
  const pasteClose = document.getElementById("firebase-paste-close");
  const pasteCancel = document.getElementById("firebase-paste-cancel");
  const pasteApply = document.getElementById("firebase-paste-apply");
  const pasteTextarea = document.getElementById("firebase-paste-textarea");

  if (pasteFbBtn && pasteModal) {
    pasteFbBtn.addEventListener("click", () => {
      pasteTextarea.value = "";
      pasteModal.classList.add("active");
    });
  }

  const closePasteModal = () => {
    if (pasteModal) pasteModal.classList.remove("active");
  };

  if (pasteClose) pasteClose.addEventListener("click", closePasteModal);
  if (pasteCancel) pasteCancel.addEventListener("click", closePasteModal);
  
  if (pasteModal) {
    pasteModal.addEventListener("click", (e) => {
      if (e.target === pasteModal) {
        closePasteModal();
      }
    });
  }

  if (pasteApply) {
    pasteApply.addEventListener("click", () => {
      const text = pasteTextarea.value;
      const extractKey = (key) => {
        const regex = new RegExp(`['"]?${key}['"]?\\s*:\\s*['"]([^'"]+)['"]`);
        const match = text.match(regex);
        return match ? match[1] : "";
      };
      
      const config = {
        apiKey: extractKey("apiKey"),
        authDomain: extractKey("authDomain"),
        projectId: extractKey("projectId"),
        storageBucket: extractKey("storageBucket"),
        messagingSenderId: extractKey("messagingSenderId"),
        appId: extractKey("appId")
      };

      if (config.apiKey && config.projectId) {
        document.getElementById("fb-apikey").value = config.apiKey;
        document.getElementById("fb-authdomain").value = config.authDomain;
        document.getElementById("fb-projectid").value = config.projectId;
        document.getElementById("fb-storagebucket").value = config.storageBucket;
        document.getElementById("fb-messagingsenderid").value = config.messagingSenderId;
        document.getElementById("fb-appid").value = config.appId;
        
        alert("Firebase config successfully parsed and populated! Click 'Connect Cloud Sync' to apply.");
        closePasteModal();
      } else {
        alert("Could not parse a valid Firebase configuration. Make sure you paste the complete SDK configuration object containing at least apiKey and projectId.");
      }
    });
  }

  // Default retail markup change handler
  const markupInput = document.getElementById("settings-default-markup");
  if (markupInput) {
    markupInput.addEventListener("change", async (e) => {
      const markupVal = Number(e.target.value) || 0;
      state.settingsBusiness.defaultMarkup = markupVal;

      // Update all product retail prices to match the new markup
      state.products.forEach(p => {
        p.retailPriceMYR = Math.round((p.costPriceMYR * (1 + markupVal / 100)) * 100) / 100;
        p.updatedAt = new Date().toISOString();
        p.updatedBy = "local";
      });

      if (firebaseService.active) {
        try {
          await firebaseService.saveSettingsBusiness(state.settingsBusiness);
          for (const p of state.products) {
            await firebaseService.saveProduct(p);
          }
        } catch (err) {
          console.error("Failed to save default markup to Firestore:", err);
        }
      } else {
        localStorage.setItem("attar_settings_business", JSON.stringify(state.settingsBusiness));
        localStorage.setItem("attar_products", JSON.stringify(state.products));
      }
      renderStockTable();
    });
  }

  // Bottle types add button and input handlers
  const addBtBtn = document.getElementById("settings-add-bottle-type-btn");
  if (addBtBtn) {
    addBtBtn.addEventListener("click", () => {
      addBottleType();
    });
  }

  const newBtInput = document.getElementById("settings-new-bottle-type");
  if (newBtInput) {
    newBtInput.addEventListener("keypress", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        addBottleType();
      }
    });
  }
  
  // Local passcode submission handler
  const localAuthForm = document.getElementById("settings-local-auth-form");
  if (localAuthForm) {
    localAuthForm.addEventListener("submit", (e) => {
      e.preventDefault();
      unlockLocal();
    });
  }

  // Local lock button handler
  const localLogoutBtn = document.getElementById("auth-local-logout-btn");
  if (localLogoutBtn) {
    localLogoutBtn.addEventListener("click", () => {
      lockLocal();
    });
  }

  // Local passcode change handler
  const savePasscodeBtn = document.getElementById("settings-save-save-passcode-btn") || document.getElementById("settings-save-passcode-btn");
  if (savePasscodeBtn) {
    savePasscodeBtn.addEventListener("click", () => {
      saveLocalPasscode();
    });
  }

  // Database Reconciliation button handler
  const reconcileBtn = document.getElementById("settings-reconcile-btn");
  if (reconcileBtn) {
    reconcileBtn.addEventListener("click", () => {
      settingsReconcileDatabase();
    });
  }

  // Subscribe to Authentication changes in firebase
  firebaseService.onAuthChange((user) => {
    renderAuthUI(user);
  });
}

function connectFirebase() {
  const apiKey = document.getElementById("fb-apikey").value.trim();
  const authDomain = document.getElementById("fb-authdomain").value.trim();
  const projectId = document.getElementById("fb-projectid").value.trim();
  const storageBucket = document.getElementById("fb-storagebucket").value.trim();
  const messagingSenderId = document.getElementById("fb-messagingsenderid").value.trim();
  const appId = document.getElementById("fb-appid").value.trim();

  if (!apiKey || !projectId || !appId) {
    alert("Please fill in at least API Key, Project ID, and App ID to connect.");
    return;
  }

  const config = { apiKey, authDomain, projectId, storageBucket, messagingSenderId, appId };
  
  const success = firebaseService.initialize(config);
  if (success) {
    alert("Firebase initialized successfully! Loading auth status...");
    // Handled dynamically by onAuthChange
  } else {
    alert("Firebase initialization failed. Check your config inputs.");
  }
}

function disconnectFirebase() {
  if (confirm("Disconnect from Firebase and switch back to local storage?")) {
    cleanupFirebaseSync();
    firebaseService.clearConfig();
    updateSyncStatus("offline");
    renderAuthUI(null);
    loadLocalData();
    alert("Firebase disconnected. App is now in LocalStorage mode.");
  }
}

function renderAuthUI(user) {
  const authBoxUnlogged = document.getElementById("auth-box-unlogged");
  const authBoxLogged = document.getElementById("auth-box-logged");
  const authBoxLocal = document.getElementById("auth-box-local");
  const authBoxLocalLogged = document.getElementById("auth-box-local-logged");
  const connectSection = document.getElementById("firebase-connect-section");
  const disconnectBtn = document.getElementById("firebase-disconnect-btn");

  const adminTabIds = ["dashboard", "stock-sheet", "release-management", "restock-log", "reference-guide", "settings"];
  const adminNavButtons = adminTabIds.map(id => document.getElementById(`nav-btn-${id}`));

  if (firebaseService.active) {
    disconnectBtn.style.display = "inline-block";
    connectSection.style.display = "none";
    authBoxLocal.style.display = "none";
    authBoxLocalLogged.style.display = "none";
    
    if (user) {
      authBoxUnlogged.style.display = "none";
      authBoxLogged.style.display = "flex";
      document.getElementById("logged-user-email").innerText = user.email;
      
      // Show admin nav tabs
      adminNavButtons.forEach(btn => { if (btn) btn.style.display = "inline-block"; });
      
      // Start syncing Firebase
      setupFirebaseSync();
      
      // Auto transition to dashboard if currently on cloud-sync tab
      if (activeTab === "cloud-sync") {
        switchTab("dashboard");
      }
    } else {
      authBoxUnlogged.style.display = "block";
      authBoxLogged.style.display = "none";
      
      // Hide admin nav tabs
      adminNavButtons.forEach(btn => { if (btn) btn.style.display = "none"; });
      
      // Clean up Firebase listeners and state
      cleanupFirebaseSync();
      state.products = [];
      state.restockLogs = [];
      state.profiles = {};
      state.transactions = [];
      state.withdrawals = [];
      
      // Force switch to cloud-sync if on an admin tab
      if (adminTabIds.includes(activeTab)) {
        switchTab("cloud-sync");
      }
    }
  } else {
    disconnectBtn.style.display = "none";
    connectSection.style.display = "grid";
    authBoxUnlogged.style.display = "none";
    authBoxLogged.style.display = "none";
    
    // Clean up Firebase listeners
    cleanupFirebaseSync();
    
    if (state.localUnlocked) {
      authBoxLocal.style.display = "none";
      authBoxLocalLogged.style.display = "flex";
      
      // Show admin nav tabs
      adminNavButtons.forEach(btn => { if (btn) btn.style.display = "inline-block"; });
      
      // Auto transition to dashboard if currently on cloud-sync tab
      if (activeTab === "cloud-sync") {
        switchTab("dashboard");
      }
    } else {
      authBoxLocal.style.display = "block";
      authBoxLocalLogged.style.display = "none";
      
      // Hide admin nav tabs
      adminNavButtons.forEach(btn => { if (btn) btn.style.display = "none"; });
      
      // Force switch to cloud-sync if on an admin tab
      if (adminTabIds.includes(activeTab)) {
        switchTab("cloud-sync");
      }
    }
  }
}

function unlockLocal() {
  const inputEl = document.getElementById("local-passcode-input");
  const passcode = inputEl.value;
  if (passcode === state.settingsAuth.localPasscode) {
    state.localUnlocked = true;
    sessionStorage.setItem("local_unlocked", "true");
    inputEl.value = "";
    renderAuthUI(null);
    loadLocalData();
    alert("Local mode unlocked successfully!");
  } else {
    alert("Invalid passcode. Access denied.");
  }
}

function lockLocal() {
  state.localUnlocked = false;
  sessionStorage.removeItem("local_unlocked");
  
  // Clear administrative memory state
  state.products = [];
  state.restockLogs = [];
  state.profiles = {};
  state.transactions = [];
  state.withdrawals = [];
  
  renderAuthUI(null);
  alert("Local mode locked successfully.");
}

async function saveLocalPasscode() {
  const passcodeEl = document.getElementById("settings-local-passcode");
  const newPasscode = passcodeEl.value.trim();
  if (!newPasscode || newPasscode.length < 4) {
    alert("Passcode must be at least 4 characters long.");
    return;
  }
  state.settingsAuth.localPasscode = newPasscode;

  if (firebaseService.active) {
    try {
      await firebaseService.saveSettingsAuth(state.settingsAuth);
    } catch (err) {
      console.error("Failed to save passcode setting to Firestore:", err);
    }
  } else {
    localStorage.setItem("attar_settings_auth", JSON.stringify(state.settingsAuth));
  }
  
  passcodeEl.value = "";
  alert("Local passcode updated successfully!");
}

async function loginUser() {
  const email = document.getElementById("auth-email").value.trim();
  const password = document.getElementById("auth-password").value;
  
  try {
    await firebaseService.signIn(email, password);
    alert("Successfully logged in!");
    document.getElementById("auth-email").value = "";
    document.getElementById("auth-password").value = "";
  } catch (error) {
    console.error("Login failed:", error);
    alert(`Login failed: ${error.message}`);
  }
}

async function registerUser() {
  const email = document.getElementById("auth-email").value.trim();
  const password = document.getElementById("auth-password").value;

  if (!email || password.length < 6) {
    alert("Please provide a valid email and a password of at least 6 characters.");
    return;
  }
  
  try {
    await firebaseService.signUp(email, password);
    alert("Registration successful and logged in!");
    document.getElementById("auth-email").value = "";
    document.getElementById("auth-password").value = "";
  } catch (error) {
    console.error("Registration failed:", error);
    alert(`Registration failed: ${error.message}`);
  }
}

async function logoutUser() {
  try {
    await firebaseService.logOut();
    alert("Logged out successfully.");
  } catch (error) {
    console.error("Logout failed:", error);
  }
}

// --- Import / Export Backups ---
function exportBackup() {
  const backupData = {
    schemaVersion: SCHEMA_VERSION,
    products: state.products,
    masters: state.masters,
    restockLogs: state.restockLogs,
    profiles: state.profiles,
    transactions: state.transactions,
    withdrawals: state.withdrawals,
    collections: state.collections,
    bottleTypes: state.bottleTypes,
    settingsBusiness: state.settingsBusiness,
    settingsCatalog: state.settingsCatalog,
    settingsAuth: { ...state.settingsAuth, localPasscode: "***" },  // don't leak passcode
    exportedAt: new Date().toISOString()
  };

  const str = JSON.stringify(backupData, null, 2);
  const blob = new Blob([str], { type: "application/json" });
  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  a.download = `attar_inventory_backup_${new Date().toISOString().split("T")[0]}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function importBackup(e) {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = async (evt) => {
    try {
      const data = JSON.parse(evt.target.result);
      if (data && (data.products || data.masters)) {
        if (confirm("Importing backup will replace all current data. Proceed?")) {

          if (firebaseService.active) {
            alert("Uploading backup data to cloud Firestore. This might take a few moments...");
            for (const c of (data.collections || [])) await firebaseService.saveCollection(c);
            for (const b of (data.bottleTypes || [])) await firebaseService.saveBottleType(b);
            for (const m of (data.masters || [])) await firebaseService.saveMaster(m);
            for (const p of (data.products || [])) await firebaseService.saveProduct(p);
            for (const [id, prof] of Object.entries(data.profiles || {})) await firebaseService.saveProfile(id, prof);
            for (const log of (data.restockLogs || [])) await firebaseService.saveRestockLogDirect(log);
            if (data.settingsBusiness) await firebaseService.saveSettingsBusiness(data.settingsBusiness);
            if (data.settingsCatalog)  await firebaseService.saveSettingsCatalog(data.settingsCatalog);
            if (data.settingsAuth)     await firebaseService.saveSettingsAuth(data.settingsAuth);
            alert("Backup uploaded to Firebase successfully!");
          } else {
            state.products    = data.products    || [];
            state.masters     = data.masters     || [];
            state.restockLogs = data.restockLogs || [];
            state.profiles    = data.profiles    || {};
            state.transactions= data.transactions|| [];
            state.withdrawals = data.withdrawals || [];
            state.collections = data.collections || [...window.DEFAULT_COLLECTIONS];
            state.bottleTypes = data.bottleTypes || [...window.DEFAULT_BOTTLE_TYPES];
            if (data.settingsBusiness) state.settingsBusiness = { ...state.settingsBusiness, ...data.settingsBusiness };
            if (data.settingsCatalog)  state.settingsCatalog  = { ...state.settingsCatalog,  ...data.settingsCatalog  };
            // Never overwrite a real passcode from a backup — keep current.
            persistAllLocal();
            const markupInput = document.getElementById("settings-default-markup");
            if (markupInput) markupInput.value = state.settingsBusiness.defaultMarkup;
            recalculateAllProducts();
            switchTab(activeTab);
            alert("Local database backup imported successfully!");
          }
        }
      } else {
        alert("Invalid backup file structure.");
      }
    } catch(err) {
      alert("Failed to read file: " + err.message);
    }
  };
  reader.readAsText(file);
}

// Reset data back to seeds
function resetDemoData() {
  if (confirm("Are you sure you want to reset everything back to the default demo data? This will overwrite your current configuration!")) {
    cleanupFirebaseSync();
    firebaseService.clearConfig();
    // Wipe every v5 + v6 key
    [
      "firebase_config", "attar_bootstrap_v6", "attar_schema_version",
      "attar_masters","attar_products","attar_profiles","attar_restocks",
      "attar_transactions","attar_withdrawals","attar_settings",
      "attar_collections","attar_bottle_types",
      "attar_settings_business","attar_settings_catalog","attar_settings_auth"
    ].forEach(k => localStorage.removeItem(k));

    document.getElementById("fb-apikey").value = "";
    document.getElementById("fb-authdomain").value = "";
    document.getElementById("fb-projectid").value = "";
    document.getElementById("fb-storagebucket").value = "";
    document.getElementById("fb-messagingsenderid").value = "";
    document.getElementById("fb-appid").value = "";

    state.masters = [];
    state.transactions = [];
    state.withdrawals = [];
    state.collections = [];
    state.bottleTypes = [];

    loadLocalData();
    alert("Application reset to local demo defaults.");
  }
}

// --- New Date-Driven Logging Modal & Handlers ---
function initTransactionModal() {
  const modal = document.getElementById("transaction-modal");
  const closeBtn = document.getElementById("transaction-modal-close");
  const cancelBtn = document.getElementById("transaction-modal-cancel");
  const form = document.getElementById("transaction-modal-form");

  const closeModal = () => {
    modal.classList.remove("active");
    form.reset();
  };

  closeBtn.addEventListener("click", closeModal);
  cancelBtn.addEventListener("click", closeModal);
  modal.addEventListener("click", (e) => {
    if (e.target === modal) closeModal();
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    submitTransactionForm(closeModal);
  });
}

function openTransactionModal(productId, type) {
  const modal = document.getElementById("transaction-modal");
  const title = document.getElementById("transaction-modal-title");
  const dateLabel = document.getElementById("tx-date-label");
  const dateInput = document.getElementById("tx-date");
  const submitBtn = document.getElementById("transaction-modal-submit");
  const select = document.getElementById("tx-batch-select");
  const qtyInput = document.getElementById("tx-qty");

  const product = state.products.find(p => p.id === productId);
  if (!product) return;

  const name = product.name;
  const size = product.size;

  // Store context in hidden inputs
  document.getElementById("tx-product-name").value = productId;
  document.getElementById("tx-product-size").value = size;
  document.getElementById("tx-type").value = type;

  // Set product display text
  document.getElementById("tx-product-display").innerText = `${name} (${size} • ${getBottleTypeName(product.bottleTypeId)})`;

  // Pre-fill date with today's date
  dateInput.value = new Date().toISOString().split("T")[0];

  // Customize text based on type
  if (type === "sale") {
    title.innerText = "Log Sale Transaction";
    dateLabel.innerText = "Transaction Date";
    submitBtn.innerText = "Log Sale";
    document.getElementById("tx-notes").placeholder = "e.g. Sold to customer, cash payment";
  } else {
    title.innerText = "Log Personal Withdrawal";
    dateLabel.innerText = "Withdrawal Date";
    submitBtn.innerText = "Log Withdrawal";
    document.getElementById("tx-notes").placeholder = "e.g. Personal tester, gift to friend";
  }

  // Populate batches dropdown
  select.innerHTML = "";
  const batches = [];
  (state.restockLogs || []).forEach(log => {
    // Match log item by variantId or name+size
    const item = (log.items || []).find(it =>
      it.variantId === productId ||
      (it.name.toLowerCase() === name.toLowerCase() && it.size === size)
    );
    if (item) {
      const remaining = getBatchRemainingStock(name, size, log.id);
      batches.push({
        id: log.id,
        date: log.date,
        totalQty: item.qty,
        remaining: remaining
      });
    }
  });

  const availableBatches = batches.filter(b => b.remaining > 0);

  if (availableBatches.length === 0) {
    select.innerHTML = `<option value="">-- No Batches Available (Out of Stock) --</option>`;
    select.disabled = true;
    qtyInput.disabled = true;
    qtyInput.value = 0;
    qtyInput.max = 0;
    submitBtn.disabled = true;
  } else {
    select.disabled = false;
    qtyInput.disabled = false;
    submitBtn.disabled = false;
    
    let optionsHtml = "";
    availableBatches.forEach(b => {
      optionsHtml += `<option value="${b.id}">Batch ${b.date} (${b.remaining} remaining of ${b.totalQty})</option>`;
    });
    select.innerHTML = optionsHtml;
    
    qtyInput.max = availableBatches[0].remaining;
    qtyInput.value = Math.min(1, availableBatches[0].remaining);
    qtyInput.min = 1;
    
    // Adjust max quantity when batch selection changes
    const changeHandler = (e) => {
      const selectedBatchId = e.target.value;
      const selectedBatch = availableBatches.find(b => b.id === selectedBatchId);
      if (selectedBatch) {
        qtyInput.max = selectedBatch.remaining;
        if (Number(qtyInput.value) > selectedBatch.remaining) {
          qtyInput.value = selectedBatch.remaining;
        }
      }
    };
    
    select.removeEventListener("change", select._changeHandler);
    select._changeHandler = changeHandler;
    select.addEventListener("change", changeHandler);
  }

  modal.classList.add("active");
}

async function submitTransactionForm(closeCallback) {
  const variantId = document.getElementById("tx-product-name").value;
  const type = document.getElementById("tx-type").value;
  const dateVal = document.getElementById("tx-date").value;
  const qty = Number(document.getElementById("tx-qty").value) || 1;
  const notes = document.getElementById("tx-notes").value.trim();
  const restockLogId = document.getElementById("tx-batch-select").value;

  if (!restockLogId) {
    alert("Please select a valid restock batch.");
    return;
  }

  const product = state.products.find(p => p.id === variantId);
  if (!product) {
    alert("Error: Selected Attar variant not found in database.");
    return;
  }

  const name = product.name;
  const size = product.size;

  const remaining = getBatchRemainingStock(name, size, restockLogId);
  if (qty > remaining) {
    alert(`Error: The requested quantity (${qty}) exceeds the remaining stock in the selected batch (${remaining}).`);
    return;
  }

  // v6: UUID-based ids, full lifecycle/audit fields, FK to variant + master.
  const newUuid = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : `${Date.now()}_${Math.random().toString(36).slice(2,8)}`;
  const nowIso = new Date().toISOString();
  const logEntry = {
    id: `${type === "sale" ? "tx" : "wd"}_${newUuid}`,
    variantId: variantId,
    masterId: product.masterId,
    date: dateVal,
    name: name,
    size: size,
    collectionId: product.collectionId,
    collection: getCollectionName(product.collectionId),
    qty: qty,
    restockLogId: restockLogId,
    notes: notes || (type === "sale" ? "Customer sale" : "Personal use"),
    createdAt: nowIso,
    updatedAt: nowIso,
    createdBy: "local",
    updatedBy: "local",
    deletedAt: null
  };

  if (type === "sale") {
    state.transactions.unshift(logEntry);
    localStorage.setItem("attar_transactions", JSON.stringify(state.transactions));
    if (firebaseService.active) {
      try {
        await firebaseService.saveTransaction(logEntry);
      } catch (err) {
        console.error("Cloud logging failed:", err);
        alert("Failed to log transaction to cloud: " + err.message);
        state.transactions = state.transactions.filter(tx => tx.id !== logEntry.id);
        localStorage.setItem("attar_transactions", JSON.stringify(state.transactions));
        recalculateAllProducts();
        renderActiveTab();
        return;
      }
    }
  } else {
    state.withdrawals.unshift(logEntry);
    localStorage.setItem("attar_withdrawals", JSON.stringify(state.withdrawals));
    if (firebaseService.active) {
      try {
        await firebaseService.saveWithdrawal(logEntry);
      } catch (err) {
        console.error("Cloud logging failed:", err);
        alert("Failed to log withdrawal to cloud: " + err.message);
        state.withdrawals = state.withdrawals.filter(wd => wd.id !== logEntry.id);
        localStorage.setItem("attar_withdrawals", JSON.stringify(state.withdrawals));
        recalculateAllProducts();
        renderActiveTab();
        return;
      }
    }
  }

  closeCallback();
  recalculateAllProducts();
  renderActiveTab();

  alert(`Successfully logged ${type === "sale" ? "sale" : "personal usage"} for ${name}!`);
}

async function deleteLogEntry(id, type) {
  if (!confirm(`Are you sure you want to delete and revert this log entry? This will update your stock counts.`)) {
    return;
  }

  locallyDeletedIds.add(id);

  if (type === "sale") {
    const oldTransactions = [...state.transactions];
    // Optimistic local update
    state.transactions = state.transactions.filter(t => t.id !== id);
    localStorage.setItem("attar_transactions", JSON.stringify(state.transactions));
    recalculateAllProducts();
    renderActiveTab();

    if (firebaseService.active) {
      try {
        await firebaseService.deleteTransaction(id);
      } catch (err) {
        console.error("Failed to delete from cloud:", err);
        alert("Failed to delete transaction from cloud.");
        // Rollback
        locallyDeletedIds.delete(id);
        state.transactions = oldTransactions;
        localStorage.setItem("attar_transactions", JSON.stringify(state.transactions));
        recalculateAllProducts();
        renderActiveTab();
      }
    }
  } else if (type === "personal") {
    const oldWithdrawals = [...state.withdrawals];
    // Optimistic local update
    state.withdrawals = state.withdrawals.filter(w => w.id !== id);
    localStorage.setItem("attar_withdrawals", JSON.stringify(state.withdrawals));
    recalculateAllProducts();
    renderActiveTab();

    if (firebaseService.active) {
      try {
        await firebaseService.deleteWithdrawal(id);
      } catch (err) {
        console.error("Failed to delete from cloud:", err);
        alert("Failed to delete withdrawal from cloud.");
        // Rollback
        locallyDeletedIds.delete(id);
        state.withdrawals = oldWithdrawals;
        localStorage.setItem("attar_withdrawals", JSON.stringify(state.withdrawals));
        recalculateAllProducts();
        renderActiveTab();
      }
    }
  } else if (type === "restock") {
    const log = state.restockLogs.find(r => r.id === id);
    if (!log) {
      locallyDeletedIds.delete(id);
      return;
    }

    const oldRestocks = [...state.restockLogs];
    const oldTransactions = [...state.transactions];
    const oldWithdrawals = [...state.withdrawals];
    const oldProducts = [...state.products];

    // Track cascade-deleted IDs too
    const txsToCascade = oldTransactions.filter(tx => tx.restockLogId === id);
    const wdsToCascade = oldWithdrawals.filter(wd => wd.restockLogId === id);
    txsToCascade.forEach(tx => locallyDeletedIds.add(tx.id));
    wdsToCascade.forEach(wd => locallyDeletedIds.add(wd.id));

    // Optimistic local update
    state.restockLogs = state.restockLogs.filter(r => r.id !== id);
    localStorage.setItem("attar_restocks", JSON.stringify(state.restockLogs));
    
    // Cascade delete transactions locally
    state.transactions = state.transactions.filter(t => t.restockLogId !== id);
    localStorage.setItem("attar_transactions", JSON.stringify(state.transactions));
    
    // Cascade delete withdrawals locally
    state.withdrawals = state.withdrawals.filter(w => w.restockLogId !== id);
    localStorage.setItem("attar_withdrawals", JSON.stringify(state.withdrawals));
    
    recalculateAllProducts();
    localStorage.setItem("attar_products", JSON.stringify(state.products));
    renderActiveTab();

    if (firebaseService.active) {
      try {
        await firebaseService.deleteRestockLog(id);
        
        // Cascade delete transactions from this batch on Firestore
        for (const tx of txsToCascade) {
          await firebaseService.deleteTransaction(tx.id);
        }
        
        // Cascade delete withdrawals from this batch on Firestore
        for (const wd of wdsToCascade) {
          await firebaseService.deleteWithdrawal(wd.id);
        }
        
        // Find orphans (variants no longer in any restock logs) and delete them from Firestore
        const otherLogs = state.restockLogs.filter(r => r.id !== id);
        const activeVariants = new Set();
        otherLogs.forEach(rl => {
          (rl.items || []).forEach(it => {
            activeVariants.add(it.name.toLowerCase() + "|||" + it.size);
          });
        });
        
        if (log.items) {
          for (const it of log.items) {
            const key = it.name.toLowerCase() + "|||" + it.size;
            if (!activeVariants.has(key)) {
              try {
                await firebaseService.deleteProduct({ id: it.variantId });
              } catch (prodErr) {
                console.warn(`Could not delete orphan product variant ${it.name} (${it.size}) from Firestore:`, prodErr);
              }
            }
          }
        }
      } catch (err) {
        console.error("Failed to delete restock log from cloud:", err);
        alert("Failed to delete restock log from cloud.");
        // Rollback
        locallyDeletedIds.delete(id);
        txsToCascade.forEach(tx => locallyDeletedIds.delete(tx.id));
        wdsToCascade.forEach(wd => locallyDeletedIds.delete(wd.id));
        state.restockLogs = oldRestocks;
        state.transactions = oldTransactions;
        state.withdrawals = oldWithdrawals;
        state.products = oldProducts;
        localStorage.setItem("attar_restocks", JSON.stringify(state.restockLogs));
        localStorage.setItem("attar_transactions", JSON.stringify(state.transactions));
        localStorage.setItem("attar_withdrawals", JSON.stringify(state.withdrawals));
        localStorage.setItem("attar_products", JSON.stringify(state.products));
        recalculateAllProducts();
        renderActiveTab();
      }
    }
  }
}

function renderSalesLogs() {
  const container = document.getElementById("sales-logs-container");
  container.innerHTML = "";

  if (!state.transactions || state.transactions.length === 0) {
    container.innerHTML = `<div style="text-align: center; color: var(--color-text-muted); padding: 20px 0; font-size: 13px;">No sales transactions recorded yet.</div>`;
    return;
  }

  state.transactions.forEach(log => {
    const item = document.createElement("div");
    item.className = "log-item log-item-compact";
    item.style.padding = "10px 14px";
    item.style.marginBottom = "10px";
    item.style.background = "rgba(255, 255, 255, 0.02)";
    item.style.border = "1px solid rgba(255, 255, 255, 0.05)";
    item.style.borderRadius = "8px";

    item.innerHTML = `
      <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 6px;">
        <span style="font-size: 12px; color: var(--color-text-muted);">📅 ${log.date}</span>
        <button class="delete-log-btn" data-id="${log.id}" data-type="sale" style="background: none; border: none; color: var(--color-outofstock-text); cursor: pointer; font-size: 16px; line-height: 1;">×</button>
      </div>
      <div style="display: flex; justify-content: space-between; align-items: center;">
        <div>
          <strong style="color: var(--color-text-bright); font-size: 14px;">${log.name}</strong>
          <span style="color: var(--color-gold); font-size: 11px; margin-left: 6px; font-weight: 600;">${log.size}</span>
          ${log.notes ? `<div style="font-size: 11px; color: var(--color-text-muted); margin-top: 2px;">${log.notes}</div>` : ''}
        </div>
        <span style="font-weight: 600; color: #3b82f6; font-size: 14px;">+${log.qty} sold</span>
      </div>
    `;

    item.querySelector(".delete-log-btn").addEventListener("click", () => {
      deleteLogEntry(log.id, "sale");
    });

    container.appendChild(item);
  });
}

function renderWithdrawalLogs() {
  const container = document.getElementById("personal-logs-container");
  container.innerHTML = "";

  if (!state.withdrawals || state.withdrawals.length === 0) {
    container.innerHTML = `<div style="text-align: center; color: var(--color-text-muted); padding: 20px 0; font-size: 13px;">No personal withdrawals recorded yet.</div>`;
    return;
  }

  state.withdrawals.forEach(log => {
    const item = document.createElement("div");
    item.className = "log-item log-item-compact";
    item.style.padding = "10px 14px";
    item.style.marginBottom = "10px";
    item.style.background = "rgba(255, 255, 255, 0.02)";
    item.style.border = "1px solid rgba(255, 255, 255, 0.05)";
    item.style.borderRadius = "8px";

    item.innerHTML = `
      <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 6px;">
        <span style="font-size: 12px; color: var(--color-text-muted);">📅 ${log.date}</span>
        <button class="delete-log-btn" data-id="${log.id}" data-type="personal" style="background: none; border: none; color: var(--color-outofstock-text); cursor: pointer; font-size: 16px; line-height: 1;">×</button>
      </div>
      <div style="display: flex; justify-content: space-between; align-items: center;">
        <div>
          <strong style="color: var(--color-text-bright); font-size: 14px;">${log.name}</strong>
          <span style="color: var(--color-gold); font-size: 11px; margin-left: 6px; font-weight: 600;">${log.size}</span>
          ${log.notes ? `<div style="font-size: 11px; color: var(--color-text-muted); margin-top: 2px;">${log.notes}</div>` : ''}
        </div>
        <span style="font-weight: 600; color: var(--color-gold); font-size: 14px;">+${log.qty} personal</span>
      </div>
    `;

    item.querySelector(".delete-log-btn").addEventListener("click", () => {
      deleteLogEntry(log.id, "personal");
    });

    container.appendChild(item);
  });
}

// --- Bottle Types & Collections (Settings UI) ---
function renderBottleTypesSettings() {
  const container = document.getElementById("settings-bottle-types-container");
  if (!container) return;
  container.innerHTML = "";

  (state.bottleTypes || []).forEach(t => {
    const chip = document.createElement("span");
    chip.className = "badge";
    chip.style.display = "inline-flex";
    chip.style.alignItems = "center";
    chip.style.gap = "6px";
    chip.style.padding = "6px 12px";
    chip.style.fontSize = "12px";
    chip.style.background = "rgba(212, 175, 55, 0.1)";
    chip.style.border = "1px solid rgba(212, 175, 55, 0.2)";
    chip.style.color = "var(--color-gold)";
    chip.style.borderRadius = "20px";

    chip.innerHTML = `
      <span>${t.name}</span>
      <button class="delete-type-btn" data-id="${t.id}" style="background: none; border: none; color: var(--color-outofstock-text); cursor: pointer; font-weight: bold; font-size: 13px; padding: 0; line-height: 1;">×</button>
    `;

    chip.querySelector(".delete-type-btn").addEventListener("click", () => {
      removeBottleType(t.id);
    });

    container.appendChild(chip);
  });
}

function renderCollectionsSettings() {
  const container = document.getElementById("settings-collections-container");
  if (!container) return;
  container.innerHTML = "";

  (state.collections || [])
    .slice()
    .sort((a, b) => (a.sortOrder || 99) - (b.sortOrder || 99))
    .forEach(c => {
      const chip = document.createElement("span");
      chip.className = "badge";
      chip.style.display = "inline-flex";
      chip.style.alignItems = "center";
      chip.style.gap = "6px";
      chip.style.padding = "6px 12px";
      chip.style.fontSize = "12px";
      chip.style.background = "rgba(95, 158, 160, 0.1)";
      chip.style.border = "1px solid rgba(95, 158, 160, 0.2)";
      chip.style.color = "var(--color-emerald, #2f6f5e)";
      chip.style.borderRadius = "20px";

      chip.innerHTML = `
        <span>${c.name}</span>
        <button class="delete-col-btn" data-id="${c.id}" style="background: none; border: none; color: var(--color-outofstock-text); cursor: pointer; font-weight: bold; font-size: 13px; padding: 0; line-height: 1;">×</button>
      `;

      chip.querySelector(".delete-col-btn").addEventListener("click", () => {
        removeCollection(c.id);
      });

      container.appendChild(chip);
    });
}

async function removeBottleType(id) {
  if ((state.bottleTypes || []).length <= 1) {
    alert("You must keep at least one bottle type.");
    return;
  }
  const t = state.bottleTypes.find(x => x.id === id);
  if (!t) return;
  if (!confirm(`Delete bottle type '${t.name}'? (Existing products keep it until edited.)`)) return;

  state.bottleTypes = state.bottleTypes.filter(x => x.id !== id);
  if (firebaseService.active) {
    try { await firebaseService.deleteBottleType(id); } catch (e) { console.error("Cloud delete failed:", e); }
  }
  localStorage.setItem("attar_bottle_types", JSON.stringify(state.bottleTypes));
  renderBottleTypesSettings();
  refreshRestockSelectors();
  renderStockTable();
  renderReleaseManagement();
}

async function removeCollection(id) {
  const inUse = state.masters.some(m => m.collectionId === id) ||
                state.products.some(p => p.collectionId === id);
  if (inUse) {
    alert("Cannot delete: this collection is referenced by masters or variants. Reassign them first.");
    return;
  }
  if (!confirm("Delete this collection?")) return;
  state.collections = state.collections.filter(x => x.id !== id);
  if (firebaseService.active) {
    try { await firebaseService.deleteCollection(id); } catch (e) { console.error("Cloud delete failed:", e); }
  }
  localStorage.setItem("attar_collections", JSON.stringify(state.collections));
  renderCollectionsSettings();
  renderReleaseManagement();
}

async function addBottleType() {
  const input = document.getElementById("settings-new-bottle-type");
  if (!input) return;
  const val = input.value.trim();
  if (!val) return;
  if (state.bottleTypes.some(t => t.name.toLowerCase() === val.toLowerCase())) {
    alert(`Bottle type '${val}' already exists.`);
    return;
  }
  const newUuid = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : `${Date.now()}_${Math.random().toString(36).slice(2,8)}`;
  const nowIso = new Date().toISOString();
  const newType = {
    id: `bt_${newUuid}`,
    name: val,
    capacityMl: 0,
    costMultiplier: 1.0,
    createdAt: nowIso, updatedAt: nowIso,
    createdBy: "local", updatedBy: "local",
    deletedAt: null
  };
  state.bottleTypes.push(newType);
  input.value = "";

  if (firebaseService.active) {
    try { await firebaseService.saveBottleType(newType); }
    catch (e) { console.error("Cloud save failed:", e); }
  }
  localStorage.setItem("attar_bottle_types", JSON.stringify(state.bottleTypes));
  renderBottleTypesSettings();
  refreshRestockSelectors();
  renderStockTable();
  renderReleaseManagement();
}

// --- Release Builder Page Helpers & Handlers ---
function initReleaseBuilderPage() {
  const masterForm = document.getElementById("master-builder-form");
  if (masterForm) {
    masterForm.addEventListener("submit", (e) => {
      e.preventDefault();
      submitMasterForm();
    });
  }

  const masterColSelector = document.getElementById("master-collection-selector");
  if (masterColSelector) {
    masterColSelector.addEventListener("change", (e) => {
      const val = e.target.value;
      const customColInput = document.getElementById("master-collection-input");
      if (val === "__NEW_COL__") {
        customColInput.style.display = "block";
        customColInput.required = true;
        customColInput.focus();
      } else {
        customColInput.style.display = "none";
        customColInput.required = false;
        customColInput.value = "";
      }
    });
  }

  const variantMasterSelect = document.getElementById("variant-master-select");
  if (variantMasterSelect) {
    variantMasterSelect.addEventListener("change", (e) => {
      const val = e.target.value;
      const infoContainer = document.getElementById("selected-master-info-container");
      const placeholder = document.getElementById("no-master-selected-placeholder");
      if (val) {
        infoContainer.style.display = "block";
        placeholder.style.display = "none";
        renderSelectedMasterDetails(val);
      } else {
        infoContainer.style.display = "none";
        placeholder.style.display = "block";
      }
    });
  }

  const variantSizeSelector = document.getElementById("variant-size-selector");
  if (variantSizeSelector) {
    variantSizeSelector.addEventListener("change", (e) => {
      const val = e.target.value;
      const customSizeInput = document.getElementById("variant-size-input");
      if (val === "__CUSTOM__") {
        customSizeInput.style.display = "block";
        customSizeInput.required = true;
        customSizeInput.focus();
      } else {
        customSizeInput.style.display = "none";
        customSizeInput.required = false;
        customSizeInput.value = "";
      }
    });
  }

  const variantForm = document.getElementById("variant-builder-form");
  if (variantForm) {
    variantForm.addEventListener("submit", (e) => {
      e.preventDefault();
      submitVariantForm();
    });
  }
}

function renderReleaseManagement() {
  // Populate Collection Dropdown for Master Builder — sourced from the
  // collections entity, plus an "ad-hoc new collection" option that creates
  // an entry on the fly.
  const masterColSelector = document.getElementById("master-collection-selector");
  if (masterColSelector) {
    const currentVal = masterColSelector.value;
    let opts = `<option value="">-- Choose Collection --</option>`;
    (state.collections || [])
      .slice()
      .sort((a, b) => (a.sortOrder || 99) - (b.sortOrder || 99))
      .forEach(c => { opts += `<option value="${c.id}">${c.name}</option>`; });
    opts += `<option value="__NEW_COL__" style="color: var(--color-gold); font-weight: bold;">+ New Collection...</option>`;
    masterColSelector.innerHTML = opts;
    if (currentVal) masterColSelector.value = currentVal;
  }

  // Populate Base Attar selector for Variant Builder
  const variantMasterSelect = document.getElementById("variant-master-select");
  if (variantMasterSelect) {
    const currentVal = variantMasterSelect.value;
    let opts = `<option value="">-- Choose Base Attar --</option>`;
    state.masters.forEach(m => {
      opts += `<option value="${m.id}">${m.name} (${getCollectionName(m.collectionId)})</option>`;
    });
    variantMasterSelect.innerHTML = opts;
    if (currentVal && state.masters.find(m => m.id === currentVal)) {
      variantMasterSelect.value = currentVal;
      renderSelectedMasterDetails(currentVal);
    }
  }

  // Populate Bottle Type selector — sourced from the bottleTypes entity
  const variantBottleSelector = document.getElementById("variant-bottle-selector");
  if (variantBottleSelector) {
    const currentVal = variantBottleSelector.value;
    let opts = "";
    (state.bottleTypes || []).forEach(t => { opts += `<option value="${t.id}">${t.name}</option>`; });
    variantBottleSelector.innerHTML = opts;
    if (currentVal) variantBottleSelector.value = currentVal;
  }
}

function renderSelectedMasterDetails(masterId) {
  const master = state.masters.find(m => m.id === masterId);
  if (!master) return;

  document.getElementById("selected-master-col").innerText = getCollectionName(master.collectionId);

  // v6: profile is keyed by masterId, not by name
  const profile = state.profiles[master.id];
  const notesEl = document.getElementById("selected-master-notes");
  if (profile) {
    notesEl.innerText = `${profile.family || 'No Family'} | Longevity: ${profile.longevity || 'N/A'} | Projection: ${profile.projection || 'N/A'}`;
  } else {
    notesEl.innerText = "No olfactory profile configured yet.";
  }

  const tbody = document.getElementById("existing-variants-tbody");
  tbody.innerHTML = "";

  const variants = state.products.filter(p => p.masterId === masterId);
  if (variants.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--color-text-muted);">No variants registered yet. Create one below.</td></tr>`;
    return;
  }

  variants.forEach(v => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${v.size}</td>
      <td><span class="badge badge-collection">${getBottleTypeName(v.bottleTypeId)}</span></td>
      <td style="font-family: monospace;">RM${Number(v.retailPriceMYR || 0).toFixed(2)}</td>
      <td style="font-family: monospace;">$${Number(v.unitPriceUSD || 0).toFixed(2)}</td>
      <td style="text-align: center;">${v.inStock > 0 ? `<span class="badge instock">${v.inStock}</span>` : `<span class="badge outofstock">0</span>`}</td>
      <td style="text-align: center;">
        <button type="button" class="btn btn-danger delete-variant-btn" data-id="${v.id}" style="padding: 2px 8px; font-size: 11px;">Delete</button>
      </td>
    `;

    tr.querySelector(".delete-variant-btn").addEventListener("click", () => {
      deleteVariant(v.id);
    });

    tbody.appendChild(tr);
  });
}

async function submitMasterForm() {
  const name = document.getElementById("master-name").value.trim();
  const colSelector = document.getElementById("master-collection-selector");
  const colInput = document.getElementById("master-collection-input");

  // v6: collection is an FK to a Collection entity, optionally auto-created
  let collectionId = colSelector.value;
  if (collectionId === "__NEW_COL__") {
    const newName = colInput.value.trim();
    if (!newName) { alert("Please enter a name for the new collection."); return; }
    collectionId = slugify(newName);
    if (state.collections.find(c => c.id === collectionId)) {
      // re-use existing
    } else {
      const newCol = {
        id: collectionId,
        name: newName,
        description: "",
        sortOrder: (state.collections.length || 0) + 1,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        createdBy: "local",
        updatedBy: "local",
        deletedAt: null
      };
      state.collections.push(newCol);
      localStorage.setItem("attar_collections", JSON.stringify(state.collections));
      if (firebaseService.active) await firebaseService.saveCollection(newCol);
    }
  }
  if (!name || !collectionId) {
    alert("Please fill in Name and Collection.");
    return;
  }

  if (state.masters.find(m => m.name.toLowerCase() === name.toLowerCase())) {
    alert(`A master attar with the name "${name}" already exists.`);
    return;
  }

  const newUuid = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : `${Date.now()}_${Math.random().toString(36).slice(2,8)}`;
  const nowIso = new Date().toISOString();
  const masterId = `master_${newUuid}`;
  const newMaster = {
    id: masterId,
    name,
    collectionId,
    createdAt: nowIso,
    updatedAt: nowIso,
    createdBy: "local",
    updatedBy: "local",
    deletedAt: null
  };

  // Profile data
  const family = document.getElementById("master-family").value.trim() || "TBD";
  const description = document.getElementById("master-description").value.trim() || "Fragrance profile added via builder.";
  const top = document.getElementById("master-top").value.split(",").map(n => n.trim()).filter(Boolean);
  const heart = document.getElementById("master-heart").value.split(",").map(n => n.trim()).filter(Boolean);
  const base = document.getElementById("master-base").value.split(",").map(n => n.trim()).filter(Boolean);
  const longevity = document.getElementById("master-longevity").value;
  const projection = document.getElementById("master-projection").value;
  const season = document.getElementById("master-season").value.trim() || "All Seasons";

  const newProfile = {
    family, top, heart, base, longevity, projection, season, description,
    images: [],
    updatedAt: nowIso,
    updatedBy: "local"
  };

  // Save state — profile is keyed by masterId
  state.masters.push(newMaster);
  state.profiles[masterId] = newProfile;

  localStorage.setItem("attar_masters", JSON.stringify(state.masters));
  localStorage.setItem("attar_profiles", JSON.stringify(state.profiles));

  if (firebaseService.active) {
    try {
      await firebaseService.saveMaster(newMaster);
      await firebaseService.saveProfile(masterId, newProfile);
    } catch (err) {
      console.error("Firebase save master/profile failed:", err);
    }
  }

  // Reset form
  document.getElementById("master-builder-form").reset();
  colInput.style.display = "none";
  colInput.required = false;

  alert(`Master Attar "${name}" created successfully!`);
  renderReleaseManagement();
}

async function submitVariantForm() {
  const masterId = document.getElementById("variant-master-select").value;
  const master = state.masters.find(m => m.id === masterId);
  if (!master) {
    alert("Please select a base attar.");
    return;
  }

  const sizeSelector = document.getElementById("variant-size-selector");
  const sizeInput = document.getElementById("variant-size-input");
  const size = sizeSelector.value === "__CUSTOM__" ? sizeInput.value.trim() : sizeSelector.value;

  const bottleTypeId = document.getElementById("variant-bottle-selector").value;

  if (!size || !bottleTypeId) {
    alert("Please fill in size and bottle type.");
    return;
  }

  // Duplicate check uses bottleTypeId (FK), not legacy string bottleType
  const existing = state.products.find(p => p.masterId === masterId && p.size.toLowerCase() === size.toLowerCase() && p.bottleTypeId === bottleTypeId);
  if (existing) {
    alert(`A variant for "${master.name}" with size ${size} and bottle type "${getBottleTypeName(bottleTypeId)}" already exists.`);
    return;
  }

  const newUuid = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : `${Date.now()}_${Math.random().toString(36).slice(2,8)}`;
  const nowIso = new Date().toISOString();
  const variantId = `variant_${newUuid}`;

  const newVariant = {
    id: variantId,
    masterId: masterId,
    name: master.name,
    size: size,
    collectionId: master.collectionId,
    bottleTypeId: bottleTypeId,
    openingStock: 0,
    costPriceMYR: 0,
    unitPriceUSD: 0,
    retailPriceMYR: 0,
    discountPriceMYR: null,
    createdAt: nowIso,
    updatedAt: nowIso,
    createdBy: "local",
    updatedBy: "local",
    deletedAt: null
  };

  state.products.push(newVariant);
  localStorage.setItem("attar_products", JSON.stringify(state.products));

  if (firebaseService.active) {
    try {
      await firebaseService.saveProduct(newVariant);
    } catch (err) {
      console.error("Firebase save product variant failed:", err);
    }
  }

  document.getElementById("variant-size-selector").value = "3ml";
  sizeInput.style.display = "none";
  sizeInput.value = "";

  alert(`Variant SKU created successfully!`);
  renderSelectedMasterDetails(masterId);
}

async function deleteVariant(variantId) {
  const variant = state.products.find(p => p.id === variantId);
  if (!variant) return;

  if (confirm(`Are you sure you want to delete the variant "${variant.name} (${variant.size} • ${getBottleTypeName(variant.bottleTypeId)})"?`)) {
    const hasTxs = (state.transactions || []).some(t =>
      (t.variantId === variantId) || (t.name.toLowerCase() === variant.name.toLowerCase() && t.size === variant.size));
    const hasWds = (state.withdrawals || []).some(w =>
      (w.variantId === variantId) || (w.name.toLowerCase() === variant.name.toLowerCase() && w.size === variant.size));
    const hasRestocks = (state.restockLogs || []).some(r => (r.items || []).some(it =>
      (it.variantId === variantId) || (it.name.toLowerCase() === variant.name.toLowerCase() && it.size === variant.size)));

    if (hasTxs || hasWds || hasRestocks) {
      alert("Cannot delete variant because it has active logs (restocks, sales, or withdrawals) associated with it. Delete the logs first.");
      return;
    }

    state.products = state.products.filter(p => p.id !== variantId);
    localStorage.setItem("attar_products", JSON.stringify(state.products));

    if (firebaseService.active) {
      try {
        await firebaseService.deleteProduct({ id: variantId, name: variant.name, size: variant.size });
      } catch (err) {
        console.error("Firebase delete variant failed:", err);
      }
    }

    alert("Variant SKU deleted.");
    renderSelectedMasterDetails(variant.masterId);
  }
}

async function settingsReconcileDatabase() {
  if (!confirm("Are you sure you want to force strict database reconciliation?\n\nThis will:\n1. Re-sum all historical restock logs, transactions, and withdrawals.\n2. Locate and restore any missing product variants or masters referenced in logs.\n3. Recalculate all unit costs, retail prices, and in-stock counts.\n4. Write the corrected database back to your storage.")) {
    return;
  }

  // Zero out all openingStock before reconciliation to establish log-based single source of truth
  state.products.forEach(p => {
    p.openingStock = 0;
  });

  let createdMasters = 0;
  let createdVariants = 0;
  let negativeCorrections = 0;

  // 1. Gather all unique (name, size) combinations from logs
  const referencedVariants = new Map();

  // Scan restock logs
  (state.restockLogs || []).forEach(log => {
    (log.items || []).forEach(item => {
      if (!item.name || !item.size) return;
      const key = `${item.name.toLowerCase()}|${item.size.toLowerCase()}`;
      if (!referencedVariants.has(key)) {
        referencedVariants.set(key, {
          name: item.name,
          size: item.size,
          collection: item.collection || "Heritage Line",
          priceUSD: Number(item.price) || 0
        });
      }
    });
  });

  // Scan transactions (sales)
  (state.transactions || []).forEach(tx => {
    if (!tx.name || !tx.size) return;
    const key = `${tx.name.toLowerCase()}|${tx.size.toLowerCase()}`;
    if (!referencedVariants.has(key)) {
      referencedVariants.set(key, {
        name: tx.name,
        size: tx.size,
        collection: "Heritage Line",
        priceUSD: 0
      });
    }
  });

  // Scan withdrawals (personal)
  (state.withdrawals || []).forEach(wd => {
    if (!wd.name || !wd.size) return;
    const key = `${wd.name.toLowerCase()}|${wd.size.toLowerCase()}`;
    if (!referencedVariants.has(key)) {
      referencedVariants.set(key, {
        name: wd.name,
        size: wd.size,
        collection: "Heritage Line",
        priceUSD: 0
      });
    }
  });

  // 2. Ensure each referenced variant exists
  for (const [key, info] of referencedVariants.entries()) {
    let p = state.products.find(prod => 
      prod.name.toLowerCase() === info.name.toLowerCase() && 
      prod.size.toLowerCase() === info.size.toLowerCase()
    );

    if (!p) {
      // Find or create Master
      let master = state.masters.find(m => m.name.toLowerCase() === info.name.toLowerCase());
      if (!master) {
        const masterId = "mst_" + Date.now() + "_" + Math.random().toString(36).substr(2, 5);
        let collectionId = "heritage-line";
        const coll = state.collections.find(c => c.name.toLowerCase() === info.collection.toLowerCase());
        if (coll) {
          collectionId = coll.id;
        } else if (state.collections.length > 0) {
          collectionId = state.collections[0].id;
        }

        master = {
          id: masterId,
          name: info.name,
          collectionId: collectionId,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          createdBy: "reconciliation",
          updatedBy: "reconciliation"
        };
        state.masters.push(master);
        createdMasters++;

        if (!state.profiles[masterId]) {
          state.profiles[masterId] = {
            family: "TBD",
            top: [],
            heart: [],
            base: [],
            longevity: "Moderate",
            projection: "Moderate",
            season: "All Seasons",
            description: "Automatically created during strict database reconciliation.",
            images: []
          };
        }
      }

      // Create Product Variant
      const variantId = "prod_" + Date.now() + "_" + Math.random().toString(36).substr(2, 5);
      let bottleTypeId = "classic";
      if (state.bottleTypes && state.bottleTypes.length > 0) {
        bottleTypeId = state.bottleTypes[0].id;
      }

      p = {
        id: variantId,
        masterId: master.id,
        name: master.name,
        size: info.size,
        collectionId: master.collectionId,
        bottleTypeId: bottleTypeId,
        openingStock: 0,
        costPriceMYR: 0,
        unitPriceUSD: info.priceUSD,
        retailPriceMYR: Math.round((info.priceUSD / 0.2042339473 * 1.4) * 100) / 100,
        discountPriceMYR: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        createdBy: "reconciliation",
        updatedBy: "reconciliation",
        deletedAt: null
      };
      state.products.push(p);
      createdVariants++;
    }
  }

  // 3. Recalculate stock and fix deficiencies
  recalculateAllProducts();

  state.products.forEach(p => {
    if (p.inStock < 0) {
      const deficiency = Math.abs(p.inStock);
      p.openingStock = (p.openingStock || 0) + deficiency;
      negativeCorrections++;
    }
  });

  recalculateAllProducts();

  // 4. Save and Sync everything
  if (firebaseService.active) {
    try {
      for (const m of state.masters) {
        await firebaseService.saveMaster(m);
      }
      for (const p of state.products) {
        await firebaseService.saveProduct(p);
      }
      for (const [id, prof] of Object.entries(state.profiles)) {
        await firebaseService.saveProfile(id, prof);
      }
    } catch (e) {
      console.error("Firebase reconciliation sync failed:", e);
      alert("Failed to sync reconciliation to Firebase Cloud. Local state updated.");
    }
  } else {
    localStorage.setItem("attar_masters", JSON.stringify(state.masters));
    localStorage.setItem("attar_products", JSON.stringify(state.products));
    localStorage.setItem("attar_profiles", JSON.stringify(state.profiles));
  }

  renderActiveTab();
  alert(`Strict Reconciliation Complete!\n\n- Masters Verified/Created: ${createdMasters} new\n- Product Variants Verified/Created: ${createdVariants} new\n- Negative Stock Corrections (Adjusted Opening Stock): ${negativeCorrections} variants\n- Database successfully recalculated and saved!`);
}
