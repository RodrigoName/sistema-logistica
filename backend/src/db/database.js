import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = path.join(__dirname, '..', '..', 'data', 'db.json');

/**
 * Banco de dados simples baseado em arquivo JSON.
 *
 * Escolhido de proposito para este projeto de portfolio: zero dependencias
 * nativas (nada de compilar sqlite/postgres na maquina de quem for avaliar
 * o repositorio), instalacao 100% "npm install && npm start".
 *
 * Em producao, troque facilmente por PostgreSQL/MongoDB implementando a
 * mesma interface (getDB/saveDB) com uma camada de repositorio.
 */

function estruturaPadrao() {
  const senhaHash = bcrypt.hashSync(env.adminPassword, 8);
  return {
    usuarios: [
      { id: 'u-1', usuario: env.adminUser, senhaHash, nome: 'Administrador' },
    ],
    motoristas: [],
    entregas: [],
  };
}

export function getDB() {
  if (!fs.existsSync(DB_PATH)) {
    saveDB(estruturaPadrao());
  }
  const raw = fs.readFileSync(DB_PATH, 'utf-8');
  return JSON.parse(raw);
}

export function saveDB(db) {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf-8');
}

export function resetDB() {
  saveDB(estruturaPadrao());
  return getDB();
}
