import{t as e}from"./firebase-config-zgvt7t_p.js";var t={products:[],transactions:[],withdrawals:[],profiles:{}},n={search:``,collection:`all`,onlyAvailable:!1};document.addEventListener(`DOMContentLoaded`,()=>{s(),r()});function r(){e.active?a():i()}function i(){console.log(`Loading data from local storage...`);let e=localStorage.getItem(`attar_products`);e?t.products=JSON.parse(e):t.products=[...window.DEFAULT_ATTAR_PRODUCTS];let n=localStorage.getItem(`attar_transactions`);n?t.transactions=JSON.parse(n):t.transactions=[];let r=localStorage.getItem(`attar_withdrawals`);r?t.withdrawals=JSON.parse(r):t.withdrawals=[];let i=localStorage.getItem(`attar_profiles`);i?t.profiles=JSON.parse(i):t.profiles={...window.DEFAULT_ATTAR_PROFILES},o(),c(),l()}function a(){console.log(`Setting up Firebase Firestore listeners for Visitor...`),e.syncProducts(e=>{e.length>0?t.products=e:t.products=[...window.DEFAULT_ATTAR_PRODUCTS],o(),c(),l()},e=>console.error(`Firestore sync error (products):`,e)),e.syncTransactions(e=>{t.transactions=e,o(),l()},e=>console.error(`Firestore sync error (transactions):`,e)),e.syncWithdrawals(e=>{t.withdrawals=e,o(),l()},e=>console.error(`Firestore sync error (withdrawals):`,e)),e.syncProfiles(e=>{t.profiles=e,l()},e=>console.error(`Firestore sync error (profiles):`,e))}function o(){t.products.forEach(e=>{e.sold=(t.transactions||[]).filter(t=>t.name.toLowerCase()===e.name.toLowerCase()&&t.size===e.size).reduce((e,t)=>e+(Number(t.qty)||0),0),e.personal=(t.withdrawals||[]).filter(t=>t.name.toLowerCase()===e.name.toLowerCase()&&t.size===e.size).reduce((e,t)=>e+(Number(t.qty)||0),0),e.balance=(Number(e.prevStock)||0)+(Number(e.buy)||0),e.inStock=e.balance-e.sold-e.personal})}function s(){document.getElementById(`visitor-search`).addEventListener(`input`,e=>{n.search=e.target.value.toLowerCase().trim(),l()}),document.getElementById(`visitor-collection-filter`).addEventListener(`change`,e=>{n.collection=e.target.value,l()});let e=document.getElementById(`filter-all`),t=document.getElementById(`filter-instock`);e.addEventListener(`click`,()=>{e.classList.add(`active`),t.classList.remove(`active`),n.onlyAvailable=!1,l()}),t.addEventListener(`click`,()=>{t.classList.add(`active`),e.classList.remove(`active`),n.onlyAvailable=!0,l()})}function c(){let e=document.getElementById(`visitor-collection-filter`),r=e.value,i=[...new Set(t.products.map(e=>e.collection).filter(Boolean))];e.innerHTML=`<option value="all">All Collections</option>`,i.forEach(t=>{let n=document.createElement(`option`);n.value=t,n.innerText=t,e.appendChild(n)}),i.includes(r)?e.value=r:(e.value=`all`,n.collection=`all`)}function l(){let e=document.getElementById(`visitor-catalog-container`);e.innerHTML=``;let r=t.products.filter(e=>{let t=e.name.toLowerCase().includes(n.search)||e.collection&&e.collection.toLowerCase().includes(n.search),r=n.collection===`all`||e.collection===n.collection,i=!n.onlyAvailable||e.inStock>0;return t&&r&&i});if(r.length===0){e.innerHTML=`
      <div style="text-align: center; color: var(--color-text-muted); padding: 40px; font-size: 15px;">
        No Attars match your search parameters.
      </div>
    `;return}let i={};r.forEach(e=>{let t=e.collection||`General Collection`;i[t]||(i[t]=[]),i[t].push(e)}),Object.keys(i).sort().forEach(n=>{let r=document.createElement(`div`);r.className=`collection-section`;let a=document.createElement(`h2`);a.className=`collection-title-header`,a.innerText=`${n} Collection`,r.appendChild(a);let o=document.createElement(`div`);o.className=`catalog-grid`,i[n].forEach(e=>{let n=document.createElement(`div`);n.className=`product-card`;let r=e.inStock>0?`badge instock`:`badge outofstock`,i=e.inStock>0?`In Stock`:`Out of Stock`,a=t.profiles[e.name],s=a&&a.images&&a.images.length>0?a.images[0]:null,c=s?`<img src="${s}" class="product-img" alt="${e.name}">`:`<span class="product-no-img">🧪</span>`,l=``;a&&(l=`
          <div class="scent-profile-summary">
            <div class="scent-profile-title">Scent Profile</div>
            <div class="scent-notes-line"><span>Top:</span> ${a.top&&a.top.length?a.top.join(`, `):`N/A`}</div>
            <div class="scent-notes-line"><span>Heart:</span> ${a.heart&&a.heart.length?a.heart.join(`, `):`N/A`}</div>
            <div class="scent-notes-line"><span>Base:</span> ${a.base&&a.base.length?a.base.join(`, `):`N/A`}</div>
          </div>
        `);let u=``;u=e.discountPriceMYR!==void 0&&e.discountPriceMYR!==null&&String(e.discountPriceMYR).trim()!==``?`
          <div class="price-container">
            <span class="original-price-strike">RM ${Number(e.retailPriceMYR||0).toFixed(2)}</span>
            <span class="discount-price-value">RM ${Number(e.discountPriceMYR).toFixed(2)}</span>
          </div>
        `:`
          <div class="price-container">
            <span class="price-value">RM ${Number(e.retailPriceMYR||0).toFixed(2)}</span>
          </div>
        `,n.innerHTML=`
        <div>
          <div class="product-img-wrapper">
            ${c}
          </div>
          <div class="product-badge-row">
            <span class="product-size">${e.size} • ${e.bottleType||`Classic`}</span>
            <span class="${r}">${i}</span>
          </div>
          <h3 class="product-title">${e.name}</h3>
          ${l}
        </div>

        <div>
          <div class="metrics-section">
            <div class="metric-row">
              <span class="metric-label">Available</span>
              <span class="metric-value ${e.inStock>0?`in-stock`:``}">${e.inStock>0?e.inStock:0} bottles</span>
            </div>
            <div class="metric-row">
              <span class="metric-label">Sold</span>
              <span class="metric-value sold">${e.sold||0} bottles</span>
            </div>
          </div>

          <div class="price-row">
            <span class="price-label">Retail Price</span>
            ${u}
          </div>
        </div>
      `,o.appendChild(n)}),r.appendChild(o),e.appendChild(r)})}