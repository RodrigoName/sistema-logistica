import { v4 as uuid } from 'uuid';
import { resetDB, saveDB } from './database.js';
import { calcularRota } from '../services/routeService.js';

// Alguns pontos reais de Sao Paulo/SP para deixar a demonstracao realista
const PONTOS = {
  centroSP: { lat: -23.5505, lng: -46.6333, endereco: 'Praca da Se, Sao Paulo - SP' },
  paulista: { lat: -23.5613, lng: -46.6565, endereco: 'Av. Paulista, Sao Paulo - SP' },
  moema: { lat: -23.6003, lng: -46.6658, endereco: 'Moema, Sao Paulo - SP' },
  guarulhos: { lat: -23.4543, lng: -46.5337, endereco: 'Guarulhos - SP' },
  abc: { lat: -23.6817, lng: -46.5432, endereco: 'Santo Andre - SP' },
  osasco: { lat: -23.5324, lng: -46.7916, endereco: 'Osasco - SP' },
};

function gerarCodigoRastreio() {
  return 'BR' + Math.floor(100000000 + Math.random() * 900000000) + 'X';
}

async function seed() {
  const db = resetDB();

  db.motoristas = [
    {
      id: uuid(),
      nome: 'Carlos Souza',
      veiculo: 'Moto - Honda CG 160',
      placa: 'ABC1D23',
      telefone: '(11) 98888-0001',
      status: 'disponivel',
      lat: PONTOS.centroSP.lat,
      lng: PONTOS.centroSP.lng,
      atualizadoEm: new Date().toISOString(),
    },
    {
      id: uuid(),
      nome: 'Marcia Lima',
      veiculo: 'Van - Fiat Fiorino',
      placa: 'XYZ9E88',
      telefone: '(11) 98888-0002',
      status: 'disponivel',
      lat: PONTOS.paulista.lat,
      lng: PONTOS.paulista.lng,
      atualizadoEm: new Date().toISOString(),
    },
    {
      id: uuid(),
      nome: 'Joao Pereira',
      veiculo: 'Caminhao 3/4 - VW Delivery',
      placa: 'JJP4K11',
      telefone: '(11) 98888-0003',
      status: 'disponivel',
      lat: PONTOS.abc.lat,
      lng: PONTOS.abc.lng,
      atualizadoEm: new Date().toISOString(),
    },
  ];

  const pares = [
    { origem: PONTOS.centroSP, destino: PONTOS.moema, motoristaIdx: 0, status: 'em_transito' },
    { origem: PONTOS.paulista, destino: PONTOS.guarulhos, motoristaIdx: 1, status: 'coletado' },
    { origem: PONTOS.abc, destino: PONTOS.osasco, motoristaIdx: 2, status: 'pendente' },
  ];

  db.entregas = [];
  for (const par of pares) {
    const rota = await calcularRota(par.origem, par.destino);
    const agora = new Date().toISOString();
    db.entregas.push({
      id: uuid(),
      codigoRastreio: gerarCodigoRastreio(),
      motoristaId: db.motoristas[par.motoristaIdx].id,
      cliente: 'Cliente Demonstracao',
      origem: par.origem,
      destino: par.destino,
      status: par.status,
      distanciaKm: rota.distanciaKm,
      duracaoMin: rota.duracaoMin,
      coordenadas: rota.coordenadas,
      progresso: par.status === 'em_transito' ? 4 : 0,
      historico: [{ status: 'pendente', em: agora }],
      criadoEm: agora,
      atualizadoEm: agora,
    });
  }

  saveDB(db);
  console.log('Banco de dados populado com dados de demonstracao em backend/data/db.json');
}

seed();
