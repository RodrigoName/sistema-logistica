import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { getDB } from '../db/database.js';
import { env } from '../config/env.js';

const router = Router();

router.post('/login', (req, res) => {
  const { usuario, senha } = req.body;

  if (!usuario || !senha) {
    return res.status(400).json({ erro: 'Informe usuario e senha.' });
  }

  const db = getDB();
  const registro = db.usuarios.find((u) => u.usuario === usuario);

  if (!registro || !bcrypt.compareSync(senha, registro.senhaHash)) {
    return res.status(401).json({ erro: 'Credenciais invalidas.' });
  }

  const token = jwt.sign(
    { id: registro.id, usuario: registro.usuario, nome: registro.nome },
    env.jwtSecret,
    { expiresIn: '8h' }
  );

  res.json({ token, usuario: { id: registro.id, usuario: registro.usuario, nome: registro.nome } });
});

export default router;
