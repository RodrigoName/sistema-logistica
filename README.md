# 🚚 LogiTrack — Sistema de Logística (Rastreamento de Entregas)

![Node](https://img.shields.io/badge/Node.js-18%2B-3ddc97?style=flat-square&logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-4-000000?style=flat-square&logo=express)
![Socket.IO](https://img.shields.io/badge/Socket.IO-tempo%20real-black?style=flat-square&logo=socket.io)
![Mapbox](https://img.shields.io/badge/Mapbox-rotas-5aa9ff?style=flat-square&logo=mapbox)
![License](https://img.shields.io/badge/license-MIT-blue?style=flat-square)

Sistema completo de **rastreamento de entregas em tempo real**, com atualização de geolocalização do motorista, **cálculo de rota** (integração com a Mapbox Directions API) e **gestão de status de entrega** — o tipo de solução usada internamente por transportadoras e e-commerces para dar visibilidade de "onde está meu pedido" tanto para o time de operação quanto para o cliente final.

> Desenvolvido por **Rodrigo Ferreira da Silva** como projeto de portfólio, com arquitetura e decisões técnicas pensadas para refletir um cenário de produção real.

---

## 📸 Demonstração

> Substitua esta seção por um GIF/vídeo curto do sistema em uso — é o que mais chama atenção de recrutadores.
> Sugestão: grave a tela criando uma entrega, clicando em **"Simular rastreamento"** e mostrando o marcador do motorista se movendo em tempo real no mapa.

`docs/demo.gif` (adicione o arquivo aqui)

---

## 💡 Por que este projeto importa

Empresas de e-commerce e transportadoras dependem de visibilidade logística para reduzir chamados de suporte ("cadê meu pedido?"), otimizar rotas e tomar decisões operacionais. Este projeto simula esse núcleo de valor:

- **Rastreamento em tempo real** do motorista via WebSockets (Socket.IO)
- **Cálculo de rota** com distância e tempo estimado (Mapbox Directions API, com fallback geográfico local caso não haja chave configurada)
- **Máquina de status da entrega** (`pendente → coletado → em_transito → entregue`, com opção de `cancelado`) e histórico auditável
- **Página pública de rastreio** por código, no padrão dos Correios/transportadoras
- **Painel de despacho** para a operação acompanhar todas as entregas e motoristas no mapa

---

## 🧱 Arquitetura

```mermaid
flowchart LR
    subgraph Cliente["Navegador"]
        A[Painel de Despacho] 
        B[Página de Rastreio Público]
    end

    subgraph Servidor["Node.js / Express"]
        C[REST API]
        D[Socket.IO]
        E[Route Service<br/>Mapbox / Fallback]
        F[Simulator Service<br/>simula GPS do motorista]
    end

    G[(Banco de dados<br/>JSON file-based)]

    A -- HTTP + WebSocket --> C
    A -- WebSocket --> D
    B -- HTTP + WebSocket --> C
    C --> E
    C --> G
    F --> G
    F -- emite posição --> D
    D -- atualização em tempo real --> A
    D -- atualização em tempo real --> B
```

**Decisões técnicas relevantes:**

- **Persistência em arquivo JSON**: escolhida deliberadamente para que qualquer pessoa consiga clonar o repositório e rodar com `npm install && npm start`, sem precisar instalar/configurar um banco de dados. A camada de acesso a dados (`db/database.js`) é isolada, então trocar por PostgreSQL/MongoDB em produção é uma tarefa localizada.
- **Fallback de rota sem Mapbox**: se `MAPBOX_TOKEN` não estiver configurado, o serviço calcula distância via fórmula de Haversine e interpola uma rota aproximada — o sistema funciona 100% offline para fins de demonstração, e passa a usar rotas reais assim que uma chave é adicionada.
- **Simulador de GPS**: como não há motoristas reais com celular rodando o app, um serviço simula o deslocamento ao longo da rota calculada, emitindo eventos via WebSocket exatamente como um app mobile de campo faria.

---

## 🛠️ Tecnologias

**Backend:** Node.js, Express, Socket.IO, JWT (autenticação), bcryptjs
**Frontend:** HTML/CSS/JS puro (sem build step), Leaflet.js (mapas com OpenStreetMap), Socket.IO Client
**Integrações:** Mapbox Directions API (opcional)
**Infra:** Docker / docker-compose

---

## 🚀 Como rodar localmente

### Pré-requisitos
- Node.js 18 ou superior

### Passo a passo

```bash
# 1. Clone o repositório
git clone https://github.com/rodrigofsilva/logitrack.git
cd logitrack

# 2. Configure as variáveis de ambiente
cp backend/.env.example backend/.env
# (opcional) adicione seu MAPBOX_TOKEN em backend/.env para rotas reais

# 3. Instale as dependências
cd backend
npm install

# 4. Rode o servidor (o backend também serve o frontend)
npm start
```

Acesse **http://localhost:4000**

- **Login do painel:** `admin` / `admin123`
- Ao iniciar, o sistema já vem com motoristas e entregas de demonstração (veja `src/db/seed.js`)
- Selecione uma entrega no painel e clique em **"Simular rastreamento"** para ver o motorista se movendo em tempo real no mapa

### Rodando com Docker

```bash
docker compose up --build
```

### Recriando os dados de demonstração

```bash
cd backend
npm run seed
```

---

## 📡 Documentação da API

| Método | Rota                              | Autenticação | Descrição                                             |
|--------|------------------------------------|:------------:|--------------------------------------------------------|
| POST   | `/api/auth/login`                  | não          | Login e emissão de token JWT                           |
| GET    | `/api/entregas`                    | sim          | Lista todas as entregas                                 |
| GET    | `/api/entregas/:id`                | sim          | Detalhes de uma entrega                                 |
| GET    | `/api/entregas/rastreio/:codigo`   | não          | Rastreio público por código de entrega                  |
| POST   | `/api/entregas`                    | sim          | Cria uma entrega e calcula a rota automaticamente        |
| PATCH  | `/api/entregas/:id/status`         | sim          | Atualiza o status (pendente/coletado/em_transito/…)      |
| POST   | `/api/entregas/:id/simular`        | sim          | Inicia a simulação de deslocamento do motorista          |
| GET    | `/api/motoristas`                  | sim          | Lista motoristas                                         |
| POST   | `/api/motoristas`                  | sim          | Cadastra um motorista                                    |
| PATCH  | `/api/motoristas/:id/localizacao`  | sim          | Atualiza a geolocalização (usado pelo app do motorista)  |

Rotas autenticadas exigem o header `Authorization: Bearer <token>` obtido no login.

### Eventos WebSocket (Socket.IO)

| Evento                     | Direção            | Descrição                                   |
|-----------------------------|---------------------|-----------------------------------------------|
| `entrega:acompanhar`       | cliente → servidor | Entra na "sala" de uma entrega específica     |
| `entrega:atualizada`       | servidor → cliente | Status ou posição da entrega mudaram          |
| `entrega:nova`             | servidor → cliente | Uma nova entrega foi criada                   |
| `motorista:posicao`        | servidor → cliente | Posição de um motorista foi atualizada        |

---

## 🗺️ Configurando rotas reais com Mapbox

1. Crie uma conta gratuita em [mapbox.com](https://account.mapbox.com/access-tokens/)
2. Copie seu *access token*
3. Adicione em `backend/.env`:
   ```
   MAPBOX_TOKEN=seu_token_aqui
   ```
4. Reinicie o servidor — as novas entregas passarão a usar rotas reais (seguindo as vias) em vez do cálculo aproximado

---

## 🗂️ Estrutura do projeto

```
logitrack/
├── backend/
│   ├── src/
│   │   ├── config/        # variáveis de ambiente
│   │   ├── db/            # persistência + seed de demonstração
│   │   ├── middleware/     # autenticação JWT
│   │   ├── routes/         # endpoints REST
│   │   ├── services/       # geo, cálculo de rota, simulador de GPS
│   │   ├── sockets/        # eventos em tempo real
│   │   └── server.js
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── main.js         # painel + rastreio + mapa + socket.io
│   │   └── style.css
│   └── index.html
├── docker-compose.yml
├── Dockerfile
└── README.md
```

---

## 🧭 Roadmap (próximos passos)

- [ ] Autenticação por perfil (admin, operador, motorista)
- [ ] App do motorista em React Native enviando GPS real
- [ ] Otimização de múltiplas paradas (VRP — problema do caixeiro viajante)
- [ ] Notificações por e-mail/WhatsApp em cada mudança de status
- [ ] Migração da persistência para PostgreSQL com Prisma
- [ ] Testes automatizados (Jest + Supertest)

---

## 👤 Autor

**Rodrigo Ferreira da Silva**
Desenvolvedor Full Stack

- LinkedIn: adicione seu link aqui
- GitHub: adicione seu link aqui
- E-mail: adicione seu e-mail aqui

Se este projeto foi útil ou você tem uma vaga que combine com este perfil, entre em contato! 🚀

---

## 📄 Licença

Distribuído sob a licença MIT. Veja [LICENSE](./LICENSE) para mais detalhes.
