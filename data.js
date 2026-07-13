// Default database seed for the Aguru Attar MY Application.
// Pre-populated with Elixirs and Heritage Line collections from Maison Anthony Marmin.

const DEFAULT_ATTAR_PROFILES = {
  "Dragon Oud Z": {
    family: "Woody Oud",
    top: ["Spicy Notes", "Rose"],
    heart: ["Dragon Blood Resins", "Woody Notes"],
    base: ["Cambodian Oud", "Sandalwood"],
    longevity: "Eternal",
    projection: "Strong",
    season: "Autumn / Winter / Evening",
    description: "A rich, deep, and complex woody elixir from the Around the Wood collection. Centered on precious Cambodian Oud and exotic dragon blood resins.",
    images: ["images/dragon_oud_z.jpg"]
  },
  "Musk Al Faransi": {
    family: "Clean Musky",
    top: ["White Musk", "Fresh Lily of the Valley"],
    heart: ["Ambrette Seed", "Iris Accord"],
    base: ["Sandalwood", "White Amber"],
    longevity: "Long-lasting",
    projection: "Moderate",
    season: "Spring / Summer / Daytime",
    description: "A premium, soft white musk from the Around the Musk collection. Delivers a clean, sophisticated, and long-lasting fresh experience.",
    images: ["images/musk_al_faransi.jpg"]
  },
  "Amber Al Sheikh": {
    family: "Warm Amber",
    top: ["Resins", "Spices"],
    heart: ["Benzoin", "Vanilla"],
    base: ["Amberwood", "Patchouli"],
    longevity: "Long-lasting",
    projection: "Strong",
    season: "Winter / Night / Cold Weather",
    description: "A royal, warm amber accord from the Around the Amber collection. Combines balsamic resins, sweet vanilla, and deep amberwoods.",
    images: ["images/amber_al_sheikh.jpg"]
  },
  "Taj Al Faransi": {
    family: "Marine Ambergris",
    top: ["Bergamot", "Citrus Sparkle"],
    heart: ["Oceanic Notes", "Salty Ambergris"],
    base: ["Sweet Resins", "Sandalwood"],
    longevity: "Eternal",
    projection: "Strong",
    season: "All Seasons / Special Events",
    description: "The crown jewel of the Around the Ambergris collection. Combines sparkling citrus, salty marine air, and premium sweet ambergris.",
    images: ["images/taj_al_faransi.jpg"]
  },
  "Oud Al Faransi": {
    family: "Rich Oud",
    top: ["Honey", "Saffron"],
    heart: ["Cambodian Oud", "Leather"],
    base: ["Indian Sandalwood", "Black Musk"],
    longevity: "Eternal",
    projection: "Enormous",
    season: "Winter / Night",
    description: "A prestigious, deep oud oil from the Around the Oud collection. Blends Cambodian oud with honey, saffron, leather, and black musk.",
    images: ["images/oud_al_faransi.jpg"]
  },
  "Sandalwood Musk": {
    family: "Creamy Sandalwood",
    top: ["White Rose", "Citrus Sparkle"],
    heart: ["Mysore Sandalwood", "Ambrette"],
    base: ["White Musk", "Amber"],
    longevity: "Long-lasting",
    projection: "Moderate",
    season: "Spring / Summer / Daytime",
    description: "A smooth, creamy sandalwood attar from the Around the Sandalwood collection. Elegant and comforting white musk base.",
    images: ["images/sandalwood_musk.jpg"]
  },
  "Ayesha": {
    family: "Spicy Floral Amber",
    top: ["Caramel", "Cardamom", "Pepper"],
    heart: ["Spikenard", "Indian Rose", "Subtle Jasmine"],
    base: ["Indian Sandalwood", "Spices"],
    longevity: "Moderate",
    projection: "Moderate",
    season: "Spring / Summer",
    description: "A warm, spicy amber traditional attar from the Heritage Line. Features notes of rich caramel, exotic cardamom, and beautiful Indian rose.",
    images: ["images/ayesha.jpg"]
  },
  "Savanna Asili": {
    family: "Earthy Leather Oud",
    top: ["Savanna Soil", "Vetiver"],
    heart: ["Leather", "Wet Wood"],
    base: ["Indian Oud"],
    longevity: "Long-lasting",
    projection: "Enormous",
    season: "Autumn / Winter / Night",
    description: "Captures the raw, wild essence of African soils, vetiver, and leather, ending on a strong base of Indian Oud.",
    images: ["images/savanna_asili.jpg"]
  },
  "Sheikh Al Faransi": {
    family: "Gourmand Amber Oud",
    top: ["Kashmiri Honey", "Grasse Rose"],
    heart: ["Saffron", "Dark Chocolate", "Ambergris"],
    base: ["Oriental Amber", "Indonesian Sandalwood", "Cambodian Oud"],
    longevity: "Eternal",
    projection: "Strong",
    season: "Winter / Evening",
    description: "A legendary gourmand-oriental attar from the Heritage Line. Blends rich Kashmiri honey, dark chocolate, saffron, and Cambodian Oud.",
    images: ["images/sheikh_al_faransi.jpg"]
  },
  "Madame Suzanne": {
    family: "Powdery Lavender Floral",
    top: ["French Lavender", "Rose de Mai"],
    heart: ["Jasmine Grandiflorum", "Powdery Notes"],
    base: ["Arabian White Musk"],
    longevity: "Long-lasting",
    projection: "Moderate",
    season: "Spring / Autumn / Evening",
    description: "A beautiful powdery floral attar from the Heritage Line. Melds soothing French lavender with rose de mai and rich Arabian white musk.",
    images: ["images/madame_suzanne.jpg"]
  },
  "Golden Falcon": {
    family: "Marine Coffee Woody",
    top: ["Arabic Coffee", "Hojari Frankincense"],
    heart: ["Marine Ambergris", "Citrus Sparkle"],
    base: ["Mysore Sandalwood"],
    longevity: "Long-lasting",
    projection: "Strong",
    season: "Spring / Autumn / Night",
    description: "An original composition from the Heritage Line blending the smoky aroma of Arabic coffee and hojari frankincense with fresh marine ambergris.",
    images: ["images/golden_falcon.jpg"]
  },
  "Oud Manhattan": {
    family: "Fresh Incense Sandalwood",
    top: ["Frankincense", "Citrus"],
    heart: ["Woody Notes", "Green Notes"],
    base: ["Indian Sandalwood"],
    longevity: "Moderate",
    projection: "Moderate",
    season: "Spring / Summer / Daytime",
    description: "A modern, fresh-woody scent from the Heritage Line featuring high-quality frankincense, green leaves, and smooth Indian sandalwood.",
    images: ["images/oud_manhattan.jpg"]
  },
  "Oud x Bakhoor": {
    family: "Smoky Incense Oud",
    top: ["Arabian Bakhoor"],
    heart: ["Leather"],
    base: ["Indian Oud"],
    longevity: "Eternal",
    projection: "Enormous",
    season: "Winter / Night / Formal",
    description: "A classic fusion from the Heritage Line, combining traditional Arabian bakhoor incense smoke with rich leather and earthy Indian Oud.",
    images: ["images/oud_x_bakhoor.jpg"]
  }
};

