import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import { getDB, saveDB } from '../db/database.js';
import { autenticar } from '../middleware/auth.js';

export default function motoristasRouter(io) {
  const router = Router();

  router.get('/', autenticar, (req, res) => {
    const db = getDB();
    res.json(db.motoristas);
  });

  router.post('/', autenticar, (req, res) => {
    const { nome, veiculo, placa, telefone, lat, lng } = req.body;
    if (!nome || !veiculo) {
      return res.status(400).json({ erro: 'Nome e veiculo sao obrigatorios.' });
    }

    const db = getDB();
    const motorista = {
      id: uuid(),
      nome,
      veiculo,
      placa: placa || '',
      telefone: telefone || '',
      status: 'disponivel',
      lat: lat ?? -23.5505,
      lng: lng ?? -46.6333,
      atualizadoEm: new Date().toISOString(),
    };
    db.motoristas.push(motorista);
    saveDB(db);
    res.status(201).json(motorista);
  });

  // Endpoint que o app do motorista chamaria periodicamente com o GPS real
  router.patch('/:id/localizacao', autenticar, (req, res) => {
    const { lat, lng } = req.body;
    if (typeof lat !== 'number' || typeof lng !== 'number') {
      return res.status(400).json({ erro: 'lat e lng devem ser numeros.' });
    }

    const db = getDB();
    const motorista = db.motoristas.find((m) => m.id === req.params.id);
    if (!motorista) return res.status(404).json({ erro: 'Motorista nao encontrado.' });

    motorista.lat = lat;
    motorista.lng = lng;
    motorista.atualizadoEm = new Date().toISOString();
    saveDB(db);

    io.emit('motorista:posicao', motorista);
    res.json(motorista);
  });

  return router;
}
