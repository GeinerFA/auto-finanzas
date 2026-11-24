import { db } from "./index";
import { categories } from "./schema";

const defaults = [
  "Comida",
  "Súper",
  "Transporte",
  "Gasolina",
  "Casa",
  "Servicios",
  "Salud",
  "Entretenimiento",
  "Suscripciones",
  "Ropa",
  "Educación",
  "Otros",
];

await db
  .insert(categories)
  .values(defaults.map((name, sort) => ({ name, sort })))
  .onConflictDoNothing({ target: categories.name });

console.log(`Categorías listas (${defaults.length}).`);
