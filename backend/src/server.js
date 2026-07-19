import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer } from 'http';
import { Server } from 'socket.io';

import { env } from './config/env.js';
import { getDB } from './db/database.js';
import authRouter from './routes/auth.js';
import motoristasRouter from './routes/motoristas.js';
import entregasRouter from './routes/entregas.js';
import { configurarSockets } from './sockets/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_DIR = path.join(__dirname, '..', '..', 'frontend');

// Garante que o banco de dados exista (auto-seed na primeira execucao)
getDB();

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: env.corsOrigin },
});

app.use(cors({ origin: env.corsOrigin }));
app.use(express.json());

// API
app.use('/api/auth', authRouter);
app.use('/api/motoristas', motoristasRouter(io));
app.use('/api/entregas', entregasRouter(io));

app.get('/api/status', (req, res) => {
  res.json({ ok: true, servico: 'Sistema de Logistica - API', hora: new Date().toISOString() });
});

// Frontend estatico (dashboard + rastreio) servido pelo proprio backend,
// assim o projeto inteiro sobe com um unico comando: npm start
app.use(express.static(FRONTEND_DIR));
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api')) return next();
  res.sendFile(path.join(FRONTEND_DIR, 'index.html'));
});

configurarSockets(io);

httpServer.listen(env.port, () => {
  console.log('----------------------------------------------------');
  console.log(' Sistema de Logistica - Rastreamento de Entregas');
  console.log(` Servidor rodando em http://localhost:${env.port}`);
  console.log(` Login padrao -> usuario: ${env.adminUser} | senha: ${env.adminPassword}`);
  console.log('----------------------------------------------------');
});
