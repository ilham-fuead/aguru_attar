// Application Core Logic (app.js)
// Handles state management, UI rendering, calculations, events, and Firebase integration.

import "./data.js";
import firebaseService from "./firebase-config.js";

let state = {
  products: [],
  restockLogs: [],
  profiles: {},
  transactions: [],
  withdrawals: [],
  settings: { defaultMarkup: 40, bottleTypes: ["Voyage", "Classic", "Luxury"], localPasscode: "admin123" },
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
function loadData() {
  // Clear old data version and repopulate with Elixirs & Heritage line if not done
  if (localStorage.getItem("attar_reseeded_v5") !== "true") {
    console.log("Reseed database to Version 5 (Master/Variant model)...");
    localStorage.removeItem("attar_masters");
    localStorage.removeItem("attar_products");
    localStorage.removeItem("attar_profiles");
    localStorage.removeItem("attar_restocks");
    localStorage.removeItem("attar_transactions");
    localStorage.removeItem("attar_withdrawals");
    localStorage.setItem("attar_reseeded_v5", "true");
  }

  if (!firebaseService.active) {
    loadLocalData();
  }
}

function loadLocalData() {
  console.log("Loading data from local storage...");
  
  // Load masters
  const localMasters = localStorage.getItem("attar_masters");
  if (localMasters) {
    state.masters = JSON.parse(localMasters);
  } else {
    state.masters = [...window.DEFAULT_ATTAR_MASTERS];
    localStorage.setItem("attar_masters", JSON.stringify(state.masters));
  }

  // Load products
  const localProducts = localStorage.getItem("attar_products");
  if (localProducts) {
    state.products = JSON.parse(localProducts);
  } else {
    // Seed default
    state.products = [...window.DEFAULT_ATTAR_PRODUCTS];
    localStorage.setItem("attar_products", JSON.stringify(state.products));
  }

  // Load restocks
  const localRestocks = localStorage.getItem("attar_restocks");
  if (localRestocks) {
    state.restockLogs = JSON.parse(localRestocks);
  } else {
    state.restockLogs = [...window.DEFAULT_RESTOCK_LOGS];
    localStorage.setItem("attar_restocks", JSON.stringify(state.restockLogs));
  }

  // Load profiles
  const localProfiles = localStorage.getItem("attar_profiles");
  if (localProfiles) {
    state.profiles = JSON.parse(localProfiles);
  } else {
    state.profiles = { ...window.DEFAULT_ATTAR_PROFILES };
    localStorage.setItem("attar_profiles", JSON.stringify(state.profiles));
  }

  // Load transactions
  const localTransactions = localStorage.getItem("attar_transactions");
  if (localTransactions) {
    state.transactions = JSON.parse(localTransactions);
  } else {
    // Seed transactions from initial products with sold > 0
    const seededTx = [];
    let counter = 0;
    state.products.forEach(p => {
      if (p.sold > 0) {
        counter++;
        seededTx.push({
          id: `tx_seed_${counter}`,
          date: new Date().toISOString().split("T")[0],
          name: p.name,
          size: p.size,
          collection: p.collection || "Fashion",
          qty: p.sold,
          notes: "Initial migrated sale log"
        });
      }
    });
    state.transactions = seededTx;
    localStorage.setItem("attar_transactions", JSON.stringify(seededTx));
  }

  // Load withdrawals
  const localWithdrawals = localStorage.getItem("attar_withdrawals");
  if (localWithdrawals) {
    state.withdrawals = JSON.parse(localWithdrawals);
  } else {
    // Seed withdrawals from initial products with personal > 0
    const seededWd = [];
    let counter = 0;
    state.products.forEach(p => {
      if (p.personal > 0) {
        counter++;
        seededWd.push({
          id: `wd_seed_${counter}`,
          date: new Date().toISOString().split("T")[0],
          name: p.name,
          size: p.size,
          collection: p.collection || "Fashion",
          qty: p.personal,
          notes: "Initial migrated personal withdrawal log"
        });
      }
    });
    state.withdrawals = seededWd;
    localStorage.setItem("attar_withdrawals", JSON.stringify(seededWd));
  }

  // Load settings
  const localSettings = localStorage.getItem("attar_settings");
  if (localSettings) {
    state.settings = JSON.parse(localSettings);
  } else {
    state.settings = { defaultMarkup: 40, bottleTypes: ["Voyage", "Classic", "Luxury"], localPasscode: "admin123" };
    localStorage.setItem("attar_settings", JSON.stringify(state.settings));
  }
  if (!state.settings.bottleTypes) {
    state.settings.bottleTypes = ["Voyage", "Classic", "Luxury"];
  }
  if (!state.settings.localPasscode) {
    state.settings.localPasscode = "admin123";
  }
  const markupInput = document.getElementById("settings-default-markup");
  if (markupInput) {
    markupInput.value = state.settings.defaultMarkup;
  }
  renderBottleTypesSettings();

  // Initial UI Render
  recalculateAllProducts();
  updateSyncStatus("offline");
  refreshRestockSelectors();
  switchTab(activeTab);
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
    
    // Check if error is permission-related (very common on new Firebase setups)
    if (err.code === "permission-denied" || err.message.toLowerCase().includes("permission")) {
      alert(`Firestore access denied on '${colName}' collection.\n\nError: ${err.message}\n\nPlease check your Firestore Security Rules to ensure reads/writes are allowed.`);
    } else {
      alert(`Firestore sync error on '${colName}' collection: ${err.message}`);
    }
  };

  // Sync Products
  const unsubProducts = firebaseService.syncProducts((cloudProducts) => {
    state.products = cloudProducts;
    recalculateAllProducts();
    refreshRestockSelectors();
    renderActiveTab();
    updateSyncStatus("online");
  }, (err) => handleSyncError("products", err));
  firebaseUnsubscribes.push(unsubProducts);

  // Sync Masters
  const unsubMasters = firebaseService.syncMasters((cloudMasters) => {
    state.masters = cloudMasters;
    if (activeTab === "release-management") {
      renderReleaseManagement();
    }
    refreshRestockSelectors();
    renderActiveTab();
    updateSyncStatus("online");
  }, (err) => handleSyncError("masters", err));
  firebaseUnsubscribes.push(unsubMasters);

  // Sync Restocks
  const unsubRestocks = firebaseService.syncRestocks((cloudLogs) => {
    state.restockLogs = cloudLogs.filter(rl => !locallyDeletedIds.has(rl.id));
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
    state.transactions = cloudTransactions.filter(tx => !locallyDeletedIds.has(tx.id));
    recalculateAllProducts();
    renderActiveTab();
  }, (err) => handleSyncError("transactions", err));
  firebaseUnsubscribes.push(unsubTransactions);

  // Sync Withdrawals
  const unsubWithdrawals = firebaseService.syncWithdrawals((cloudWithdrawals) => {
    state.withdrawals = cloudWithdrawals.filter(wd => !locallyDeletedIds.has(wd.id));
    recalculateAllProducts();
    renderActiveTab();
  }, (err) => handleSyncError("withdrawals", err));
  firebaseUnsubscribes.push(unsubWithdrawals);

  // Sync Settings
  const unsubSettings = firebaseService.syncSettings((cloudSettings) => {
    if (cloudSettings && cloudSettings.defaultMarkup !== undefined) {
      state.settings = cloudSettings;
    } else {
      // Seed if empty - brand new database!
      console.log("Firestore settings are empty. Bootstrapping database default seed data...");
      try {
        firebaseService.saveSettings(state.settings);
        
        // Bootstrap masters
        window.DEFAULT_ATTAR_MASTERS.forEach(async (m) => {
          await firebaseService.saveMaster(m);
        });

        // Bootstrap profiles
        Object.entries(window.DEFAULT_ATTAR_PROFILES).forEach(async ([name, prof]) => {
          await firebaseService.saveProfile(name, prof);
        });
        
        // Bootstrap restock logs
        window.DEFAULT_RESTOCK_LOGS.forEach(async (log) => {
          await firebaseService.saveRestockLogDirect(log);
        });
        
        // Bootstrap products
        window.DEFAULT_ATTAR_PRODUCTS.forEach(async (p) => {
          await firebaseService.saveProduct(p);
        });
      } catch (e) {
        console.error("Bootstrapping settings failed:", e);
      }
    }
    if (!state.settings.bottleTypes) {
      state.settings.bottleTypes = ["Voyage", "Classic", "Luxury"];
    }
    if (!state.settings.localPasscode) {
      state.settings.localPasscode = "admin123";
    }
    renderBottleTypesSettings();
    refreshRestockSelectors();
    renderStockTable();
    
    const markupInput = document.getElementById("settings-default-markup");
    if (markupInput) {
      markupInput.value = state.settings.defaultMarkup;
    }
  }, (err) => handleSyncError("settings", err));
  firebaseUnsubscribes.push(unsubSettings);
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
function calculateStockMetrics(product) {
  const prevStock = 0; // Enforce restock-only counts (prevStock deprecated)
  const buy = Number(product.buy) || 0;
  const sold = Number(product.sold) || 0;
  const personal = Number(product.personal) || 0;

  const balance = buy;
  const inStock = balance - sold - personal;

  return {
    balance,
    inStock
  };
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
          prod.size === item.size && 
          (prod.bottleType || "Classic").toLowerCase() === (item.bottleType || "Classic").toLowerCase()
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
          
          const markup = Number(state.settings.defaultMarkup) || 40;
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

function renderCategoryBreakdown() {
  const listEl = document.getElementById("dashboard-categories-list");
  listEl.innerHTML = "";

  const breakdown = {};
  state.products.forEach(p => {
    // Extract base category (strip parentheses details)
    let cat = p.collection || "Uncategorized";
    if (cat.includes("(")) {
      cat = cat.split("(")[0].trim();
    }
    
    if (!breakdown[cat]) {
      breakdown[cat] = { count: 0, stock: 0 };
    }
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
  const categoryFilters = ["table-category-filter"];
  const categories = new Set();
  
  state.products.forEach(p => {
    if (p.collection) {
      // Normalize category (e.g. Fashion)
      let cat = p.collection;
      if (cat.includes("(")) cat = cat.split("(")[0].trim();
      categories.add(cat);
    }
  });

  categoryFilters.forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    
    // Save current selected value
    const currentVal = el.value;
    
    // Clear and rebuild options
    el.innerHTML = id === "table-category-filter" ? `<option value="all">All Collections</option>` : "";
    
    categories.forEach(cat => {
      const opt = document.createElement("option");
      opt.value = cat;
      opt.innerText = cat;
      el.appendChild(opt);
    });
    
    // Restore value if existed
    if (currentVal && el.querySelector(`option[value="${currentVal}"]`)) {
      el.value = currentVal;
    }
  });
}

function renderStockTable() {
  recalculateAllProducts();
  updateCategoryDropdowns();
  
  const tbody = document.getElementById("stock-table-body");
  tbody.innerHTML = "";

  // Apply filters
  const filtered = state.products.filter(p => {
    // 1. Search text filter (matches Name, Size, or Collection)
    const matchesSearch = p.name.toLowerCase().includes(filters.search) || 
                          p.size.toLowerCase().includes(filters.search) ||
                          (p.collection && p.collection.toLowerCase().includes(filters.search));
    
    // 2. Category filter
    let baseCat = p.collection || "";
    if (baseCat.includes("(")) baseCat = baseCat.split("(")[0].trim();
    const matchesCategory = filters.category === "all" || baseCat === filters.category;

    // 3. Stock status filter
    let matchesStatus = true;
    if (filters.stockStatus === "instock") matchesStatus = p.inStock > 1;
    else if (filters.stockStatus === "lowstock") matchesStatus = p.inStock === 1;
    else if (filters.stockStatus === "outofstock") matchesStatus = p.inStock === 0;

    return matchesSearch && matchesCategory && matchesStatus;
  });

  // Sort by Name, then by size (numerically descending e.g. 12ml, 6ml, 3ml, 2ml)
  filtered.sort((a, b) => {
    if (a.name.localeCompare(b.name) !== 0) {
      return a.name.localeCompare(b.name);
    }
    const valA = parseInt(a.size) || 0;
    const valB = parseInt(b.size) || 0;
    return valB - valA;
  });

  filtered.forEach(p => {
    const tr = document.createElement("tr");
    
    // Setup status row classes
    if (p.inStock === 0) {
      tr.className = "out-of-stock";
    } else if (p.inStock === 1) {
      tr.className = "low-stock";
    }

    // Determine status badge
    let statusBadge = "";
    if (p.inStock === 0) {
      statusBadge = `<span class="badge outofstock">Out of Stock</span>`;
    } else if (p.inStock === 1) {
      statusBadge = `<span class="badge lowstock">Low Stock (1)</span>`;
    } else {
      statusBadge = `<span class="badge instock">${p.inStock} In-stock</span>`;
    }

    const bottleTypeOptions = (state.settings.bottleTypes || ["Voyage", "Classic", "Luxury"])
      .map(t => `<option value="${t}" ${p.bottleType === t ? "selected" : ""}>${t}</option>`)
      .join("");

    tr.innerHTML = `
      <td class="product-name-cell" data-name="${p.name}">${p.name}</td>
      <td><span class="badge badge-collection">${p.collection || "Fashion"}</span></td>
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

    // Hook click event to open reference details
    tr.querySelector(".product-name-cell").addEventListener("click", () => {
      openReferenceModal(p.name);
    });

    tbody.appendChild(tr);
  });

  // Hook log-add-btn event listeners for transaction-driven fields (sold, personal)
  tbody.querySelectorAll(".log-add-btn").forEach(btn => {
    btn.addEventListener("click", (e) => {
      const id = btn.dataset.id;
      const type = btn.dataset.type;
      
      openTransactionModal(id, type);
    });
  });

  // Hook retail price input changes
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

  // Hook discount price input changes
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

  // Hook bottle type select changes
  tbody.querySelectorAll(".bottle-type-select").forEach(select => {
    select.addEventListener("change", (e) => {
      const id = select.dataset.id;
      const newVal = e.target.value;
      const prod = state.products.find(item => item.id === id);
      if (prod) {
        prod.bottleType = newVal;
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
    selectorOptions += `<option value="${v.id}">${v.name} (${v.size} • ${v.bottleType})</option>`;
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
    selectorOptions += `<option value="${v.id}">${v.name} (${v.size} • ${v.bottleType})</option>`;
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
        colLabel.innerText = variant.collection || "General";
        btLabel.innerText = variant.bottleType || "Classic";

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
  const markup = Number(state.settings.defaultMarkup) || 40;

  let subtotalUSD = 0;

  // Parse items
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
    
    items.push({
      variantId: p.id,
      name: p.name,
      size: p.size,
      collection: p.collection,
      bottleType: p.bottleType,
      price: price,
      qty: qty
    });

    // Calculate costPriceMYR
    const discountedUSD = price * (1 - discountPercent / 100);
    const rowCostPriceMYR = Math.round((discountedUSD / exchangeRate) * 100) / 100;

    // Update product
    p.buy = (p.buy || 0) + qty;
    p.costPriceMYR = rowCostPriceMYR; // update with latest purchase cost
    p.unitPriceUSD = price; // update with latest purchase price
    
    const nonDiscountedMYR = exchangeRate > 0 ? (price / exchangeRate) : 0;
    p.retailPriceMYR = Math.round((nonDiscountedMYR * (1 + markup / 100)) * 100) / 100;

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

  // Create Log Entry
  const logEntry = {
    id: `log_${Date.now()}`,
    date: dateVal,
    items: items,
    totalCost: totalUSD, // backward compatibility
    discountPercent: discountPercent,
    exchangeRate: exchangeRate,
    originalTotalUSD: subtotalUSD,
    discountedTotalUSD: totalUSD,
    originalTotalMYR: subtotalMYR,
    discountedTotalMYR: totalMYR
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
      // Rollback
      state.restockLogs = state.restockLogs.filter(rl => rl.id !== logEntry.id);
      localStorage.setItem("attar_restocks", JSON.stringify(state.restockLogs));
      recalculateAllProducts();
      switchTab("stock-sheet");
      return;
    }
  }

  // Reset form
  document.getElementById("restock-form-items").innerHTML = "";
  // Reset Exchange Rate and Discount inputs to default values
  document.getElementById("restock-exchange-rate").value = "0.2042339473";
  document.getElementById("restock-discount-percent").value = "40";
  addRestockItemRow(); // restore one line
  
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
        <div style="font-size: 11px; color: var(--color-text-muted);">${it.collection || 'Fashion'} ${it.bottleType ? `• ${it.bottleType}` : ''}</div>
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
  const collections = [...new Set(state.products.map(p => {
    let cat = p.collection || "";
    if (cat.includes("(")) cat = cat.split("(")[0].trim();
    return cat;
  }).filter(c => c !== ""))].sort();

  let selectorOptions = `<option value="">-- Name --</option>`;
  attarNames.forEach(name => {
    selectorOptions += `<option value="${name}">${name}</option>`;
  });
  selectorOptions += `<option value="__NEW__" style="color: var(--color-gold); font-weight: bold;">+ New...</option>`;

  let colSelectorOptions = `<option value="">-- Collection --</option>`;
  collections.forEach(col => {
    colSelectorOptions += `<option value="${col}">${col}</option>`;
  });
  colSelectorOptions += `<option value="__NEW_COL__" style="color: var(--color-gold); font-weight: bold;">+ New...</option>`;

  const bottleTypes = state.settings.bottleTypes || ["Voyage", "Classic", "Luxury"];
  let bottleSelectorOptions = "";
  bottleTypes.forEach(t => {
    bottleSelectorOptions += `<option value="${t}">${t}</option>`;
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

    const baseCol = (itemData.collection || "").includes("(") ? itemData.collection.split("(")[0].trim() : itemData.collection;
    if (collections.includes(baseCol)) {
      colSelect.value = baseCol;
    } else if (baseCol) {
      colSelect.value = "__NEW_COL__";
      colInput.value = baseCol;
      colInput.style.display = "block";
      colInput.required = true;
    }

    bottleSelect.value = itemData.bottleType || "Classic";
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
    const collection = colSelect.value === "__NEW_COL__" ? colInput.value.trim() : colSelect.value;

    const bottleType = row.querySelector(".edit-row-bottle-select").value;
    const price = Number(row.querySelector(".edit-row-price-input").value) || 0;
    const qty = Number(row.querySelector(".edit-row-qty-input").value) || 0;

    if (!name) {
      alert("Please ensure all item names are specified.");
      return;
    }
    if (!collection) {
      alert("Please ensure all item collections are specified.");
      return;
    }

    subtotalUSD += price * qty;
    items.push({ name, size, collection, bottleType, price, qty });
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

  const uniqueFragranceNames = Object.keys(state.profiles).sort();

  if (uniqueFragranceNames.length === 0) {
    grid.innerHTML = `<div style="text-align:center; color: var(--color-text-muted); width: 100%;">No fragrance reference profiles configured.</div>`;
    return;
  }

  uniqueFragranceNames.forEach(name => {
    const profile = state.profiles[name];
    const card = document.createElement("div");
    card.className = "fragrance-card";

    // Gather sizing variants currently in stock for this product name
    const sizesAvailable = state.products
      .filter(p => p.name.toLowerCase() === name.toLowerCase())
      .map(p => `${p.size} (${p.inStock})`);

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

function openReferenceModal(name) {
  const profile = state.profiles[name];
  if (!profile) return;

  const modal = document.getElementById("notes-modal");
  
  // Set headers and datasets
  document.getElementById("notes-modal-title").innerText = name;
  document.getElementById("profile-edit-btn").dataset.name = name;
  document.getElementById("profile-cancel-btn").dataset.name = name;
  document.getElementById("profile-save-btn").dataset.name = name;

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

function openProfileEditor(name) {
  const profile = state.profiles[name];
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
  const name = document.getElementById("profile-save-btn").dataset.name;
  if (!name || !state.profiles[name]) return;

  const familyVal = document.getElementById("edit-profile-family").value.trim();
  const descVal = document.getElementById("edit-profile-desc").value.trim();
  
  // Parse comma separated values
  const parseNotes = (str) => str.split(",").map(n => n.trim()).filter(n => n !== "");

  const topVal = parseNotes(document.getElementById("edit-profile-top").value);
  const heartVal = parseNotes(document.getElementById("edit-profile-heart").value);
  const baseVal = parseNotes(document.getElementById("edit-profile-base").value);
  
  const longevityVal = document.getElementById("edit-profile-longevity").value;
  const projectionVal = document.getElementById("edit-profile-projection").value;
  const seasonVal = document.getElementById("edit-profile-season").value.trim();

  // Update profile with uploaded images
  const updatedProfile = {
    family: familyVal,
    description: descVal,
    top: topVal,
    heart: heartVal,
    base: baseVal,
    longevity: longevityVal,
    projection: projectionVal,
    season: seasonVal,
    images: editedImages
  };

  state.profiles[name] = updatedProfile;

  if (firebaseService.active) {
    try {
      await firebaseService.saveProfile(name, updatedProfile);
    } catch (e) {
      console.error("Failed to sync profile to cloud:", e);
      alert("Could not sync profile to Firebase. Local UI is updated but might revert on load.");
    }
  } else {
    localStorage.setItem("attar_profiles", JSON.stringify(state.profiles));
  }

  toggleProfileViewEdit(false);
  openReferenceModal(name);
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

  // Default retail markup change handler
  const markupInput = document.getElementById("settings-default-markup");
  if (markupInput) {
    markupInput.addEventListener("change", async (e) => {
      const markupVal = Number(e.target.value) || 0;
      state.settings.defaultMarkup = markupVal;
      
      // Update all product retail prices to match the new markup
      state.products.forEach(p => {
        p.retailPriceMYR = Math.round((p.costPriceMYR * (1 + markupVal / 100)) * 100) / 100;
      });
      
      if (firebaseService.active) {
        try {
          await firebaseService.saveSettings(state.settings);
          // Sync updated products to Firestore
          for (const p of state.products) {
            await firebaseService.saveProduct(p);
          }
        } catch (err) {
          console.error("Failed to save default markup to Firestore:", err);
        }
      } else {
        localStorage.setItem("attar_settings", JSON.stringify(state.settings));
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
  if (passcode === state.settings.localPasscode) {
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
  state.settings.localPasscode = newPasscode;
  
  if (firebaseService.active) {
    try {
      await firebaseService.saveSettings(state.settings);
    } catch (err) {
      console.error("Failed to save passcode setting to Firestore:", err);
    }
  } else {
    localStorage.setItem("attar_settings", JSON.stringify(state.settings));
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
    products: state.products,
    restockLogs: state.restockLogs,
    profiles: state.profiles,
    settings: state.settings,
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
      if (data && data.products && data.profiles) {
        if (confirm("Importing backup will replace all current data. Proceed?")) {
          
          if (firebaseService.active) {
            // Upload entire backup to Cloud Firestore
            alert("Uploading backup data to cloud Firestore. This might take a few moments...");
            for (const p of data.products) {
              await firebaseService.saveProduct(p);
            }
            for (const [name, prof] of Object.entries(data.profiles)) {
              await firebaseService.saveProfile(name, prof);
            }
            if (data.settings) {
              await firebaseService.saveSettings(data.settings);
            }
            if (data.restockLogs) {
              for (const log of data.restockLogs) {
                await firebaseService.saveRestockLogDirect(log);
              }
            }
            alert("Backup uploaded to Firebase successfully!");
          } else {
            // Update local storage
            state.products = data.products;
            state.profiles = data.profiles;
            state.restockLogs = data.restockLogs || [];
            
            localStorage.setItem("attar_products", JSON.stringify(state.products));
            localStorage.setItem("attar_profiles", JSON.stringify(state.profiles));
            localStorage.setItem("attar_restocks", JSON.stringify(state.restockLogs));
            if (data.settings) {
              state.settings = data.settings;
              localStorage.setItem("attar_settings", JSON.stringify(state.settings));
              const markupInput = document.getElementById("settings-default-markup");
              if (markupInput) {
                markupInput.value = state.settings.defaultMarkup;
              }
            }
            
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
    localStorage.removeItem("firebase_config");
    localStorage.removeItem("attar_masters");
    localStorage.removeItem("attar_products");
    localStorage.removeItem("attar_profiles");
    localStorage.removeItem("attar_restocks");
    localStorage.removeItem("attar_transactions");
    localStorage.removeItem("attar_withdrawals");
    localStorage.removeItem("attar_settings");
    
    // Clear forms inputs
    document.getElementById("fb-apikey").value = "";
    document.getElementById("fb-authdomain").value = "";
    document.getElementById("fb-projectid").value = "";
    document.getElementById("fb-storagebucket").value = "";
    document.getElementById("fb-messagingsenderid").value = "";
    document.getElementById("fb-appid").value = "";

    state.masters = [];
    state.transactions = [];
    state.withdrawals = [];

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
  document.getElementById("tx-product-display").innerText = `${name} (${size} • ${product.bottleType})`;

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
      (it.name.toLowerCase() === name.toLowerCase() && it.size === size && (it.bottleType || "Classic").toLowerCase() === (product.bottleType || "Classic").toLowerCase())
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

  const logId = `${type === "sale" ? "tx" : "wd"}_${Date.now()}`;
  const logEntry = {
    id: logId,
    variantId: variantId,
    date: dateVal,
    name: name,
    size: size,
    collection: product.collection || "Fashion",
    qty: qty,
    restockLogId: restockLogId,
    notes: notes || (type === "sale" ? "Customer sale" : "Personal use")
  };

  if (type === "sale") {
    // Save locally first (optimistic UI)
    state.transactions.unshift(logEntry);
    localStorage.setItem("attar_transactions", JSON.stringify(state.transactions));
    
    if (firebaseService.active) {
      try {
        await firebaseService.saveTransaction(logEntry);
      } catch (err) {
        console.error("Cloud logging failed:", err);
        alert("Failed to log transaction to cloud: " + err.message);
        // Rollback
        state.transactions = state.transactions.filter(tx => tx.id !== logId);
        localStorage.setItem("attar_transactions", JSON.stringify(state.transactions));
        recalculateAllProducts();
        renderActiveTab();
        return;
      }
    }
  } else {
    // Save locally first (optimistic UI)
    state.withdrawals.unshift(logEntry);
    localStorage.setItem("attar_withdrawals", JSON.stringify(state.withdrawals));
    
    if (firebaseService.active) {
      try {
        await firebaseService.saveWithdrawal(logEntry);
      } catch (err) {
        console.error("Cloud logging failed:", err);
        alert("Failed to log withdrawal to cloud: " + err.message);
        // Rollback
        state.withdrawals = state.withdrawals.filter(wd => wd.id !== logId);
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
              await firebaseService.deleteProduct({ name: it.name, size: it.size });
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

// --- Bottle Types Management Helpers ---
function renderBottleTypesSettings() {
  const container = document.getElementById("settings-bottle-types-container");
  if (!container) return;
  container.innerHTML = "";

  const types = state.settings.bottleTypes || ["Voyage", "Classic", "Luxury"];
  types.forEach(type => {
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
      <span>${type}</span>
      <button class="delete-type-btn" data-type="${type}" style="background: none; border: none; color: var(--color-outofstock-text); cursor: pointer; font-weight: bold; font-size: 13px; padding: 0; line-height: 1;">×</button>
    `;

    chip.querySelector(".delete-type-btn").addEventListener("click", () => {
      removeBottleType(type);
    });

    container.appendChild(chip);
  });
}

async function removeBottleType(type) {
  const currentTypes = state.settings.bottleTypes || ["Voyage", "Classic", "Luxury"];
  if (currentTypes.length <= 1) {
    alert("You must keep at least one bottle type.");
    return;
  }
  
  if (confirm(`Are you sure you want to delete the bottle type '${type}'? (Existing products with this type will keep it until edited).`)) {
    state.settings.bottleTypes = currentTypes.filter(t => t !== type);
    
    if (firebaseService.active) {
      try {
        await firebaseService.saveSettings(state.settings);
      } catch (err) {
        console.error("Failed to save settings:", err);
      }
    } else {
      localStorage.setItem("attar_settings", JSON.stringify(state.settings));
      renderBottleTypesSettings();
      refreshRestockSelectors();
      renderStockTable();
    }
  }
}

async function addBottleType() {
  const input = document.getElementById("settings-new-bottle-type");
  if (!input) return;
  const val = input.value.trim();
  if (!val) return;
  
  const currentTypes = state.settings.bottleTypes || ["Voyage", "Classic", "Luxury"];
  if (currentTypes.map(t => t.toLowerCase()).includes(val.toLowerCase())) {
    alert(`Bottle type '${val}' already exists.`);
    return;
  }
  
  state.settings.bottleTypes = [...currentTypes, val];
  input.value = "";
  
  if (firebaseService.active) {
    try {
      await firebaseService.saveSettings(state.settings);
    } catch (err) {
      console.error("Failed to save settings:", err);
    }
  } else {
    localStorage.setItem("attar_settings", JSON.stringify(state.settings));
    renderBottleTypesSettings();
    refreshRestockSelectors();
    renderStockTable();
  }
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
  // Populate Collection Dropdown for Master Builder
  const masterColSelector = document.getElementById("master-collection-selector");
  if (masterColSelector) {
    const collections = [...new Set(state.masters.map(m => m.collection).filter(Boolean))].sort();
    let opts = `<option value="">-- Choose Collection --</option>`;
    collections.forEach(c => {
      opts += `<option value="${c}">${c}</option>`;
    });
    opts += `<option value="__NEW_COL__" style="color: var(--color-gold); font-weight: bold;">+ New Collection...</option>`;
    masterColSelector.innerHTML = opts;
  }

  // Populate Base Attar selector for Variant Builder
  const variantMasterSelect = document.getElementById("variant-master-select");
  if (variantMasterSelect) {
    const currentVal = variantMasterSelect.value;
    let opts = `<option value="">-- Choose Base Attar --</option>`;
    state.masters.forEach(m => {
      opts += `<option value="${m.id}">${m.name} (${m.collection})</option>`;
    });
    variantMasterSelect.innerHTML = opts;
    if (currentVal && state.masters.find(m => m.id === currentVal)) {
      variantMasterSelect.value = currentVal;
      renderSelectedMasterDetails(currentVal);
    }
  }

  // Populate Bottle Type selector
  const variantBottleSelector = document.getElementById("variant-bottle-selector");
  if (variantBottleSelector) {
    const types = state.settings.bottleTypes || ["Voyage", "Classic", "Luxury"];
    let opts = "";
    types.forEach(t => {
      opts += `<option value="${t}">${t}</option>`;
    });
    variantBottleSelector.innerHTML = opts;
  }
}

function renderSelectedMasterDetails(masterId) {
  const master = state.masters.find(m => m.id === masterId);
  if (!master) return;

  document.getElementById("selected-master-col").innerText = master.collection;
  
  const profile = state.profiles[master.name];
  const notesEl = document.getElementById("selected-master-notes");
  if (profile) {
    notesEl.innerText = `${profile.family || 'No Family'} | Longevity: ${profile.longevity || 'N/A'} | Projection: ${profile.projection || 'N/A'}`;
  } else {
    notesEl.innerText = "No olfactory profile configured yet.";
  }

  // Populate existing variants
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
      <td><span class="badge badge-collection">${v.bottleType}</span></td>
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
  
  let collection = colSelector.value === "__NEW_COL__" ? colInput.value.trim() : colSelector.value;
  if (!name || !collection) {
    alert("Please fill in Name and Collection.");
    return;
  }

  // Check duplicate master name
  if (state.masters.find(m => m.name.toLowerCase() === name.toLowerCase())) {
    alert(`A master attar with the name "${name}" already exists.`);
    return;
  }

  const masterId = `master_${Date.now()}`;
  const newMaster = { id: masterId, name, collection };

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
    family,
    top,
    heart,
    base,
    longevity,
    projection,
    season,
    description,
    images: []
  };

  // Save state
  state.masters.push(newMaster);
  state.profiles[name] = newProfile;

  localStorage.setItem("attar_masters", JSON.stringify(state.masters));
  localStorage.setItem("attar_profiles", JSON.stringify(state.profiles));

  if (firebaseService.active) {
    try {
      await firebaseService.saveMaster(newMaster);
      await firebaseService.saveProfile(name, newProfile);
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
  
  const bottleType = document.getElementById("variant-bottle-selector").value;

  if (!size || !bottleType) {
    alert("Please fill in size and bottle type.");
    return;
  }

  // Check duplicate variant
  const existing = state.products.find(p => p.masterId === masterId && p.size.toLowerCase() === size.toLowerCase() && p.bottleType === bottleType);
  if (existing) {
    alert(`A variant for "${master.name}" with size ${size} and bottle type "${bottleType}" already exists.`);
    return;
  }

  const variantId = `variant_${master.name.toLowerCase().replace(/\s+/g, "_")}_${size.toLowerCase()}_${bottleType.toLowerCase()}_${Date.now()}`;
  
  const newVariant = {
    id: variantId,
    masterId: masterId,
    name: master.name,
    size: size,
    collection: master.collection,
    bottleType: bottleType,
    prevStock: 0,
    buy: 0,
    sold: 0,
    personal: 0,
    costPriceMYR: 0,
    unitPriceUSD: 0,
    retailPriceMYR: 0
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

  // Reset form inputs except master select
  document.getElementById("variant-size-selector").value = "3ml";
  sizeInput.style.display = "none";
  sizeInput.value = "";

  alert(`Variant SKU created successfully!`);
  renderSelectedMasterDetails(masterId);
}

async function deleteVariant(variantId) {
  const variant = state.products.find(p => p.id === variantId);
  if (!variant) return;

  if (confirm(`Are you sure you want to delete the variant "${variant.name} (${variant.size} • ${variant.bottleType})"?`)) {
    // Check if it has transactions
    const hasTxs = (state.transactions || []).some(t => t.name.toLowerCase() === variant.name.toLowerCase() && t.size === variant.size);
    const hasWds = (state.withdrawals || []).some(w => w.name.toLowerCase() === variant.name.toLowerCase() && w.size === variant.size);
    const hasRestocks = (state.restockLogs || []).some(r => (r.items || []).some(it => it.name.toLowerCase() === variant.name.toLowerCase() && it.size === variant.size));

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