const DEFAULT_ATTAR_MASTERS = [
  { id: "master_dragon_oud_z", name: "Dragon Oud Z", collection: "Elixirs" },
  { id: "master_musk_al_faransi", name: "Musk Al Faransi", collection: "Elixirs" },
  { id: "master_amber_al_sheikh", name: "Amber Al Sheikh", collection: "Elixirs" },
  { id: "master_taj_al_faransi", name: "Taj Al Faransi", collection: "Elixirs" },
  { id: "master_oud_al_faransi", name: "Oud Al Faransi", collection: "Elixirs" },
  { id: "master_sandalwood_musk", name: "Sandalwood Musk", collection: "Elixirs" },
  { id: "master_ayesha", name: "Ayesha", collection: "Heritage Line" },
  { id: "master_savanna_asili", name: "Savanna Asili", collection: "Heritage Line" },
  { id: "master_sheikh_al_faransi", name: "Sheikh Al Faransi", collection: "Heritage Line" },
  { id: "master_madame_suzanne", name: "Madame Suzanne", collection: "Heritage Line" },
  { id: "master_golden_falcon", name: "Golden Falcon", collection: "Heritage Line" },
  { id: "master_oud_manhattan", name: "Oud Manhattan", collection: "Heritage Line" },
  { id: "master_oud_x_bakhoor", name: "Oud x Bakhoor", collection: "Heritage Line" }
];

