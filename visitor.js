// Visitor Page Core Logic (visitor.js)
import "./data.js";
import firebaseService from "./firebase-config.js";

// --- Global Application State ---
let state = {
  products: [],
  transactions: [],
  withdrawals: [],
  profiles: {}
};

// UI Filters State
let filters = {
  search: "",
  collection: "all",
  onlyAvailable: false // Toggle between "all" and "instock"
};

// --- Init Application ---
document.addEventListener("DOMContentLoaded", () => {
  initFilters();
  loadData();
});

// --- Data Loading & Syncing ---
function loadData() {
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
    state.products = [...window.DEFAULT_ATTAR_PRODUCTS];
  }

  // Load transactions
  const localTransactions = localStorage.getItem("attar_transactions");
  if (localTransactions) {
    state.transactions = JSON.parse(localTransactions);
  } else {
    state.transactions = [];
  }

  // Load withdrawals
  const localWithdrawals = localStorage.getItem("attar_withdrawals");
  if (localWithdrawals) {
    state.withdrawals = JSON.parse(localWithdrawals);
  } else {
    state.withdrawals = [];
  }

  // Load profiles
  const localProfiles = localStorage.getItem("attar_profiles");
  if (localProfiles) {
    state.profiles = JSON.parse(localProfiles);
  } else {
    state.profiles = { ...window.DEFAULT_ATTAR_PROFILES };
  }

  recalculateAllProducts();
  populateCollectionFilter();
  renderCatalog();
}

function setupFirebaseSync() {
  console.log("Setting up Firebase Firestore listeners for Visitor...");

  // Sync Products
  firebaseService.syncProducts((cloudProducts) => {
    if (cloudProducts.length > 0) {
      state.products = cloudProducts;
    } else {
      state.products = [...window.DEFAULT_ATTAR_PRODUCTS];
    }
    recalculateAllProducts();
    populateCollectionFilter();
    renderCatalog();
  }, (err) => console.error("Firestore sync error (products):", err));

  // Sync Transactions
  firebaseService.syncTransactions((cloudTransactions) => {
    state.transactions = cloudTransactions;
    recalculateAllProducts();
    renderCatalog();
  }, (err) => console.error("Firestore sync error (transactions):", err));

  // Sync Withdrawals
  firebaseService.syncWithdrawals((cloudWithdrawals) => {
    state.withdrawals = cloudWithdrawals;
    recalculateAllProducts();
    renderCatalog();
  }, (err) => console.error("Firestore sync error (withdrawals):", err));

  // Sync Profiles
  firebaseService.syncProfiles((cloudProfiles) => {
    state.profiles = cloudProfiles;
    renderCatalog();
  }, (err) => console.error("Firestore sync error (profiles):", err));
}

// --- Formulas & Calculations ---
function recalculateAllProducts() {
  state.products.forEach(p => {
    // Aggregation of sold counts
    const productSales = (state.transactions || [])
      .filter(tx => tx.name.toLowerCase() === p.name.toLowerCase() && tx.size === p.size)
      .reduce((sum, tx) => sum + (Number(tx.qty) || 0), 0);
    p.sold = productSales;

    // Aggregation of personal counts
    const productPersonal = (state.withdrawals || [])
      .filter(wd => wd.name.toLowerCase() === p.name.toLowerCase() && wd.size === p.size)
      .reduce((sum, wd) => sum + (Number(wd.qty) || 0), 0);
    p.personal = productPersonal;

    const prevStock = Number(p.prevStock) || 0;
    const buy = Number(p.buy) || 0;
    
    p.balance = prevStock + buy;
    p.inStock = p.balance - p.sold - p.personal;
  });
}

// --- Filters & Dropdowns ---
function initFilters() {
  // Search input event
  const searchInput = document.getElementById("visitor-search");
  searchInput.addEventListener("input", (e) => {
    filters.search = e.target.value.toLowerCase().trim();
    renderCatalog();
  });

  // Collection dropdown event
  const collectionFilter = document.getElementById("visitor-collection-filter");
  collectionFilter.addEventListener("change", (e) => {
    filters.collection = e.target.value;
    renderCatalog();
  });

  // Status toggle tabs
  const allBtn = document.getElementById("filter-all");
  const instockBtn = document.getElementById("filter-instock");

  allBtn.addEventListener("click", () => {
    allBtn.classList.add("active");
    instockBtn.classList.remove("active");
    filters.onlyAvailable = false;
    renderCatalog();
  });

  instockBtn.addEventListener("click", () => {
    instockBtn.classList.add("active");
    allBtn.classList.remove("active");
    filters.onlyAvailable = true;
    renderCatalog();
  });
}

function populateCollectionFilter() {
  const select = document.getElementById("visitor-collection-filter");
  const previousValue = select.value;

  // Extract unique collection names
  const collections = [...new Set(state.products.map(p => p.collection).filter(Boolean))];
  
  // Keep the 'All' option, reset other options
  select.innerHTML = '<option value="all">All Collections</option>';
  
  collections.forEach(col => {
    const opt = document.createElement("option");
    opt.value = col;
    opt.innerText = col;
    select.appendChild(opt);
  });

  // Restore selection if it still exists
  if (collections.includes(previousValue)) {
    select.value = previousValue;
  } else {
    select.value = "all";
    filters.collection = "all";
  }
}

