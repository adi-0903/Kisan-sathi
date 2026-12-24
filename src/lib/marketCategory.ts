export type MarketCategory = "crops" | "vegetables" | "fruits";
export type MarketUnit = "qtl" | "kg";

const FRUIT_KEYWORDS = [
  "apple",
  "banana",
  "mango",
  "orange",
  "kinnow",
  "mousambi",
  "mosambi",
  "sweet lime",
  "lemon",
  "lime",
  "papaya",
  "guava",
  "pomegranate",
  "grapes",
  "pineapple",
  "water melon",
  "watermelon",
  "musk melon",
  "muskmelon",
  "karbuja",
  "kharbuja",
  "sapota",
  "chikoo",
  "chikoos",
  "litchi",
  "lychee",
  "pear",
  "peach",
  "plum",
  "apricot",
  "strawberry",
  "custard apple",
  "sitaphal",
  "jackfruit",
  "jamun",
  "amla",
  "nelli kai",
  "kiwi",
  "avocado",
  "dragon fruit",
  "passion fruit",
  "tender coconut",
  "wood apple",
  "cherry",
  "malta",
  "fig",
  "ber(",
  "ber ",
  "dates",
  "sweet orange",
];

const VEGETABLE_KEYWORDS = [
  "potato",
  "tomato",
  "onion",
  "cauliflower",
  "cabbage",
  "brinjal",
  "eggplant",
  "capsicum",
  "carrot",
  "raddish",
  "radish",
  "beetroot",
  "turnip",
  "spinach",
  "palak",
  "methi(leaves)",
  "coriander(leaves)",
  "green chilli",
  "chilli green",
  "cucumber",
  "cucumbar",
  "kheera",
  "bhindi",
  "ladies finger",
  "okra",
  "bitter gourd",
  "bottle gourd",
  "ridge gourd",
  "sponge gourd",
  "ash gourd",
  "snake gourd",
  "pointed gourd",
  "parwal",
  "ivy gourd",
  "tinda",
  "squash",
  "chappal kadoo",
  "pumpkin",
  "peas wet",
  "green peas",
  "pea pod",
  "field pea",
  "french beans",
  "cluster beans",
  "cowpea",
  "ginger(green)",
  "garlic",
  "sweet potato",
  "elephant yam",
  "suran",
  "yam",
  "ratalu",
  "arbi",
  "colocasia",
  "tapioca",
  "mushroom",
  "leafy vegetable",
  "lettuce",
  "broccoli",
  "celery",
  "leek",
  "spring onion",
  "knol khol",
  "drumstick",
  "curry leaf",
  "mint",
  "pudina",
  "lotus stem",
  "amaranthus",
  "bathua",
  "zucchini",
  "gourd",
  "banana - green",
  "raw banana",
  "lobia",
];

const DRY_CROP_OVERRIDES = [
  "dry",
  "seed",
  "whole",
  "dal",
  "split",
  "flour",
  "powder",
  "copra",
  "wheat",
  "paddy",
  "rice",
  "maize",
  "barley",
  "bajra",
  "jowar",
  "ragi",
  "cotton",
  "mustard",
  "soyabean",
  "soybean",
  "groundnut",
  "sunflower",
  "sesamum",
  "sesame",
  "castor",
  "linseed",
  "sugarcane",
  "jaggery",
  "gur",
  "turmeric",
  "cumin",
  "jeera",
  "ajwain",
  "fennel",
  "saunf",
  "cardamom",
  "black pepper",
  "gram",
  "arhar",
  "tur/",
  "moong",
  "urad",
  "masur",
  "lentil",
  "chilli red",
  "red chilli",
  "dry chillies",
  "jute",
  "tobacco",
];

export function classifyCommodity(crop: string): {
  category: MarketCategory;
  unit: MarketUnit;
} {
  const name = (crop || "").trim().toLowerCase();

  if (name === "ber" || name === "pear" || name === "fig") {
    return { category: "fruits", unit: "kg" };
  }

  if (
    name.includes("(leaves)") ||
    name.includes("(green)") ||
    name.includes("wet") ||
    name.includes("green chilli") ||
    name.includes("sweet potato") ||
    name.includes("pea pod") ||
    name.includes("field pea") ||
    name.includes("banana - green") ||
    name.includes("raw banana")
  ) {
    return { category: "vegetables", unit: "kg" };
  }

  if (DRY_CROP_OVERRIDES.some((kw) => name.includes(kw))) {
    return { category: "crops", unit: "qtl" };
  }

  if (VEGETABLE_KEYWORDS.some((kw) => name.includes(kw))) {
    return { category: "vegetables", unit: "kg" };
  }

  if (FRUIT_KEYWORDS.some((kw) => name.includes(kw))) {
    return { category: "fruits", unit: "kg" };
  }

  return { category: "crops", unit: "qtl" };
}
