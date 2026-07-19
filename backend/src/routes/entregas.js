import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import { getDB, saveDB } from '../db/database.js';
import { autenticar } from '../middleware/auth.js';
import { calcularRota } from '../services/routeService.js';
import { iniciarSimulacao, pararSimulacao } from '../services/simulatorService.js';

const STATUS_VALIDOS = ['pendente', 'coletado', 'em_transito', 'entregue', 'cancelado'];

function gerarCodigoRastreio() {
  return 'BR' + Math.floor(100000000 + Math.random() * 900000000) + 'X';
}

export default function entregasRouter(io) {
  const router = Router();

  // Listagem (painel administrativo)
  router.get('/', autenticar, (req, res) => {
    const db = getDB();
    res.json(db.entregas.sort((a, b) => new Date(b.criadoEm) - new Date(a.criadoEm)));
  });

  router.get('/:id', autenticar, (req, res) => {
    const db = getDB();
    const entrega = db.entregas.find((e) => e.id === req.params.id);
    if (!entrega) return res.status(404).json({ erro: 'Entrega nao encontrada.' });
    res.json(entrega);
  });

  // Rastreamento publico (o cliente final usa isso, sem login)
  router.get('/rastreio/:codigo', (req, res) => {
    const db = getDB();
    const entrega = db.entregas.find((e) => e.codigoRastreio === req.params.codigo);
    if (!entrega) return res.status(404).json({ erro: 'Codigo de rastreio nao encontrado.' });

    const motorista = db.motoristas.find((m) => m.id === entrega.motoristaId);
    res.json({
      codigoRastreio: entrega.codigoRastreio,
      status: entrega.status,
      origem: entrega.origem,
      destino: entrega.destino,
      distanciaKm: entrega.distanciaKm,
      duracaoMin: entrega.duracaoMin,
      coordenadas: entrega.coordenadas,
      historico: entrega.historico,
      posicaoAtual: motorista ? { lat: motorista.lat, lng: motorista.lng } : null,
      atualizadoEm: entrega.atualizadoEm,
    });
  });

  // Criacao de uma nova entrega -> calcula rota automaticamente
  router.post('/', autenticar, async (req, res) => {
    const { cliente, motoristaId, origem, destino } = req.body;

    if (!origem?.lat || !destino?.lat) {
      return res.status(400).json({ erro: 'Origem e destino (lat/lng) sao obrigatorios.' });
    }

    const rota = await calcularRota(origem, destino);
    const agora = new Date().toISOString();

    const db = getDB();
    const entrega = {
      id: uuid(),
      codigoRastreio: gerarCodigoRastreio(),
      motoristaId: motoristaId || null,
      cliente: cliente || 'Cliente nao informado',
      origem,
      destino,
      status: 'pendente',
      distanciaKm: rota.distanciaKm,
      duracaoMin: rota.duracaoMin,
      coordenadas: rota.coordenadas,
      progresso: 0,
      historico: [{ status: 'pendente', em: agora }],
      criadoEm: agora,
      atualizadoEm: agora,
    };

    db.entregas.push(entrega);
    saveDB(db);

    io.emit('entrega:nova', entrega);
    res.status(201).json(entrega);
  });

  // Atualizacao manual de status (ex: coletado, cancelado)
  router.patch('/:id/status', autenticar, (req, res) => {
    const { status } = req.body;
    if (!STATUS_VALIDOS.includes(status)) {
      return res.status(400).json({ erro: `Status invalido. Use um de: ${STATUS_VALIDOS.join(', ')}` });
    }

    const db = getDB();
    const entrega = db.entregas.find((e) => e.id === req.params.id);
    if (!entrega) return res.status(404).json({ erro: 'Entrega nao encontrada.' });

    entrega.status = status;
    entrega.atualizadoEm = new Date().toISOString();
    entrega.historico.push({ status, em: entrega.atualizadoEm });

    if (status === 'cancelado' || status === 'entregue') {
      pararSimulacao(entrega.id);
    }

    saveDB(db);
    io.to(`entrega:${entrega.id}`).emit('entrega:atualizada', entrega);
    res.json(entrega);
  });

  // Dispara a simulacao de movimentacao do motorista em tempo real
  router.post('/:id/simular', autenticar, (req, res) => {
    const db = getDB();
    const entrega = db.entregas.find((e) => e.id === req.params.id);
    if (!entrega) return res.status(404).json({ erro: 'Entrega nao encontrada.' });
    if (!entrega.motoristaId) {
      return res.status(400).json({ erro: 'Atribua um motorista antes de iniciar a simulacao.' });
    }

    iniciarSimulacao(entrega.id, io);
    res.json({ mensagem: 'Simulacao de rastreamento iniciada.', entregaId: entrega.id });
  });

  return router;
}