const DEFAULT_ATTAR_PRODUCTS = [
  { id: "variant_dragon_oud_z_3ml", masterId: "master_dragon_oud_z", name: "Dragon Oud Z", size: "3ml", collection: "Elixirs", bottleType: "Classic", prevStock: 12, buy: 0, sold: 0, personal: 0, costPriceMYR: 73.45, unitPriceUSD: 25.00, retailPriceMYR: 102.83 },
  { id: "variant_dragon_oud_z_6ml", masterId: "master_dragon_oud_z", name: "Dragon Oud Z", size: "6ml", collection: "Elixirs", bottleType: "Classic", prevStock: 8, buy: 0, sold: 0, personal: 0, costPriceMYR: 132.20, unitPriceUSD: 45.00, retailPriceMYR: 185.08 },
  { id: "variant_musk_al_faransi_3ml", masterId: "master_musk_al_faransi", name: "Musk Al Faransi", size: "3ml", collection: "Elixirs", bottleType: "Classic", prevStock: 15, buy: 0, sold: 0, personal: 0, costPriceMYR: 73.45, unitPriceUSD: 25.00, retailPriceMYR: 102.83 },
  { id: "variant_musk_al_faransi_6ml", masterId: "master_musk_al_faransi", name: "Musk Al Faransi", size: "6ml", collection: "Elixirs", bottleType: "Classic", prevStock: 6, buy: 0, sold: 0, personal: 0, costPriceMYR: 132.20, unitPriceUSD: 45.00, retailPriceMYR: 185.08 },
  { id: "variant_amber_al_sheikh_3ml", masterId: "master_amber_al_sheikh", name: "Amber Al Sheikh", size: "3ml", collection: "Elixirs", bottleType: "Classic", prevStock: 10, buy: 0, sold: 0, personal: 0, costPriceMYR: 73.45, unitPriceUSD: 25.00, retailPriceMYR: 102.83 },
  { id: "variant_taj_al_faransi_3ml", masterId: "master_taj_al_faransi", name: "Taj Al Faransi", size: "3ml", collection: "Elixirs", bottleType: "Classic", prevStock: 14, buy: 0, sold: 0, personal: 0, costPriceMYR: 73.45, unitPriceUSD: 25.00, retailPriceMYR: 102.83 },
  { id: "variant_taj_al_faransi_6ml", masterId: "master_taj_al_faransi", name: "Taj Al Faransi", size: "6ml", collection: "Elixirs", bottleType: "Classic", prevStock: 5, buy: 0, sold: 0, personal: 0, costPriceMYR: 132.20, unitPriceUSD: 45.00, retailPriceMYR: 185.08 },
  { id: "variant_oud_al_faransi_3ml", masterId: "master_oud_al_faransi", name: "Oud Al Faransi", size: "3ml", collection: "Elixirs", bottleType: "Classic", prevStock: 10, buy: 0, sold: 0, personal: 0, costPriceMYR: 73.45, unitPriceUSD: 25.00, retailPriceMYR: 102.83 },
  { id: "variant_sandalwood_musk_3ml", masterId: "master_sandalwood_musk", name: "Sandalwood Musk", size: "3ml", collection: "Elixirs", bottleType: "Classic", prevStock: 16, buy: 0, sold: 0, personal: 0, costPriceMYR: 73.45, unitPriceUSD: 25.00, retailPriceMYR: 102.83 },
  { id: "variant_ayesha_3ml", masterId: "master_ayesha", name: "Ayesha", size: "3ml", collection: "Heritage Line", bottleType: "Classic", prevStock: 20, buy: 0, sold: 0, personal: 0, costPriceMYR: 52.88, unitPriceUSD: 18.00, retailPriceMYR: 74.03 },
  { id: "variant_ayesha_6ml", masterId: "master_ayesha", name: "Ayesha", size: "6ml", collection: "Heritage Line", bottleType: "Classic", prevStock: 10, buy: 0, sold: 0, personal: 0, costPriceMYR: 94.01, unitPriceUSD: 32.00, retailPriceMYR: 131.61 },
  { id: "variant_savanna_asili_3ml", masterId: "master_savanna_asili", name: "Savanna Asili", size: "3ml", collection: "Heritage Line", bottleType: "Classic", prevStock: 18, buy: 0, sold: 0, personal: 0, costPriceMYR: 52.88, unitPriceUSD: 18.00, retailPriceMYR: 74.03 },
  { id: "variant_savanna_asili_6ml", masterId: "master_savanna_asili", name: "Savanna Asili", size: "6ml", collection: "Heritage Line", bottleType: "Classic", prevStock: 8, buy: 0, sold: 0, personal: 0, costPriceMYR: 94.01, unitPriceUSD: 32.00, retailPriceMYR: 131.61 },
  { id: "variant_sheikh_al_faransi_3ml", masterId: "master_sheikh_al_faransi", name: "Sheikh Al Faransi", size: "3ml", collection: "Heritage Line", bottleType: "Classic", prevStock: 25, buy: 0, sold: 0, personal: 0, costPriceMYR: 52.88, unitPriceUSD: 18.00, retailPriceMYR: 74.03 },
  { id: "variant_sheikh_al_faransi_6ml", masterId: "master_sheikh_al_faransi", name: "Sheikh Al Faransi", size: "6ml", collection: "Heritage Line", bottleType: "Classic", prevStock: 12, buy: 0, sold: 0, personal: 0, costPriceMYR: 94.01, unitPriceUSD: 32.00, retailPriceMYR: 131.61 },
  { id: "variant_madame_suzanne_3ml", masterId: "master_madame_suzanne", name: "Madame Suzanne", size: "3ml", collection: "Heritage Line", bottleType: "Classic", prevStock: 15, buy: 0, sold: 0, personal: 0, costPriceMYR: 52.88, unitPriceUSD: 18.00, retailPriceMYR: 74.03 },
  { id: "variant_golden_falcon_3ml", masterId: "master_golden_falcon", name: "Golden Falcon", size: "3ml", collection: "Heritage Line", bottleType: "Classic", prevStock: 11, buy: 0, sold: 0, personal: 0, costPriceMYR: 52.88, unitPriceUSD: 18.00, retailPriceMYR: 74.03 },
  { id: "variant_oud_manhattan_3ml", masterId: "master_oud_manhattan", name: "Oud Manhattan", size: "3ml", collection: "Heritage Line", bottleType: "Classic", prevStock: 14, buy: 0, sold: 0, personal: 0, costPriceMYR: 52.88, unitPriceUSD: 18.00, retailPriceMYR: 74.03 },
  { id: "variant_oud_x_bakhoor_3ml", masterId: "master_oud_x_bakhoor", name: "Oud x Bakhoor", size: "3ml", collection: "Heritage Line", bottleType: "Classic", prevStock: 22, buy: 0, sold: 0, personal: 0, costPriceMYR: 52.88, unitPriceUSD: 18.00, retailPriceMYR: 74.03 },
  { id: "variant_oud_x_bakhoor_6ml", masterId: "master_oud_x_bakhoor", name: "Oud x Bakhoor", size: "6ml", collection: "Heritage Line", bottleType: "Classic", prevStock: 10, buy: 0, sold: 0, personal: 0, costPriceMYR: 94.01, unitPriceUSD: 32.00, retailPriceMYR: 131.61 }
];

