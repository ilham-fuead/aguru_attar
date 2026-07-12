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

const DEFAULT_ATTAR_PRODUCTS = [
  { name: "Dragon Oud Z", size: "3ml", collection: "Elixirs", prevStock: 12, buy: 0, sold: 0, personal: 0, costPriceMYR: 73.45, retailPriceMYR: 102.83 },
  { name: "Dragon Oud Z", size: "6ml", collection: "Elixirs", prevStock: 8, buy: 0, sold: 0, personal: 0, costPriceMYR: 132.20, retailPriceMYR: 185.08 },
  { name: "Musk Al Faransi", size: "3ml", collection: "Elixirs", prevStock: 15, buy: 0, sold: 0, personal: 0, costPriceMYR: 73.45, retailPriceMYR: 102.83 },
  { name: "Musk Al Faransi", size: "6ml", collection: "Elixirs", prevStock: 6, buy: 0, sold: 0, personal: 0, costPriceMYR: 132.20, retailPriceMYR: 185.08 },
  { name: "Amber Al Sheikh", size: "3ml", collection: "Elixirs", prevStock: 10, buy: 0, sold: 0, personal: 0, costPriceMYR: 73.45, retailPriceMYR: 102.83 },
  { name: "Taj Al Faransi", size: "3ml", collection: "Elixirs", prevStock: 14, buy: 0, sold: 0, personal: 0, costPriceMYR: 73.45, retailPriceMYR: 102.83 },
  { name: "Taj Al Faransi", size: "6ml", collection: "Elixirs", prevStock: 5, buy: 0, sold: 0, personal: 0, costPriceMYR: 132.20, retailPriceMYR: 185.08 },
  { name: "Oud Al Faransi", size: "3ml", collection: "Elixirs", prevStock: 10, buy: 0, sold: 0, personal: 0, costPriceMYR: 73.45, retailPriceMYR: 102.83 },
  { name: "Sandalwood Musk", size: "3ml", collection: "Elixirs", prevStock: 16, buy: 0, sold: 0, personal: 0, costPriceMYR: 73.45, retailPriceMYR: 102.83 },
  { name: "Ayesha", size: "3ml", collection: "Heritage Line", prevStock: 20, buy: 0, sold: 0, personal: 0, costPriceMYR: 52.88, retailPriceMYR: 74.03 },
  { name: "Ayesha", size: "6ml", collection: "Heritage Line", prevStock: 10, buy: 0, sold: 0, personal: 0, costPriceMYR: 94.01, retailPriceMYR: 131.61 },
  { name: "Savanna Asili", size: "3ml", collection: "Heritage Line", prevStock: 18, buy: 0, sold: 0, personal: 0, costPriceMYR: 52.88, retailPriceMYR: 74.03 },
  { name: "Savanna Asili", size: "6ml", collection: "Heritage Line", prevStock: 8, buy: 0, sold: 0, personal: 0, costPriceMYR: 94.01, retailPriceMYR: 131.61 },
  { name: "Sheikh Al Faransi", size: "3ml", collection: "Heritage Line", prevStock: 25, buy: 0, sold: 0, personal: 0, costPriceMYR: 52.88, retailPriceMYR: 74.03 },
  { name: "Sheikh Al Faransi", size: "6ml", collection: "Heritage Line", prevStock: 12, buy: 0, sold: 0, personal: 0, costPriceMYR: 94.01, retailPriceMYR: 131.61 },
  { name: "Madame Suzanne", size: "3ml", collection: "Heritage Line", prevStock: 15, buy: 0, sold: 0, personal: 0, costPriceMYR: 52.88, retailPriceMYR: 74.03 },
  { name: "Golden Falcon", size: "3ml", collection: "Heritage Line", prevStock: 11, buy: 0, sold: 0, personal: 0, costPriceMYR: 52.88, retailPriceMYR: 74.03 },
  { name: "Oud Manhattan", size: "3ml", collection: "Heritage Line", prevStock: 14, buy: 0, sold: 0, personal: 0, costPriceMYR: 52.88, retailPriceMYR: 74.03 },
  { name: "Oud x Bakhoor", size: "3ml", collection: "Heritage Line", prevStock: 22, buy: 0, sold: 0, personal: 0, costPriceMYR: 52.88, retailPriceMYR: 74.03 },
  { name: "Oud x Bakhoor", size: "6ml", collection: "Heritage Line", prevStock: 10, buy: 0, sold: 0, personal: 0, costPriceMYR: 94.01, retailPriceMYR: 131.61 }
];

// Helper to make the lists available to app.js
window.DEFAULT_ATTAR_PROFILES = DEFAULT_ATTAR_PROFILES;
window.DEFAULT_ATTAR_PRODUCTS = DEFAULT_ATTAR_PRODUCTS;