// --- Rendering Catalog ---
function renderCatalog() {
  const container = document.getElementById("visitor-catalog-container");
  container.innerHTML = "";

  // Apply filters
  const filtered = state.products.filter(p => {
    // 1. Search Query Match
    const matchSearch = p.name.toLowerCase().includes(filters.search) || 
                        (p.collection && p.collection.toLowerCase().includes(filters.search));
    
    // 2. Collection Dropdown Match
    const matchCollection = filters.collection === "all" || p.collection === filters.collection;

    // 3. Stock Status Match (Available / In stock only)
    const matchStock = !filters.onlyAvailable || p.inStock > 0;

    return matchSearch && matchCollection && matchStock;
  });

  // Render notice if empty
  if (filtered.length === 0) {
    container.innerHTML = `
      <div style="text-align: center; color: var(--color-text-muted); padding: 40px; font-size: 15px;">
        No Attars match your search parameters.
      </div>
    `;
    return;
  }

  // Group by collection type
  const grouped = {};
  filtered.forEach(p => {
    const colName = p.collection || "General Collection";
    if (!grouped[colName]) {
      grouped[colName] = [];
    }
    grouped[colName].push(p);
  });

  // Sort collections alphabetically
  const colNames = Object.keys(grouped).sort();

  colNames.forEach(colName => {
    const section = document.createElement("div");
    section.className = "collection-section";

    const header = document.createElement("h2");
    header.className = "collection-title-header";
    header.innerText = `${colName} Collection`;
    section.appendChild(header);

    const grid = document.createElement("div");
    grid.className = "catalog-grid";

    grouped[colName].forEach(p => {
      const card = document.createElement("div");
      card.className = "product-card";

      // Format badges
      const badgeClass = p.inStock > 0 ? "badge instock" : "badge outofstock";
      const badgeText = p.inStock > 0 ? `In Stock` : "Out of Stock";

      // Get profile details
      const profile = state.profiles[p.name];
      
      // 1. Scent image rendering
      const firstImg = profile && profile.images && profile.images.length > 0 ? profile.images[0] : null;
      const imgHtml = firstImg 
        ? `<img src="${firstImg}" class="product-img" alt="${p.name}">`
        : `<span class="product-no-img">🧪</span>`;

      // 2. Scent profile notes rendering
      let scentProfileHtml = "";
      if (profile) {
        const topNotes = profile.top && profile.top.length ? profile.top.join(", ") : "N/A";
        const heartNotes = profile.heart && profile.heart.length ? profile.heart.join(", ") : "N/A";
        const baseNotes = profile.base && profile.base.length ? profile.base.join(", ") : "N/A";
        scentProfileHtml = `
          <div class="scent-profile-summary">
            <div class="scent-profile-title">Scent Profile</div>
            <div class="scent-notes-line"><span>Top:</span> ${topNotes}</div>
            <div class="scent-notes-line"><span>Heart:</span> ${heartNotes}</div>
            <div class="scent-notes-line"><span>Base:</span> ${baseNotes}</div>
          </div>
        `;
      }

      // 3. Discount Price rendering
      let priceHtml = "";
      const hasDiscount = p.discountPriceMYR !== undefined && p.discountPriceMYR !== null && String(p.discountPriceMYR).trim() !== "";
      if (hasDiscount) {
        priceHtml = `
          <div class="price-container">
            <span class="original-price-strike">RM ${Number(p.retailPriceMYR || 0).toFixed(2)}</span>
            <span class="discount-price-value">RM ${Number(p.discountPriceMYR).toFixed(2)}</span>
          </div>
        `;
      } else {
        priceHtml = `
          <div class="price-container">
            <span class="price-value">RM ${Number(p.retailPriceMYR || 0).toFixed(2)}</span>
          </div>
        `;
      }

      card.innerHTML = `
        <div>
          <div class="product-img-wrapper">
            ${imgHtml}
          </div>
          <div class="product-badge-row">
            <span class="product-size">${p.size} • ${p.bottleType || 'Classic'}</span>
            <span class="${badgeClass}">${badgeText}</span>
          </div>
          <h3 class="product-title">${p.name}</h3>
          ${scentProfileHtml}
        </div>

        <div>
          <div class="metrics-section">
            <div class="metric-row">
              <span class="metric-label">Available</span>
              <span class="metric-value ${p.inStock > 0 ? 'in-stock' : ''}">${p.inStock > 0 ? p.inStock : 0} bottles</span>
            </div>
            <div class="metric-row">
              <span class="metric-label">Sold</span>
              <span class="metric-value sold">${p.sold || 0} bottles</span>
            </div>
          </div>

          <div class="price-row">
            <span class="price-label">Retail Price</span>
            ${priceHtml}
          </div>
        </div>
      `;

      grid.appendChild(card);
    });

    section.appendChild(grid);
    container.appendChild(section);
  });
}
