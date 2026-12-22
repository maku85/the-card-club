import { validateData } from '../src/lib/validate-data.mjs';

try {
  const games = validateData();
  console.log(`Catalogo valido: ${games.length} giochi.`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
