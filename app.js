// Application Core Logic (app.js)
// Handles state management, UI rendering, calculations, events, and Firebase integration.

import "./data.js";
import firebaseService from "./firebase-config.js";

// --- Global Application State ---
let state = {
  products: [],
  restockLogs: [],
  profiles: {},
  transactions: [],
  withdrawals: [],
  settings: { defaultMarkup: 40 }
};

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

// --- Init Application ---
document.addEventListener("DOMContentLoaded", () => {
  initTabs();
  initFilters();
  initRestockForm();
  initReferenceModal();
  initTransactionModal();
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
  if (localStorage.getItem("attar_reseeded_v4") !== "true") {
    console.log("Reseed database to Version 4 (with local images)...");
    localStorage.removeItem("attar_products");
    localStorage.removeItem("attar_profiles");
    localStorage.removeItem("attar_restocks");
    localStorage.removeItem("attar_transactions");
    localStorage.removeItem("attar_withdrawals");
    localStorage.setItem("attar_reseeded_v4", "true");
  }

  if (firebaseService.active) {
    setupFirebaseSync();
  } else {
    loadLocalData();
  }
}

function loadLocalData() {
  console.log("Loading data from local storage...");
  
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
    state.restockLogs = [];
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
    state.settings = { defaultMarkup: 40 };
    localStorage.setItem("attar_settings", JSON.stringify(state.settings));
  }
  const markupInput = document.getElementById("settings-default-markup");
  if (markupInput) {
    markupInput.value = state.settings.defaultMarkup;
  }

  // Initial UI Render
  recalculateAllProducts();
  updateSyncStatus("offline");
  refreshRestockSelectors();
  switchTab(activeTab);
}

