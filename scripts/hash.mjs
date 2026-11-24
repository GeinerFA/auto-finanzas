import bcrypt from "bcryptjs";

const password = process.argv[2];
if (!password) {
  console.error('Uso: npm run hash -- "tu contraseña"');
  process.exit(1);
}
const hash = await bcrypt.hash(password, 12);
// En base64 para que .env no interprete los "$" del hash. Sirve igual en .env.local y en Vercel.
console.log(`AUTH_PASSWORD_HASH="${Buffer.from(hash, "utf8").toString("base64")}"`);
