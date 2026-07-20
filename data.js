// Default database seed for the Aguru Attar MY Application.
// Schema v6 — pre-populated with Elixirs and Heritage Line collections from Maison Anthony Marmin.
//
// Schema changes from v5:
// - new first-class entities: COLLECTIONS, BOTTLE_TYPES
// - PROFILE keyed by masterId (was: by name)
// - PRODUCT opens with `openingStock` (was: prevStock); buy/sold/personal are derived
// - settings split into business / catalog / auth
// - all docs carry createdAt / updatedAt / createdBy / updatedBy / deletedAt (soft-delete)

const DEFAULT_COLLECTIONS = [
  { id: "elixirs",          name: "Elixirs",       description: "Rare and precious concentration of pure essences.", sortOrder: 1, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", createdBy: "system", updatedBy: "system", deletedAt: null },
  { id: "heritage_line",    name: "Heritage Line", description: "Time-honoured formulations from the original maison.", sortOrder: 2, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", createdBy: "system", updatedBy: "system", deletedAt: null }
];

const DEFAULT_BOTTLE_TYPES = [
  { id: "voyage",  name: "Voyage",  capacityMl: 3,  costMultiplier: 1.0, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", createdBy: "system", updatedBy: "system", deletedAt: null },
  { id: "classic", name: "Classic", capacityMl: 6,  costMultiplier: 1.0, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", createdBy: "system", updatedBy: "system", deletedAt: null },
  { id: "luxury",  name: "Luxury",  capacityMl: 12, costMultiplier: 1.0, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", createdBy: "system", updatedBy: "system", deletedAt: null }
];

// PROFILES — keyed by masterId (v6) instead of name (v5).
// Each value is the olfactory reference for the corresponding master.
const DEFAULT_ATTAR_PROFILES = {
  "master_dragon_oud_z": {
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
  "master_musk_al_faransi": {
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
  "master_amber_al_sheikh": {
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
  "master_taj_al_faransi": {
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
  "master_oud_al_faransi": {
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
  "master_sandalwood_musk": {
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
  "master_ayesha": {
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
  "master_savanna_asili": {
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
  "master_sheikh_al_faransi": {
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
  "master_madame_suzanne": {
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
  "master_golden_falcon": {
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
  "master_oud_manhattan": {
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
  "master_oud_x_bakhoor": {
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
  { id: "master_dragon_oud_z",     name: "Dragon Oud Z",      collectionId: "elixirs",       createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", createdBy: "system", updatedBy: "system", deletedAt: null },
  { id: "master_musk_al_faransi",  name: "Musk Al Faransi",   collectionId: "elixirs",       createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", createdBy: "system", updatedBy: "system", deletedAt: null },
  { id: "master_amber_al_sheikh",  name: "Amber Al Sheikh",   collectionId: "elixirs",       createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", createdBy: "system", updatedBy: "system", deletedAt: null },
  { id: "master_taj_al_faransi",   name: "Taj Al Faransi",    collectionId: "elixirs",       createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", createdBy: "system", updatedBy: "system", deletedAt: null },
  { id: "master_oud_al_faransi",   name: "Oud Al Faransi",    collectionId: "elixirs",       createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", createdBy: "system", updatedBy: "system", deletedAt: null },
  { id: "master_sandalwood_musk",  name: "Sandalwood Musk",   collectionId: "elixirs",       createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", createdBy: "system", updatedBy: "system", deletedAt: null },
  { id: "master_ayesha",           name: "Ayesha",            collectionId: "heritage_line", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", createdBy: "system", updatedBy: "system", deletedAt: null },
  { id: "master_savanna_asili",    name: "Savanna Asili",     collectionId: "heritage_line", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", createdBy: "system", updatedBy: "system", deletedAt: null },
  { id: "master_sheikh_al_faransi",name: "Sheikh Al Faransi", collectionId: "heritage_line", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", createdBy: "system", updatedBy: "system", deletedAt: null },
  { id: "master_madame_suzanne",   name: "Madame Suzanne",    collectionId: "heritage_line", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", createdBy: "system", updatedBy: "system", deletedAt: null },
  { id: "master_golden_falcon",    name: "Golden Falcon",     collectionId: "heritage_line", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", createdBy: "system", updatedBy: "system", deletedAt: null },
  { id: "master_oud_manhattan",    name: "Oud Manhattan",     collectionId: "heritage_line", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", createdBy: "system", updatedBy: "system", deletedAt: null },
  { id: "master_oud_x_bakhoor",    name: "Oud x Bakhoor",     collectionId: "heritage_line", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", createdBy: "system", updatedBy: "system", deletedAt: null }
];

const DEFAULT_ATTAR_PRODUCTS = [
  // Elixirs
  { id: "variant_dragon_oud_z_3ml",    masterId: "master_dragon_oud_z",     name: "Dragon Oud Z",     size: "3ml", collectionId: "elixirs",       bottleTypeId: "classic", openingStock: 0, costPriceMYR: 73.45,  unitPriceUSD: 25.00, retailPriceMYR: 102.83, discountPriceMYR: null, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", createdBy: "system", updatedBy: "system", deletedAt: null },
  { id: "variant_dragon_oud_z_6ml",    masterId: "master_dragon_oud_z",     name: "Dragon Oud Z",     size: "6ml", collectionId: "elixirs",       bottleTypeId: "classic", openingStock: 0, costPriceMYR: 132.20, unitPriceUSD: 45.00, retailPriceMYR: 185.08, discountPriceMYR: null, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", createdBy: "system", updatedBy: "system", deletedAt: null },
  { id: "variant_musk_al_faransi_3ml", masterId: "master_musk_al_faransi",  name: "Musk Al Faransi",  size: "3ml", collectionId: "elixirs",       bottleTypeId: "classic", openingStock: 0, costPriceMYR: 73.45,  unitPriceUSD: 25.00, retailPriceMYR: 102.83, discountPriceMYR: null, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", createdBy: "system", updatedBy: "system", deletedAt: null },
  { id: "variant_musk_al_faransi_6ml", masterId: "master_musk_al_faransi",  name: "Musk Al Faransi",  size: "6ml", collectionId: "elixirs",       bottleTypeId: "classic", openingStock: 0, costPriceMYR: 132.20, unitPriceUSD: 45.00, retailPriceMYR: 185.08, discountPriceMYR: null, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", createdBy: "system", updatedBy: "system", deletedAt: null },
  { id: "variant_amber_al_sheikh_3ml", masterId: "master_amber_al_sheikh",  name: "Amber Al Sheikh",  size: "3ml", collectionId: "elixirs",       bottleTypeId: "classic", openingStock: 0, costPriceMYR: 73.45,  unitPriceUSD: 25.00, retailPriceMYR: 102.83, discountPriceMYR: null, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", createdBy: "system", updatedBy: "system", deletedAt: null },
  { id: "variant_taj_al_faransi_3ml",  masterId: "master_taj_al_faransi",   name: "Taj Al Faransi",   size: "3ml", collectionId: "elixirs",       bottleTypeId: "classic", openingStock: 0, costPriceMYR: 73.45,  unitPriceUSD: 25.00, retailPriceMYR: 102.83, discountPriceMYR: null, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", createdBy: "system", updatedBy: "system", deletedAt: null },
  { id: "variant_taj_al_faransi_6ml",  masterId: "master_taj_al_faransi",   name: "Taj Al Faransi",   size: "6ml", collectionId: "elixirs",       bottleTypeId: "classic", openingStock: 0, costPriceMYR: 132.20, unitPriceUSD: 45.00, retailPriceMYR: 185.08, discountPriceMYR: null, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", createdBy: "system", updatedBy: "system", deletedAt: null },
  { id: "variant_oud_al_faransi_3ml",  masterId: "master_oud_al_faransi",   name: "Oud Al Faransi",   size: "3ml", collectionId: "elixirs",       bottleTypeId: "classic", openingStock: 0, costPriceMYR: 73.45,  unitPriceUSD: 25.00, retailPriceMYR: 102.83, discountPriceMYR: null, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", createdBy: "system", updatedBy: "system", deletedAt: null },
  { id: "variant_sandalwood_musk_3ml", masterId: "master_sandalwood_musk",  name: "Sandalwood Musk",  size: "3ml", collectionId: "elixirs",       bottleTypeId: "classic", openingStock: 0, costPriceMYR: 73.45,  unitPriceUSD: 25.00, retailPriceMYR: 102.83, discountPriceMYR: null, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", createdBy: "system", updatedBy: "system", deletedAt: null },
  // Heritage Line
  { id: "variant_ayesha_3ml",          masterId: "master_ayesha",           name: "Ayesha",           size: "3ml", collectionId: "heritage_line", bottleTypeId: "classic", openingStock: 0, costPriceMYR: 52.88,  unitPriceUSD: 18.00, retailPriceMYR: 74.03,  discountPriceMYR: null, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", createdBy: "system", updatedBy: "system", deletedAt: null },
  { id: "variant_ayesha_6ml",          masterId: "master_ayesha",           name: "Ayesha",           size: "6ml", collectionId: "heritage_line", bottleTypeId: "classic", openingStock: 0, costPriceMYR: 94.01,  unitPriceUSD: 32.00, retailPriceMYR: 131.61, discountPriceMYR: null, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", createdBy: "system", updatedBy: "system", deletedAt: null },
  { id: "variant_savanna_asili_3ml",   masterId: "master_savanna_asili",    name: "Savanna Asili",    size: "3ml", collectionId: "heritage_line", bottleTypeId: "classic", openingStock: 0, costPriceMYR: 52.88,  unitPriceUSD: 18.00, retailPriceMYR: 74.03,  discountPriceMYR: null, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", createdBy: "system", updatedBy: "system", deletedAt: null },
  { id: "variant_savanna_asili_6ml",   masterId: "master_savanna_asili",    name: "Savanna Asili",    size: "6ml", collectionId: "heritage_line", bottleTypeId: "classic", openingStock: 0, costPriceMYR: 94.01,  unitPriceUSD: 32.00, retailPriceMYR: 131.61, discountPriceMYR: null, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", createdBy: "system", updatedBy: "system", deletedAt: null },
  { id: "variant_sheikh_al_faransi_3ml",masterId:"master_sheikh_al_faransi",name: "Sheikh Al Faransi",size: "3ml", collectionId: "heritage_line", bottleTypeId: "classic", openingStock: 0, costPriceMYR: 52.88,  unitPriceUSD: 18.00, retailPriceMYR: 74.03,  discountPriceMYR: null, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", createdBy: "system", updatedBy: "system", deletedAt: null },
  { id: "variant_sheikh_al_faransi_6ml",masterId:"master_sheikh_al_faransi",name: "Sheikh Al Faransi",size: "6ml", collectionId: "heritage_line", bottleTypeId: "classic", openingStock: 0, costPriceMYR: 94.01,  unitPriceUSD: 32.00, retailPriceMYR: 131.61, discountPriceMYR: null, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", createdBy: "system", updatedBy: "system", deletedAt: null },
  { id: "variant_madame_suzanne_3ml",  masterId: "master_madame_suzanne",   name: "Madame Suzanne",   size: "3ml", collectionId: "heritage_line", bottleTypeId: "classic", openingStock: 0, costPriceMYR: 52.88,  unitPriceUSD: 18.00, retailPriceMYR: 74.03,  discountPriceMYR: null, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", createdBy: "system", updatedBy: "system", deletedAt: null },
  { id: "variant_golden_falcon_3ml",   masterId: "master_golden_falcon",    name: "Golden Falcon",    size: "3ml", collectionId: "heritage_line", bottleTypeId: "classic", openingStock: 0, costPriceMYR: 52.88,  unitPriceUSD: 18.00, retailPriceMYR: 74.03,  discountPriceMYR: null, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", createdBy: "system", updatedBy: "system", deletedAt: null },
  { id: "variant_oud_manhattan_3ml",   masterId: "master_oud_manhattan",    name: "Oud Manhattan",    size: "3ml", collectionId: "heritage_line", bottleTypeId: "classic", openingStock: 0, costPriceMYR: 52.88,  unitPriceUSD: 18.00, retailPriceMYR: 74.03,  discountPriceMYR: null, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", createdBy: "system", updatedBy: "system", deletedAt: null },
  { id: "variant_oud_x_bakhoor_3ml",   masterId: "master_oud_x_bakhoor",    name: "Oud x Bakhoor",    size: "3ml", collectionId: "heritage_line", bottleTypeId: "classic", openingStock: 0, costPriceMYR: 52.88,  unitPriceUSD: 18.00, retailPriceMYR: 74.03,  discountPriceMYR: null, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", createdBy: "system", updatedBy: "system", deletedAt: null },
  { id: "variant_oud_x_bakhoor_6ml",   masterId: "master_oud_x_bakhoor",    name: "Oud x Bakhoor",    size: "6ml", collectionId: "heritage_line", bottleTypeId: "classic", openingStock: 0, costPriceMYR: 94.01,  unitPriceUSD: 32.00, retailPriceMYR: 131.61, discountPriceMYR: null, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", createdBy: "system", updatedBy: "system", deletedAt: null }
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
    userId: "system",
    userName: "System",
    userEmail: null,
    createdAt: "2026-07-01T00:00:00.000Z",
    updatedAt: "2026-07-01T00:00:00.000Z",
    createdBy: "system",
    updatedBy: "system",
    deletedAt: null,
    items: [
      { variantId: "variant_dragon_oud_z_3ml",       masterId: "master_dragon_oud_z",     name: "Dragon Oud Z",      size: "3ml", collectionId: "elixirs",       bottleTypeId: "classic", price: 25.00, qty: 12 },
      { variantId: "variant_dragon_oud_z_6ml",       masterId: "master_dragon_oud_z",     name: "Dragon Oud Z",      size: "6ml", collectionId: "elixirs",       bottleTypeId: "classic", price: 45.00, qty: 8  },
      { variantId: "variant_musk_al_faransi_3ml",    masterId: "master_musk_al_faransi",  name: "Musk Al Faransi",   size: "3ml", collectionId: "elixirs",       bottleTypeId: "classic", price: 25.00, qty: 15 },
      { variantId: "variant_musk_al_faransi_6ml",    masterId: "master_musk_al_faransi",  name: "Musk Al Faransi",   size: "6ml", collectionId: "elixirs",       bottleTypeId: "classic", price: 45.00, qty: 6  },
      { variantId: "variant_amber_al_sheikh_3ml",    masterId: "master_amber_al_sheikh",  name: "Amber Al Sheikh",   size: "3ml", collectionId: "elixirs",       bottleTypeId: "classic", price: 25.00, qty: 10 },
      { variantId: "variant_taj_al_faransi_3ml",     masterId: "master_taj_al_faransi",   name: "Taj Al Faransi",    size: "3ml", collectionId: "elixirs",       bottleTypeId: "classic", price: 25.00, qty: 14 },
      { variantId: "variant_taj_al_faransi_6ml",     masterId: "master_taj_al_faransi",   name: "Taj Al Faransi",    size: "6ml", collectionId: "elixirs",       bottleTypeId: "classic", price: 45.00, qty: 5  },
      { variantId: "variant_oud_al_faransi_3ml",     masterId: "master_oud_al_faransi",   name: "Oud Al Faransi",    size: "3ml", collectionId: "elixirs",       bottleTypeId: "classic", price: 25.00, qty: 10 },
      { variantId: "variant_sandalwood_musk_3ml",    masterId: "master_sandalwood_musk",  name: "Sandalwood Musk",   size: "3ml", collectionId: "elixirs",       bottleTypeId: "classic", price: 25.00, qty: 16 },
      { variantId: "variant_ayesha_3ml",             masterId: "master_ayesha",           name: "Ayesha",            size: "3ml", collectionId: "heritage_line", bottleTypeId: "classic", price: 18.00, qty: 20 },
      { variantId: "variant_ayesha_6ml",             masterId: "master_ayesha",           name: "Ayesha",            size: "6ml", collectionId: "heritage_line", bottleTypeId: "classic", price: 32.00, qty: 10 },
      { variantId: "variant_savanna_asili_3ml",      masterId: "master_savanna_asili",    name: "Savanna Asili",     size: "3ml", collectionId: "heritage_line", bottleTypeId: "classic", price: 18.00, qty: 18 },
      { variantId: "variant_savanna_asili_6ml",      masterId: "master_savanna_asili",    name: "Savanna Asili",     size: "6ml", collectionId: "heritage_line", bottleTypeId: "classic", price: 32.00, qty: 8  },
      { variantId: "variant_sheikh_al_faransi_3ml",  masterId: "master_sheikh_al_faransi",name: "Sheikh Al Faransi", size: "3ml", collectionId: "heritage_line", bottleTypeId: "classic", price: 18.00, qty: 25 },
      { variantId: "variant_sheikh_al_faransi_6ml",  masterId: "master_sheikh_al_faransi",name: "Sheikh Al Faransi", size: "6ml", collectionId: "heritage_line", bottleTypeId: "classic", price: 32.00, qty: 12 },
      { variantId: "variant_madame_suzanne_3ml",     masterId: "master_madame_suzanne",   name: "Madame Suzanne",    size: "3ml", collectionId: "heritage_line", bottleTypeId: "classic", price: 18.00, qty: 15 },
      { variantId: "variant_golden_falcon_3ml",      masterId: "master_golden_falcon",    name: "Golden Falcon",     size: "3ml", collectionId: "heritage_line", bottleTypeId: "classic", price: 18.00, qty: 11 },
      { variantId: "variant_oud_manhattan_3ml",      masterId: "master_oud_manhattan",    name: "Oud Manhattan",     size: "3ml", collectionId: "heritage_line", bottleTypeId: "classic", price: 18.00, qty: 14 },
      { variantId: "variant_oud_x_bakhoor_3ml",      masterId: "master_oud_x_bakhoor",    name: "Oud x Bakhoor",     size: "3ml", collectionId: "heritage_line", bottleTypeId: "classic", price: 18.00, qty: 22 },
      { variantId: "variant_oud_x_bakhoor_6ml",      masterId: "master_oud_x_bakhoor",    name: "Oud x Bakhoor",     size: "6ml", collectionId: "heritage_line", bottleTypeId: "classic", price: 32.00, qty: 10 }
    ]
  }
];

// Default settings — split into three focused documents.
// (Stored as separate Firestore docs / LocalStorage keys.)
const DEFAULT_SETTINGS_BUSINESS = {
  schemaVersion: "v7",
  defaultMarkup: 40,
  defaultCurrency: "MYR",
  taxRate: 0,
  updatedAt: "2026-01-01T00:00:00.000Z",
  updatedBy: "system"
};

const DEFAULT_SETTINGS_CATALOG = {
  defaultBottleTypeId: "classic",
  defaultCollectionId: "elixirs",
  sizeOptions: ["2ml", "3ml", "6ml", "12ml"],
  updatedAt: "2026-01-01T00:00:00.000Z",
  updatedBy: "system"
};

const DEFAULT_SETTINGS_AUTH = {
  localPasscode: "admin123",
  sessionTimeoutMin: 60,
  requireAuthFor: ["settings", "release-management"],
  updatedAt: "2026-01-01T00:00:00.000Z",
  updatedBy: "system"
};

// ─────────────────────────────────────────────────────────────
// Expose to app.js
// ─────────────────────────────────────────────────────────────
window.DEFAULT_COLLECTIONS        = DEFAULT_COLLECTIONS;
window.DEFAULT_BOTTLE_TYPES       = DEFAULT_BOTTLE_TYPES;
window.DEFAULT_ATTAR_PROFILES     = DEFAULT_ATTAR_PROFILES;
window.DEFAULT_ATTAR_MASTERS      = DEFAULT_ATTAR_MASTERS;
window.DEFAULT_ATTAR_PRODUCTS     = DEFAULT_ATTAR_PRODUCTS;
window.DEFAULT_RESTOCK_LOGS       = DEFAULT_RESTOCK_LOGS;
window.DEFAULT_SETTINGS_BUSINESS  = DEFAULT_SETTINGS_BUSINESS;
window.DEFAULT_SETTINGS_CATALOG   = DEFAULT_SETTINGS_CATALOG;
window.DEFAULT_SETTINGS_AUTH      = DEFAULT_SETTINGS_AUTH;

// Schema version — bump whenever DEFAULT_* shape changes incompatibly.
// app.js reads this to know whether to nuke & re-seed localStorage.
window.SCHEMA_VERSION = "v7";