function setupFirebaseSync() {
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
    if (cloudProducts.length > 0) {
      state.products = cloudProducts;
    } else {
      // Empty Firestore db, let's write local seed data to cloud
      console.log("Firestore products list is empty, seeding database...");
      window.DEFAULT_ATTAR_PRODUCTS.forEach(async (p) => {
        try {
          await firebaseService.saveProduct(p);
        } catch (e) {
          console.error("Seeding product failed:", e);
        }
      });
      state.products = [...window.DEFAULT_ATTAR_PRODUCTS];
    }
    recalculateAllProducts();
    refreshRestockSelectors();
    renderActiveTab();
  }, (err) => handleSyncError("products", err));
  firebaseUnsubscribes.push(unsubProducts);

  // Sync Restocks
  const unsubRestocks = firebaseService.syncRestocks((cloudLogs) => {
    state.restockLogs = cloudLogs;
    renderActiveTab();
  }, (err) => handleSyncError("restocks", err));
  firebaseUnsubscribes.push(unsubRestocks);

  // Sync Profiles
  const unsubProfiles = firebaseService.syncProfiles((cloudProfiles) => {
    if (Object.keys(cloudProfiles).length > 0) {
      state.profiles = cloudProfiles;
    } else {
      // Firestore profiles list is empty, seed
      console.log("Firestore profiles are empty, seeding...");
      Object.entries(window.DEFAULT_ATTAR_PROFILES).forEach(async ([name, prof]) => {
        try {
          await firebaseService.saveProfile(name, prof);
        } catch (e) {
          console.error("Seeding profile failed:", e);
        }
      });
      state.profiles = { ...window.DEFAULT_ATTAR_PROFILES };
    }
    renderActiveTab();
  }, (err) => handleSyncError("profiles", err));
  firebaseUnsubscribes.push(unsubProfiles);

  // Sync Transactions
  const unsubTransactions = firebaseService.syncTransactions((cloudTransactions) => {
    if (cloudTransactions.length > 0) {
      state.transactions = cloudTransactions;
    } else {
      console.log("Firestore transactions list is empty, seeding from state...");
      state.transactions.forEach(async (tx) => {
        try {
          await firebaseService.saveTransaction(tx);
        } catch (e) {
          console.error("Seeding transaction failed:", e);
        }
      });
    }
    recalculateAllProducts();
    renderActiveTab();
  }, (err) => handleSyncError("transactions", err));
  firebaseUnsubscribes.push(unsubTransactions);

  // Sync Withdrawals
  const unsubWithdrawals = firebaseService.syncWithdrawals((cloudWithdrawals) => {
    if (cloudWithdrawals.length > 0) {
      state.withdrawals = cloudWithdrawals;
    } else {
      console.log("Firestore withdrawals list is empty, seeding from state...");
      state.withdrawals.forEach(async (wd) => {
        try {
          await firebaseService.saveWithdrawal(wd);
        } catch (e) {
          console.error("Seeding withdrawal failed:", e);
        }
      });
    }
    recalculateAllProducts();
    renderActiveTab();
  }, (err) => handleSyncError("withdrawals", err));
  firebaseUnsubscribes.push(unsubWithdrawals);

  // Sync Settings
  const unsubSettings = firebaseService.syncSettings((cloudSettings) => {
    if (cloudSettings && cloudSettings.defaultMarkup !== undefined) {
      state.settings = cloudSettings;
    } else {
      // Seed if empty
      try {
        firebaseService.saveSettings(state.settings);
      } catch (e) {
        console.error("Seeding settings failed:", e);
      }
    }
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
  const prevStock = Number(product.prevStock) || 0;
  const buy = Number(product.buy) || 0;
  const sold = Number(product.sold) || 0;
  const personal = Number(product.personal) || 0;

  const balance = prevStock + buy;
  const inStock = balance - sold - personal;

  return {
    balance,
    inStock
  };
}

function recalculateAllProducts() {
  state.products.forEach(p => {
    // Aggregation of sold counts from state.transactions logs
    const productSales = (state.transactions || [])
      .filter(tx => tx.name.toLowerCase() === p.name.toLowerCase() && tx.size === p.size)
      .reduce((sum, tx) => sum + (Number(tx.qty) || 0), 0);
    p.sold = productSales;

    // Aggregation of personal counts from state.withdrawals logs
    const productPersonal = (state.withdrawals || [])
      .filter(wd => wd.name.toLowerCase() === p.name.toLowerCase() && wd.size === p.size)
      .reduce((sum, wd) => sum + (Number(wd.qty) || 0), 0);
    p.personal = productPersonal;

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

    tr.innerHTML = `
      <td class="product-name-cell" data-name="${p.name}">${p.name}</td>
      <td><span class="badge badge-collection">${p.collection || "Fashion"}</span></td>
      <td style="text-align: center; font-weight: 600; color: var(--color-gold);">${p.size}</td>
      <td class="col-num">
        <div class="number-adjuster">
          <button class="adjust-btn dec" data-id="${p.id || ''}" data-name="${p.name}" data-size="${p.size}" data-field="prevStock">-</button>
          <span>${p.prevStock || 0}</span>
          <button class="adjust-btn inc" data-id="${p.id || ''}" data-name="${p.name}" data-size="${p.size}" data-field="prevStock">+</button>
        </div>
      </td>
      <td class="col-num">
        <div class="number-adjuster">
          <button class="adjust-btn dec" data-id="${p.id || ''}" data-name="${p.name}" data-size="${p.size}" data-field="buy">-</button>
          <span>${p.buy || 0}</span>
          <button class="adjust-btn inc" data-id="${p.id || ''}" data-name="${p.name}" data-size="${p.size}" data-field="buy">+</button>
        </div>
      </td>
      <td class="col-num" style="font-weight:600; color:#3b82f6;">${p.balance || 0}</td>
      <td class="col-num">
        <div class="number-adjuster log-driven">
          <span style="font-weight: 500;">${p.sold || 0}</span>
          <button class="log-add-btn" data-name="${p.name}" data-size="${p.size}" data-type="sale" title="Log Sale Transaction">+</button>
        </div>
      </td>
      <td class="col-num">
        <div class="number-adjuster log-driven">
          <span style="font-weight: 500;">${p.personal || 0}</span>
          <button class="log-add-btn" data-name="${p.name}" data-size="${p.size}" data-type="personal" title="Log Personal Withdrawal">+</button>
        </div>
      </td>
      <td class="col-in-stock" style="text-align:center;">${statusBadge}</td>
      <td class="col-num" style="color: var(--color-text-normal); font-family: monospace; text-align: right;">RM${(p.costPriceMYR || 0).toFixed(2)}</td>
      <td class="col-num" style="text-align: center;">
        <input type="number" class="grid-input retail-price-input" data-name="${p.name}" data-size="${p.size}" value="${(p.retailPriceMYR || 0).toFixed(2)}" step="0.01" min="0" style="width: 80px; text-align: right; background: transparent; border: 1px solid rgba(255,255,255,0.1); border-radius: 4px; color: var(--color-text-bright); padding: 2px 5px; font-family: monospace;">
      </td>
      <td class="col-num" style="text-align: center;">
        <input type="number" class="grid-input discount-price-input" data-name="${p.name}" data-size="${p.size}" value="${p.discountPriceMYR !== undefined && p.discountPriceMYR !== null ? Number(p.discountPriceMYR).toFixed(2) : ''}" placeholder="None" step="0.01" min="0" style="width: 80px; text-align: right; background: transparent; border: 1px solid rgba(255,255,255,0.1); border-radius: 4px; color: var(--color-text-bright); padding: 2px 5px; font-family: monospace;">
      </td>
    `;

    // Hook click event to open reference details
    tr.querySelector(".product-name-cell").addEventListener("click", () => {
      openReferenceModal(p.name);
    });

    tbody.appendChild(tr);
  });

  // Hook adjust button event listeners
  tbody.querySelectorAll(".adjust-btn").forEach(btn => {
    btn.addEventListener("click", (e) => {
      const name = btn.dataset.name;
      const size = btn.dataset.size;
      const field = btn.dataset.field;
      const isInc = btn.classList.contains("inc");
      
      adjustStockInline(name, size, field, isInc);
    });
  });

  // Hook log-add-btn event listeners for transaction-driven fields (sold, personal)
  tbody.querySelectorAll(".log-add-btn").forEach(btn => {
    btn.addEventListener("click", (e) => {
      const name = btn.dataset.name;
      const size = btn.dataset.size;
      const type = btn.dataset.type;
      
      openTransactionModal(name, size, type);
    });
  });

  // Hook retail price input changes
  tbody.querySelectorAll(".retail-price-input").forEach(input => {
    input.addEventListener("change", (e) => {
      const name = input.dataset.name;
      const size = input.dataset.size;
      const newVal = parseFloat(e.target.value) || 0;
      const prod = state.products.find(item => item.name === name && item.size === size);
      if (prod) {
        prod.retailPriceMYR = newVal;
        saveProductState(prod);
      }
    });
  });

  // Hook discount price input changes
  tbody.querySelectorAll(".discount-price-input").forEach(input => {
    input.addEventListener("change", (e) => {
      const name = input.dataset.name;
      const size = input.dataset.size;
      const valStr = input.value.trim();
      const newVal = valStr === "" ? null : parseFloat(valStr);
      const prod = state.products.find(item => item.name === name && item.size === size);
      if (prod) {
        prod.discountPriceMYR = newVal;
        saveProductState(prod);
      }
    });
  });
}

function adjustStockInline(name, size, field, isInc) {
  const p = state.products.find(prod => prod.name === name && prod.size === size);
  if (!p) return;

  const currentVal = Number(p[field]) || 0;
  let newVal = isInc ? currentVal + 1 : currentVal - 1;
  if (newVal < 0) newVal = 0; // prevent negative stock counts

  p[field] = newVal;
  saveProductState(p);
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
  const selectors = document.querySelectorAll(".restock-item-selector");
  const attarNames = [...new Set((state.products || []).map(p => p.name))].sort();
  let selectorOptions = `<option value="">-- Select Attar --</option>`;
  attarNames.forEach(name => {
    selectorOptions += `<option value="${name}">${name}</option>`;
  });
  selectorOptions += `<option value="__NEW__" style="color: var(--color-gold); font-weight: bold;">+ New Released Attar...</option>`;

  selectors.forEach(sel => {
    const currentVal = sel.value;
    sel.innerHTML = selectorOptions;
    if (currentVal && attarNames.includes(currentVal)) {
      sel.value = currentVal;
    } else if (currentVal === "__NEW__") {
      sel.value = "__NEW__";
    } else {
      sel.value = "";
    }
  });

  const colSelectors = document.querySelectorAll(".restock-item-collection-selector");
  const collections = [...new Set((state.products || []).map(p => {
    let cat = p.collection || "";
    if (cat.includes("(")) cat = cat.split("(")[0].trim();
    return cat;
  }).filter(c => c !== ""))].sort();

  let colSelectorOptions = `<option value="">-- Select Collection --</option>`;
  collections.forEach(col => {
    colSelectorOptions += `<option value="${col}">${col}</option>`;
  });
  colSelectorOptions += `<option value="__NEW_COL__" style="color: var(--color-gold); font-weight: bold;">+ New Collection...</option>`;

  colSelectors.forEach(colSel => {
    const currentVal = colSel.value;
    colSel.innerHTML = colSelectorOptions;
    if (currentVal && collections.includes(currentVal)) {
      colSel.value = currentVal;
    } else if (currentVal === "__NEW_COL__") {
      colSel.value = "__NEW_COL__";
    } else {
      colSel.value = "";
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

  // Unique Attar names currently in the database
  const attarNames = [...new Set(state.products.map(p => p.name))].sort();

  // Unique collections currently in the database
  const collections = [...new Set(state.products.map(p => {
    let cat = p.collection || "";
    if (cat.includes("(")) cat = cat.split("(")[0].trim();
    return cat;
  }).filter(c => c !== ""))].sort();

  // Create option elements for selectors
  let selectorOptions = `<option value="">-- Select Attar --</option>`;
  attarNames.forEach(name => {
    selectorOptions += `<option value="${name}">${name}</option>`;
  });
  selectorOptions += `<option value="__NEW__" style="color: var(--color-gold); font-weight: bold;">+ New Released Attar...</option>`;

  let colSelectorOptions = `<option value="">-- Select Collection --</option>`;
  collections.forEach(col => {
    colSelectorOptions += `<option value="${col}">${col}</option>`;
  });
  colSelectorOptions += `<option value="__NEW_COL__" style="color: var(--color-gold); font-weight: bold;">+ New Collection...</option>`;

  tr.innerHTML = `
    <td>
      <!-- Dropdown for existing items -->
      <select class="filter-select restock-item-selector" style="width: 100%; border-radius: 8px;" required>
        ${selectorOptions}
      </select>
      <!-- Free text input for new releases (hidden by default) -->
      <input type="text" class="form-input restock-item-name-input" placeholder="Enter New Attar Name" style="display: none; margin-top: 6px;">
    </td>
    <td>
      <select class="filter-select restock-item-size" style="width: 100%; border-radius: 8px;" required>
        <option value="2ml">2ml</option>
        <option value="3ml">3ml</option>
        <option value="6ml">6ml</option>
        <option value="12ml">12ml</option>
      </select>
    </td>
    <td>
      <!-- Dropdown for existing collections -->
      <select class="filter-select restock-item-collection-selector" style="width: 100%; border-radius: 8px;" required>
        ${colSelectorOptions}
      </select>
      <!-- Free text input for new collections (hidden by default) -->
      <input type="text" class="form-input restock-item-collection-input" placeholder="Enter New Collection Name" style="display: none; margin-top: 6px;">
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

  const selector = tr.querySelector(".restock-item-selector");
  const nameInput = tr.querySelector(".restock-item-name-input");
  const colSelector = tr.querySelector(".restock-item-collection-selector");
  const colInput = tr.querySelector(".restock-item-collection-input");
  const priceInput = tr.querySelector(".restock-item-price");
  const qtyInput = tr.querySelector(".restock-item-qty");

  selector.addEventListener("change", (e) => {
    const val = e.target.value;
    if (val === "__NEW__") {
      nameInput.style.display = "block";
      nameInput.required = true;
      nameInput.focus();
      
      colSelector.value = "";
      colSelector.disabled = false;
      colInput.style.display = "none";
      colInput.required = false;
      colInput.value = "";
      priceInput.value = "";
    } else {
      nameInput.style.display = "none";
      nameInput.required = false;
      nameInput.value = "";
      
      if (val !== "") {
        const existing = state.products.find(p => p.name.toLowerCase() === val.toLowerCase());
        if (existing) {
          let baseCol = existing.collection || "Fashion";
          if (baseCol.includes("(")) baseCol = baseCol.split("(")[0].trim();
          
          colSelector.value = baseCol;
          colSelector.disabled = true; // Lock collection for existing attars
          colInput.style.display = "none";
          colInput.required = false;
          colInput.value = "";
          
          // Reconstruct original USD price from costPriceMYR
          let defaultUSD = 0;
          if (existing.costPriceMYR) {
            const currentRate = Number(document.getElementById("restock-exchange-rate").value) || 0.2042339473;
            const currentDiscount = Number(document.getElementById("restock-discount-percent").value) || 40;
            const discountFactor = (1 - currentDiscount / 100);
            if (discountFactor > 0 && currentRate > 0) {
              defaultUSD = (existing.costPriceMYR * currentRate) / discountFactor;
              defaultUSD = Math.round(defaultUSD * 100) / 100;
            }
          }
          priceInput.value = defaultUSD || "";
        }
      } else {
        colSelector.value = "";
        colSelector.disabled = false;
        colInput.style.display = "none";
        colInput.required = false;
        colInput.value = "";
        priceInput.value = "";
      }
    }
    updateRowMYR(tr);
    calculateRestockFormTotals();
  });

  colSelector.addEventListener("change", (e) => {
    const val = e.target.value;
    if (val === "__NEW_COL__") {
      colInput.style.display = "block";
      colInput.required = true;
      colInput.focus();
    } else {
      colInput.style.display = "none";
      colInput.required = false;
      colInput.value = "";
    }
  });

  // Event listeners on inputs to update MYR price and live summary totals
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
  const newProfilesToSync = {};

  const discountPercent = Number(document.getElementById("restock-discount-percent").value) || 0;
  const exchangeRate = Number(document.getElementById("restock-exchange-rate").value) || 0.2042339473;
  const markup = Number(state.settings.defaultMarkup) || 40;

  let subtotalUSD = 0;

  // Parse items
  for (const row of rows) {
    const selector = row.querySelector(".restock-item-selector");
    const nameInput = row.querySelector(".restock-item-name-input");
    const colSelector = row.querySelector(".restock-item-collection-selector");
    const colInput = row.querySelector(".restock-item-collection-input");
    
    let name = selector.value === "__NEW__" ? nameInput.value.trim() : selector.value;
    let collection = colSelector.value === "__NEW_COL__" ? colInput.value.trim() : colSelector.value;
    
    if (!name || !collection) {
      alert("Please select or enter a valid Attar Name and Collection Type for each line.");
      return;
    }

    const size = row.querySelector(".restock-item-size").value;
    const price = Number(row.querySelector(".restock-item-price").value) || 0;
    const qty = Number(row.querySelector(".restock-item-qty").value) || 0;

    subtotalUSD += price * qty;
    items.push({ name, size, collection, price, qty });

    // Calculate costPriceMYR
    const discountedUSD = price * (1 - discountPercent / 100);
    const rowCostPriceMYR = Math.round((discountedUSD / exchangeRate) * 100) / 100;

    // Look for matching product in state
    let p = state.products.find(prod => prod.name.toLowerCase() === name.toLowerCase() && prod.size === size);
    
    if (p) {
      // Add quantity to "Buy" column
      p.buy = (p.buy || 0) + qty;
      p.costPriceMYR = rowCostPriceMYR; // update with latest purchase cost
      p.collection = collection; // sync collection label if modified
      if (p.retailPriceMYR === undefined || p.retailPriceMYR === null) {
        p.retailPriceMYR = Math.round((rowCostPriceMYR * (1 + markup / 100)) * 100) / 100;
      }
    } else {
      // Create new variant product
      const rowRetailPriceMYR = Math.round((rowCostPriceMYR * (1 + markup / 100)) * 100) / 100;
      p = {
        name: name,
        size: size,
        collection: collection,
        prevStock: 0,
        buy: qty,
        sold: 0,
        personal: 0,
        costPriceMYR: rowCostPriceMYR,
        retailPriceMYR: rowRetailPriceMYR
      };
      state.products.push(p);
    }
    updatedProductsToSync.push(p);

    // If fragrance profile doesn't exist for this name, seed empty one
    if (!state.profiles[name]) {
      const newProfile = {
        family: "TBD",
        top: [],
        heart: [],
        base: [],
        longevity: "Moderate",
        projection: "Moderate",
        season: "All Seasons",
        description: "New fragrance profile added via restock registry. Edit profile notes in the catalog guide.",
        images: []
      };
      state.profiles[name] = newProfile;
      newProfilesToSync[name] = newProfile;
    }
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

  if (firebaseService.active) {
    try {
      await firebaseService.saveRestockSession(logEntry, updatedProductsToSync, newProfilesToSync);
      console.log("Restock logged in Firebase Firestore successfully.");
    } catch (e) {
      console.error("Cloud restock logging failed:", e);
      alert("Cloud sync failed. Data was not saved. Check connections.");
      return;
    }
  } else {
    // Save locally
    state.restockLogs.unshift(logEntry);
    localStorage.setItem("attar_restocks", JSON.stringify(state.restockLogs));
    localStorage.setItem("attar_products", JSON.stringify(state.products));
    localStorage.setItem("attar_profiles", JSON.stringify(state.profiles));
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

    // Format list items
    const details = log.items.map(it => `
      <li>
        <div>
          <strong style="color: var(--color-text-bright);">${it.name}</strong> 
          <span style="color: var(--color-gold); font-size:11px; margin-left: 5px;">${it.size}</span>
          <div style="font-size: 11px; color: var(--color-text-muted);">${it.collection || 'Fashion'}</div>
        </div>
        <span class="qty">${it.qty} pcs @ $${(it.price || 0).toFixed(2)}</span>
      </li>
    `).join("");

    const discountPercent = log.discountPercent !== undefined ? log.discountPercent : 0;
    const exchangeRate = log.exchangeRate !== undefined ? log.exchangeRate : 0.2042339473;
    const origUSD = log.originalTotalUSD !== undefined ? log.originalTotalUSD : (log.totalCost || 0);
    const discUSD = log.discountedTotalUSD !== undefined ? log.discountedTotalUSD : (log.totalCost || 0);
    const origMYR = log.originalTotalMYR !== undefined ? log.originalTotalMYR : (origUSD / exchangeRate);
    const discMYR = log.discountedTotalMYR !== undefined ? log.discountedTotalMYR : (discUSD / exchangeRate);

    item.innerHTML = `
      <div class="log-header" style="flex-direction: column; align-items: flex-start; gap: 4px;">
        <div style="display: flex; justify-content: space-between; width: 100%; align-items: center; flex-wrap: wrap; gap: 5px;">
          <span class="log-date" style="font-weight: bold; color: var(--color-gold);">📅 Restock Date: ${log.date}</span>
          <span class="log-cost" style="font-weight: bold; color: var(--color-gold);">Total: $${discUSD.toFixed(2)} / RM${discMYR.toFixed(2)}</span>
        </div>
        <div style="font-size: 11px; color: var(--color-text-muted); display: flex; gap: 15px; flex-wrap: wrap; margin-top: 2px;">
          <span>Original: $${origUSD.toFixed(2)} / RM${origMYR.toFixed(2)}</span>
          <span>Discount: ${discountPercent}%</span>
          <span>Rate: ${exchangeRate.toFixed(10)}</span>
        </div>
      </div>
      <ul class="log-details-list" style="margin-top: 10px;">
        ${details}
      </ul>
    `;
    container.appendChild(item);
  });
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
      
      if (firebaseService.active) {
        try {
          await firebaseService.saveSettings(state.settings);
        } catch (err) {
          console.error("Failed to save default markup to Firestore:", err);
        }
      } else {
        localStorage.setItem("attar_settings", JSON.stringify(state.settings));
      }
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
    alert("Firebase initialized successfully! Connecting database sync...");
    setupFirebaseSync();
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
  const connectSection = document.getElementById("firebase-connect-section");
  const disconnectBtn = document.getElementById("firebase-disconnect-btn");

  const adminTabIds = ["dashboard", "stock-sheet", "restock-log", "reference-guide", "settings"];
  const adminNavButtons = adminTabIds.map(id => document.getElementById(`nav-btn-${id}`));

  if (firebaseService.active) {
    disconnectBtn.style.display = "inline-block";
    connectSection.style.display = "none";
    
    if (user) {
      authBoxUnlogged.style.display = "none";
      authBoxLogged.style.display = "flex";
      document.getElementById("logged-user-email").innerText = user.email;
      
      // Show admin nav tabs
      adminNavButtons.forEach(btn => { if (btn) btn.style.display = "inline-block"; });
      
      // Auto transition to dashboard if currently on cloud-sync tab
      if (activeTab === "cloud-sync") {
        switchTab("dashboard");
      }
    } else {
      authBoxUnlogged.style.display = "block";
      authBoxLogged.style.display = "none";
      
      // Hide admin nav tabs
      adminNavButtons.forEach(btn => { if (btn) btn.style.display = "none"; });
      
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
    
    // Show admin nav tabs (Local storage mode has no login restrictions)
    adminNavButtons.forEach(btn => { if (btn) btn.style.display = "inline-block"; });
    
    // Auto transition to dashboard in local mode
    if (activeTab === "cloud-sync") {
      switchTab("dashboard");
    }
  }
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
                // save restock session
                const logId = `log_${new Date(log.date).getTime() || Date.now()}`;
                const ref = doc(firebaseService.db, "restocks", logId);
                await setDoc(ref, log);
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

function openTransactionModal(name, size, type) {
  const modal = document.getElementById("transaction-modal");
  const title = document.getElementById("transaction-modal-title");
  const dateLabel = document.getElementById("tx-date-label");
  const dateInput = document.getElementById("tx-date");
  const submitBtn = document.getElementById("transaction-modal-submit");

  // Store context in hidden inputs
  document.getElementById("tx-product-name").value = name;
  document.getElementById("tx-product-size").value = size;
  document.getElementById("tx-type").value = type;

  // Set product display text
  document.getElementById("tx-product-display").innerText = `${name} (${size})`;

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

  modal.classList.add("active");
}

async function submitTransactionForm(closeCallback) {
  const name = document.getElementById("tx-product-name").value;
  const size = document.getElementById("tx-product-size").value;
  const type = document.getElementById("tx-type").value;
  const dateVal = document.getElementById("tx-date").value;
  const qty = Number(document.getElementById("tx-qty").value) || 1;
  const notes = document.getElementById("tx-notes").value.trim();

  const product = state.products.find(p => p.name === name && p.size === size);
  if (!product) {
    alert("Error: Selected Attar not found in database.");
    return;
  }

  const currentInStock = product.inStock;
  if (qty > currentInStock) {
    if (!confirm(`Warning: Only ${currentInStock} item(s) are currently in stock. Logging this transaction of ${qty} will result in a negative stock count. Proceed?`)) {
      return;
    }
  }

  const logId = `${type === "sale" ? "tx" : "wd"}_${Date.now()}`;
  const logEntry = {
    id: logId,
    date: dateVal,
    name: name,
    size: size,
    collection: product.collection || "Fashion",
    qty: qty,
    notes: notes || (type === "sale" ? "Customer sale" : "Personal use")
  };

  if (type === "sale") {
    if (firebaseService.active) {
      try {
        await firebaseService.saveTransaction(logEntry);
      } catch (err) {
        console.error("Cloud logging failed:", err);
        alert("Failed to log transaction to cloud: " + err.message);
        return;
      }
    } else {
      state.transactions.unshift(logEntry);
      localStorage.setItem("attar_transactions", JSON.stringify(state.transactions));
    }
  } else {
    if (firebaseService.active) {
      try {
        await firebaseService.saveWithdrawal(logEntry);
      } catch (err) {
        console.error("Cloud logging failed:", err);
        alert("Failed to log withdrawal to cloud: " + err.message);
        return;
      }
    } else {
      state.withdrawals.unshift(logEntry);
      localStorage.setItem("attar_withdrawals", JSON.stringify(state.withdrawals));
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

  if (type === "sale") {
    if (firebaseService.active) {
      try {
        await firebaseService.deleteTransaction(id);
      } catch (err) {
        console.error("Failed to delete from cloud:", err);
        alert("Failed to delete transaction from cloud.");
      }
    } else {
      state.transactions = state.transactions.filter(t => t.id !== id);
      localStorage.setItem("attar_transactions", JSON.stringify(state.transactions));
      recalculateAllProducts();
      renderActiveTab();
    }
  } else if (type === "personal") {
    if (firebaseService.active) {
      try {
        await firebaseService.deleteWithdrawal(id);
      } catch (err) {
        console.error("Failed to delete from cloud:", err);
        alert("Failed to delete withdrawal from cloud.");
      }
    } else {
      state.withdrawals = state.withdrawals.filter(w => w.id !== id);
      localStorage.setItem("attar_withdrawals", JSON.stringify(state.withdrawals));
      recalculateAllProducts();
      renderActiveTab();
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
