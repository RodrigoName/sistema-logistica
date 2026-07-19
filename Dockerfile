# Imagem unica: backend Express serve tambem o frontend estatico
FROM node:18-alpine

WORKDIR /app

COPY backend/package.json ./backend/package.json
RUN cd backend && npm install --omit=dev

COPY backend ./backend
COPY frontend ./frontend

WORKDIR /app/backend
EXPOSE 4000

CMD ["node", "src/server.js"]
