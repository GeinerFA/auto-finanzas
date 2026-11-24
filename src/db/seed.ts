import { db } from "./index";
import { categories } from "./schema";

const defaults: { name: string; emoji: string }[] = [
  { name: "Comida", emoji: "🍔" },
  { name: "Súper", emoji: "🛒" },
  { name: "Transporte", emoji: "🚌" },
  { name: "Gasolina", emoji: "⛽" },
  { name: "Casa", emoji: "🏠" },
  { name: "Servicios", emoji: "💡" },
  { name: "Salud", emoji: "💊" },
  { name: "Entretenimiento", emoji: "🎬" },
  { name: "Suscripciones", emoji: "📺" },
  { name: "Ropa", emoji: "👕" },
  { name: "Educación", emoji: "📚" },
  { name: "Otros", emoji: "📦" },
];

await db
  .insert(categories)
  .values(defaults.map((c, i) => ({ ...c, sort: i })))
  .onConflictDoNothing({ target: categories.name });

console.log(`Categorías listas (${defaults.length}).`);
