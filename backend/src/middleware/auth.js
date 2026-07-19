import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export function autenticar(req, res, next) {
  const cabecalho = req.headers.authorization || '';
  const token = cabecalho.startsWith('Bearer ') ? cabecalho.slice(7) : null;

  if (!token) {
    return res.status(401).json({ erro: 'Token de acesso nao informado.' });
  }

  try {
    const payload = jwt.verify(token, env.jwtSecret);
    req.usuario = payload;
    next();
  } catch (erro) {
    return res.status(401).json({ erro: 'Token invalido ou expirado.' });
  }
}
