import { getDB, saveDB } from '../db/database.js';

// Guarda os intervalos ativos por id de entrega, para permitir parar/reiniciar
const simulacoesAtivas = new Map();

const INTERVALO_MS = 1800;

/**
 * Simula o deslocamento de um motorista ao longo da rota calculada,
 * emitindo eventos de socket em tempo real e atualizando o status
 * da entrega automaticamente conforme o progresso (igual a um app
 * de logistica real faria a partir do GPS do motorista).
 */
export function iniciarSimulacao(entregaId, io) {
  if (simulacoesAtivas.has(entregaId)) return; // ja em andamento

  const intervalo = setInterval(() => {
    const db = getDB();
    const entrega = db.entregas.find((e) => e.id === entregaId);

    if (!entrega || entrega.status === 'entregue' || entrega.status === 'cancelado') {
      pararSimulacao(entregaId);
      return;
    }

    const totalPontos = entrega.coordenadas.length;
    entrega.progresso = Math.min((entrega.progresso ?? 0) + 1, totalPontos - 1);
    const pontoAtual = entrega.coordenadas[entrega.progresso];

    const motorista = db.motoristas.find((m) => m.id === entrega.motoristaId);
    if (motorista) {
      motorista.lat = pontoAtual.lat;
      motorista.lng = pontoAtual.lng;
      motorista.status = 'em_rota';
      motorista.atualizadoEm = new Date().toISOString();
    }

    // Transicoes automaticas de status conforme o avanco na rota
    if (entrega.status === 'pendente') {
      atualizarStatus(entrega, 'coletado');
    } else if (entrega.progresso > 1 && entrega.status === 'coletado') {
      atualizarStatus(entrega, 'em_transito');
    }

    if (entrega.progresso >= totalPontos - 1) {
      atualizarStatus(entrega, 'entregue');
      if (motorista) motorista.status = 'disponivel';
      saveDB(db);
      io.to(`entrega:${entrega.id}`).emit('entrega:atualizada', entrega);
      io.emit('motorista:posicao', motorista);
      pararSimulacao(entregaId);
      return;
    }

    entrega.atualizadoEm = new Date().toISOString();
    saveDB(db);

    io.to(`entrega:${entrega.id}`).emit('entrega:atualizada', entrega);
    if (motorista) io.emit('motorista:posicao', motorista);
  }, INTERVALO_MS);

  simulacoesAtivas.set(entregaId, intervalo);
}

function atualizarStatus(entrega, novoStatus) {
  entrega.status = novoStatus;
  entrega.historico.push({ status: novoStatus, em: new Date().toISOString() });
}

export function pararSimulacao(entregaId) {
  const intervalo = simulacoesAtivas.get(entregaId);
  if (intervalo) {
    clearInterval(intervalo);
    simulacoesAtivas.delete(entregaId);
  }
}
