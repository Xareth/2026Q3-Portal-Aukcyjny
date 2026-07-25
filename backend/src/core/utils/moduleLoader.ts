/**
 * Opis: Dynamiczne ładowanie modułów z src/modules. Każdy moduł ma index.ts
 * eksportujący domyślnie FastifyPluginAsync oraz opcjonalnie funkcję init(app).
 * Zgodne z wzorcem "Wzór API".
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { FastifyInstance } from 'fastify';
import { logger } from '../logger/pino.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function registerModules(app: FastifyInstance) {
  const modulesPath = path.resolve(__dirname, '../../modules');

  if (!fs.existsSync(modulesPath)) {
    logger.warn(`Folder modułów nie istnieje: ${modulesPath}`);
    return;
  }

  const entries = fs.readdirSync(modulesPath, { withFileTypes: true });

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;

    const moduleName = entry.name;
    const indexTs = path.join(modulesPath, moduleName, 'index.ts');
    const indexJs = path.join(modulesPath, moduleName, 'index.js');

    if (!fs.existsSync(indexTs) && !fs.existsSync(indexJs)) {
      logger.debug(`Pominięto folder ${moduleName} — brak index.ts/js`);
      continue;
    }

    try {
      const fullPath = path.join(modulesPath, moduleName, 'index.js');
      const moduleUrl = new URL(`file://${fullPath}`);
      const mod = await import(moduleUrl.href);

      if (mod.default) {
        logger.info(`Rejestrowanie modułu: ${moduleName}`);
        await app.register(mod.default, mod.options || {});
      }

      if (typeof mod.init === 'function') {
        logger.info(`Inicjalizacja modułu: ${moduleName}`);
        await mod.init(app);
      }
    } catch (error) {
      logger.error({ err: error }, `Błąd podczas ładowania modułu ${moduleName}`);
    }
  }
}