const DEFAULT_RESTOCK_LOGS = [
  {
    id: "restock_seed_1",
    date: "2026-07-01",
    exchangeRate: 0.2042339473,
    discountPercent: 40,
    originalTotalUSD: 1470.00,
    discountUSD: 588.00,
    discountedTotalUSD: 882.00,
    originalTotalMYR: 7197.63,
    discountedTotalMYR: 4318.57,
    items: [
      { variantId: "variant_dragon_oud_z_3ml", name: "Dragon Oud Z", size: "3ml", collection: "Elixirs", price: 25.00, qty: 12, bottleType: "Classic" },
      { variantId: "variant_dragon_oud_z_6ml", name: "Dragon Oud Z", size: "6ml", collection: "Elixirs", price: 45.00, qty: 8, bottleType: "Classic" },
      { variantId: "variant_musk_al_faransi_3ml", name: "Musk Al Faransi", size: "3ml", collection: "Elixirs", price: 25.00, qty: 15, bottleType: "Classic" },
      { variantId: "variant_musk_al_faransi_6ml", name: "Musk Al Faransi", size: "6ml", collection: "Elixirs", price: 45.00, qty: 6, bottleType: "Classic" },
      { variantId: "variant_amber_al_sheikh_3ml", name: "Amber Al Sheikh", size: "3ml", collection: "Elixirs", price: 25.00, qty: 10, bottleType: "Classic" },
      { variantId: "variant_taj_al_faransi_3ml", name: "Taj Al Faransi", size: "3ml", collection: "Elixirs", price: 25.00, qty: 14, bottleType: "Classic" },
      { variantId: "variant_taj_al_faransi_6ml", name: "Taj Al Faransi", size: "6ml", collection: "Elixirs", price: 45.00, qty: 5, bottleType: "Classic" },
      { variantId: "variant_oud_al_faransi_3ml", name: "Oud Al Faransi", size: "3ml", collection: "Elixirs", price: 25.00, qty: 10, bottleType: "Classic" },
      { variantId: "variant_sandalwood_musk_3ml", name: "Sandalwood Musk", size: "3ml", collection: "Elixirs", price: 25.00, qty: 16, bottleType: "Classic" },
      { variantId: "variant_ayesha_3ml", name: "Ayesha", size: "3ml", collection: "Heritage Line", price: 18.00, qty: 20, bottleType: "Classic" },
      { variantId: "variant_ayesha_6ml", name: "Ayesha", size: "6ml", collection: "Heritage Line", price: 32.00, qty: 10, bottleType: "Classic" },
      { variantId: "variant_savanna_asili_3ml", name: "Savanna Asili", size: "3ml", collection: "Heritage Line", price: 18.00, qty: 18, bottleType: "Classic" },
      { variantId: "variant_savanna_asili_6ml", name: "Savanna Asili", size: "6ml", collection: "Heritage Line", price: 32.00, qty: 8, bottleType: "Classic" },
      { variantId: "variant_sheikh_al_faransi_3ml", name: "Sheikh Al Faransi", size: "3ml", collection: "Heritage Line", price: 18.00, qty: 25, bottleType: "Classic" },
      { variantId: "variant_sheikh_al_faransi_6ml", name: "Sheikh Al Faransi", size: "6ml", collection: "Heritage Line", price: 32.00, qty: 12, bottleType: "Classic" },
      { variantId: "variant_madame_suzanne_3ml", name: "Madame Suzanne", size: "3ml", collection: "Heritage Line", price: 18.00, qty: 15, bottleType: "Classic" },
      { variantId: "variant_golden_falcon_3ml", name: "Golden Falcon", size: "3ml", collection: "Heritage Line", price: 18.00, qty: 11, bottleType: "Classic" },
      { variantId: "variant_oud_manhattan_3ml", name: "Oud Manhattan", size: "3ml", collection: "Heritage Line", price: 18.00, qty: 14, bottleType: "Classic" },
      { variantId: "variant_oud_x_bakhoor_3ml", name: "Oud x Bakhoor", size: "3ml", collection: "Heritage Line", price: 18.00, qty: 22, bottleType: "Classic" },
      { variantId: "variant_oud_x_bakhoor_6ml", name: "Oud x Bakhoor", size: "6ml", collection: "Heritage Line", price: 32.00, qty: 10, bottleType: "Classic" }
    ]
  }
];

// Helper to make the lists available to app.js
window.DEFAULT_ATTAR_PROFILES = DEFAULT_ATTAR_PROFILES;
window.DEFAULT_ATTAR_MASTERS = DEFAULT_ATTAR_MASTERS;
window.DEFAULT_ATTAR_PRODUCTS = DEFAULT_ATTAR_PRODUCTS;
window.DEFAULT_RESTOCK_LOGS = DEFAULT_RESTOCK_LOGS;
