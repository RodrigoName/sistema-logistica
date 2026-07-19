/* ==========================================================================
   LogiTrack — front-end (vanilla JS + Leaflet + Socket.IO)
   ========================================================================== */

const API = '/api';
let token = localStorage.getItem('logitrack_token') || null;
let entregas = [];
let motoristas = [];
let entregaSelecionadaId = null;
let filtroAtual = 'todos';
let novoPontoEtapa = 0; // 0 = aguardando clique de origem, 1 = aguardando destino

const socket = io();

/* ---------------------------------------------------------------------- */
/* Utilidades de UI                                                        */
/* ---------------------------------------------------------------------- */

function formatarStatus(status) {
  return status.replace('_', ' ');
}

function pillHtml(status) {
  return `<span class="status-pill status-${status}">${formatarStatus(status)}</span>`;
}

function formatarData(iso) {
  return new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

function cabecalhosAuth() {
  return { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
}

async function chamarApi(caminho, opcoes = {}) {
  const resp = await fetch(`${API}${caminho}`, opcoes);
  const dados = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new Error(dados.erro || 'Erro inesperado na API.');
  return dados;
}

/* ---------------------------------------------------------------------- */
/* Navegação por abas                                                      */
/* ---------------------------------------------------------------------- */

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(`view-${btn.dataset.tab}`).classList.add('active');
    if (btn.dataset.tab === 'painel' && mapaPainel) setTimeout(() => mapaPainel.invalidateSize(), 50);
  });
});

/* ---------------------------------------------------------------------- */
/* Autenticação                                                            */
/* ---------------------------------------------------------------------- */

function atualizarSessaoUI() {
  const label = document.getElementById('sessionLabel');
  const btnSair = document.getElementById('btnSair');
  const loginBox = document.getElementById('loginBox');
  const painelConteudo = document.getElementById('painelConteudo');

  if (token) {
    label.textContent = 'sessão ativa';
    btnSair.classList.remove('hidden');
    loginBox.classList.add('hidden');
    painelConteudo.classList.remove('hidden');
    carregarPainel();
  } else {
    label.textContent = 'não autenticado';
    btnSair.classList.add('hidden');
    loginBox.classList.remove('hidden');
    painelConteudo.classList.add('hidden');
  }
}

document.getElementById('formLogin').addEventListener('submit', async (e) => {
  e.preventDefault();
  const usuario = document.getElementById('loginUsuario').value;
  const senha = document.getElementById('loginSenha').value;
  const erroEl = document.getElementById('loginErro');
  erroEl.classList.add('hidden');

  try {
    const dados = await chamarApi('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ usuario, senha }),
    });
    token = dados.token;
    localStorage.setItem('logitrack_token', token);
    atualizarSessaoUI();
  } catch (erro) {
    erroEl.textContent = erro.message;
    erroEl.classList.remove('hidden');
  }
});

document.getElementById('btnSair').addEventListener('click', () => {
  token = null;
  localStorage.removeItem('logitrack_token');
  atualizarSessaoUI();
});

/* ---------------------------------------------------------------------- */
/* Mapa do painel                                                          */
/* ---------------------------------------------------------------------- */

const mapaPainel = L.map('mapaPainel', { zoomControl: true }).setView([-23.5613, -46.6565], 11);
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  attribution: '&copy; OpenStreetMap contributors',
  maxZoom: 19,
}).addTo(mapaPainel);

const camadaRotas = L.layerGroup().addTo(mapaPainel);
const camadaMotoristas = L.layerGroup().addTo(mapaPainel);
const marcadoresMotoristas = new Map();

let marcadoresNovaEntrega = [];
mapaPainel.on('click', (e) => {
  if (document.getElementById('modalNovaEntrega').classList.contains('hidden')) return;
  const { lat, lng } = e.latlng;

  if (novoPontoEtapa === 0) {
    document.getElementById('fOrigemLat').value = lat.toFixed(6);
    document.getElementById('fOrigemLng').value = lng.toFixed(6);
    novoPontoEtapa = 1;
  } else {
    document.getElementById('fDestinoLat').value = lat.toFixed(6);
    document.getElementById('fDestinoLng').value = lng.toFixed(6);
    novoPontoEtapa = 0;
  }

  const marcador = L.circleMarker([lat, lng], { radius: 6, color: '#3ddc97' }).addTo(mapaPainel);
  marcadoresNovaEntrega.push(marcador);
});

function iconeMotorista() {
  return L.divIcon({ className: '', html: '<div class="marcador-motorista"></div>', iconSize: [16, 16] });
}

function renderizarMotoristaNoMapa(motorista) {
  let marcador = marcadoresMotoristas.get(motorista.id);
  if (!marcador) {
    marcador = L.marker([motorista.lat, motorista.lng], { icon: iconeMotorista() })
      .bindTooltip(motorista.nome)
      .addTo(camadaMotoristas);
    marcadoresMotoristas.set(motorista.id, marcador);
  } else {
    marcador.setLatLng([motorista.lat, motorista.lng]);
  }
}

function desenharRotaEntrega(entrega, destacar = false) {
  camadaRotas.clearLayers();
  if (!entrega.coordenadas?.length) return;

  const latlngs = entrega.coordenadas.map((p) => [p.lat, p.lng]);
  L.polyline(latlngs, { color: destacar ? '#3ddc97' : '#5aa9ff', weight: destacar ? 4 : 3, opacity: 0.85 }).addTo(camadaRotas);
  L.marker(latlngs[0]).bindTooltip('Origem').addTo(camadaRotas);
  L.marker(latlngs[latlngs.length - 1]).bindTooltip('Destino').addTo(camadaRotas);
  mapaPainel.fitBounds(latlngs, { padding: [40, 40] });
}

/* ---------------------------------------------------------------------- */
/* Carregamento do painel                                                  */
/* ---------------------------------------------------------------------- */

async function carregarPainel() {
  try {
    [entregas, motoristas] = await Promise.all([
      chamarApi('/entregas', { headers: cabecalhosAuth() }),
      chamarApi('/motoristas', { headers: cabecalhosAuth() }),
    ]);
    motoristas.forEach(renderizarMotoristaNoMapa);
    renderizarLista();
    preencherSelectMotoristas();
  } catch (erro) {
    console.error(erro);
  }
}

function preencherSelectMotoristas() {
  const select = document.getElementById('fMotorista');
  select.innerHTML = motoristas
    .map((m) => `<option value="${m.id}">${m.nome} — ${m.veiculo}</option>`)
    .join('');
}

function renderizarLista() {
  const container = document.getElementById('listaEntregas');
  const filtradas = entregas.filter((e) => filtroAtual === 'todos' || e.status === filtroAtual);

  if (!filtradas.length) {
    container.innerHTML = '<p class="muted small pad">Nenhuma entrega neste filtro.</p>';
    return;
  }

  container.innerHTML = filtradas
    .map(
      (e) => `
      <div class="entrega-card ${e.id === entregaSelecionadaId ? 'selecionada' : ''}" data-id="${e.id}">
        <span class="codigo">${e.codigoRastreio}</span>
        <p class="cliente">${e.cliente}</p>
        ${pillHtml(e.status)}
      </div>`
    )
    .join('');

  container.querySelectorAll('.entrega-card').forEach((card) => {
    card.addEventListener('click', () => selecionarEntrega(card.dataset.id));
  });
}

document.querySelectorAll('.filtro-chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    document.querySelectorAll('.filtro-chip').forEach((c) => c.classList.remove('active'));
    chip.classList.add('active');
    filtroAtual = chip.dataset.status;
    renderizarLista();
  });
});

function selecionarEntrega(id) {
  entregaSelecionadaId = id;
  const entrega = entregas.find((e) => e.id === id);
  if (!entrega) return;

  renderizarLista();
  desenharRotaEntrega(entrega, entrega.status === 'em_transito');

  document.getElementById('detalheEntrega').classList.remove('hidden');
  document.getElementById('detCodigo').textContent = entrega.codigoRastreio;
  document.getElementById('detCliente').textContent = entrega.cliente;
  document.getElementById('detStatus').outerHTML = pillHtml(entrega.status).replace('span', 'span id="detStatus"');
  document.getElementById('detDistancia').textContent = `${entrega.distanciaKm} km`;
  document.getElementById('detDuracao').textContent = `${entrega.duracaoMin} min`;
  document.getElementById('detNovoStatus').value = entrega.status;

  socket.emit('entrega:acompanhar', entrega.id);
}

document.getElementById('fecharDetalhe').addEventListener('click', () => {
  document.getElementById('detalheEntrega').classList.add('hidden');
  if (entregaSelecionadaId) socket.emit('entrega:parar_acompanhar', entregaSelecionadaId);
  entregaSelecionadaId = null;
  renderizarLista();
});

document.getElementById('btnAtualizarStatus').addEventListener('click', async () => {
  const novoStatus = document.getElementById('detNovoStatus').value;
  try {
    await chamarApi(`/entregas/${entregaSelecionadaId}/status`, {
      method: 'PATCH',
      headers: cabecalhosAuth(),
      body: JSON.stringify({ status: novoStatus }),
    });
    await carregarPainel();
  } catch (erro) {
    alert(erro.message);
  }
});

document.getElementById('btnIniciarSimulacao').addEventListener('click', async () => {
  try {
    await chamarApi(`/entregas/${entregaSelecionadaId}/simular`, {
      method: 'POST',
      headers: cabecalhosAuth(),
    });
  } catch (erro) {
    alert(erro.message);
  }
});

/* ---------------------------------------------------------------------- */
/* Modal de nova entrega                                                   */
/* ---------------------------------------------------------------------- */

document.getElementById('btnNovaEntrega').addEventListener('click', () => {
  marcadoresNovaEntrega.forEach((m) => mapaPainel.removeLayer(m));
  marcadoresNovaEntrega = [];
  novoPontoEtapa = 0;
  document.getElementById('formNovaEntrega').reset();
  document.getElementById('modalNovaEntrega').classList.remove('hidden');
});

document.getElementById('fecharModal').addEventListener('click', () => {
  document.getElementById('modalNovaEntrega').classList.add('hidden');
});

document.getElementById('formNovaEntrega').addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    cliente: document.getElementById('fCliente').value,
    motoristaId: document.getElementById('fMotorista').value,
    origem: {
      lat: parseFloat(document.getElementById('fOrigemLat').value),
      lng: parseFloat(document.getElementById('fOrigemLng').value),
      endereco: document.getElementById('fOrigemEnd').value,
    },
    destino: {
      lat: parseFloat(document.getElementById('fDestinoLat').value),
      lng: parseFloat(document.getElementById('fDestinoLng').value),
      endereco: document.getElementById('fDestinoEnd').value,
    },
  };

  try {
    await chamarApi('/entregas', { method: 'POST', headers: cabecalhosAuth(), body: JSON.stringify(payload) });
    document.getElementById('modalNovaEntrega').classList.add('hidden');
    marcadoresNovaEntrega.forEach((m) => mapaPainel.removeLayer(m));
    marcadoresNovaEntrega = [];
    await carregarPainel();
  } catch (erro) {
    alert(erro.message);
  }
});

/* ---------------------------------------------------------------------- */
/* Eventos em tempo real                                                   */
/* ---------------------------------------------------------------------- */

socket.on('entrega:atualizada', (entregaAtualizada) => {
  const idx = entregas.findIndex((e) => e.id === entregaAtualizada.id);
  if (idx >= 0) entregas[idx] = entregaAtualizada;
  renderizarLista();
  if (entregaAtualizada.id === entregaSelecionadaId) selecionarEntrega(entregaAtualizada.id);
});

socket.on('entrega:nova', () => carregarPainel());

socket.on('motorista:posicao', (motorista) => {
  const idx = motoristas.findIndex((m) => m.id === motorista.id);
  if (idx >= 0) motoristas[idx] = motorista;
  renderizarMotoristaNoMapa(motorista);
});

/* ---------------------------------------------------------------------- */
/* Rastreio público                                                        */
/* ---------------------------------------------------------------------- */

let mapaRastreio = null;
let marcadorMotoristaRastreio = null;

document.getElementById('formRastreio').addEventListener('submit', async (e) => {
  e.preventDefault();
  const codigo = document.getElementById('inputCodigo').value.trim().toUpperCase();
  const erroEl = document.getElementById('rastreioErro');
  erroEl.classList.add('hidden');

  try {
    const dados = await chamarApi(`/entregas/rastreio/${codigo}`);
    exibirResultadoRastreio(dados);
    socket.emit('entrega:acompanhar', dados.id || codigo);
  } catch (erro) {
    erroEl.textContent = erro.message;
    erroEl.classList.remove('hidden');
    document.getElementById('rastreioResultado').classList.add('hidden');
  }
});

function exibirResultadoRastreio(dados) {
  document.getElementById('rastreioResultado').classList.remove('hidden');
  document.getElementById('rCodigo').textContent = dados.codigoRastreio;
  document.getElementById('rStatus').outerHTML = pillHtml(dados.status).replace('span', 'span id="rStatus"');
  document.getElementById('rDistancia').textContent = `${dados.distanciaKm} km`;
  document.getElementById('rDuracao').textContent = `${dados.duracaoMin} min`;

  document.getElementById('rTimeline').innerHTML = dados.historico
    .map((h) => `<li>${formatarStatus(h.status)}<span class="quando">${formatarData(h.em)}</span></li>`)
    .join('');

  if (!mapaRastreio) {
    mapaRastreio = L.map('mapaRastreio').setView([dados.origem.lat, dados.origem.lng], 11);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(mapaRastreio);
  }

  mapaRastreio.eachLayer((layer) => {
    if (layer instanceof L.Polyline || layer instanceof L.Marker) mapaRastreio.removeLayer(layer);
  });

  const latlngs = dados.coordenadas.map((p) => [p.lat, p.lng]);
  L.polyline(latlngs, { color: '#5aa9ff', weight: 3 }).addTo(mapaRastreio);
  L.marker(latlngs[0]).bindTooltip('Origem').addTo(mapaRastreio);
  L.marker(latlngs[latlngs.length - 1]).bindTooltip('Destino').addTo(mapaRastreio);

  if (dados.posicaoAtual) {
    marcadorMotoristaRastreio = L.marker([dados.posicaoAtual.lat, dados.posicaoAtual.lng], { icon: iconeMotorista() })
      .bindTooltip('Motorista')
      .addTo(mapaRastreio);
  }

  mapaRastreio.fitBounds(latlngs, { padding: [30, 30] });
  setTimeout(() => mapaRastreio.invalidateSize(), 50);
}

socket.on('entrega:atualizada', (entrega) => {
  const codigoAtual = document.getElementById('rCodigo').textContent;
  if (entrega.codigoRastreio !== codigoAtual) return;
  document.getElementById('rStatus').outerHTML = pillHtml(entrega.status).replace('span', 'span id="rStatus"');
  document.getElementById('rTimeline').innerHTML = entrega.historico
    .map((h) => `<li>${formatarStatus(h.status)}<span class="quando">${formatarData(h.em)}</span></li>`)
    .join('');
  if (marcadorMotoristaRastreio && entrega.coordenadas?.[entrega.progresso]) {
    const p = entrega.coordenadas[entrega.progresso];
    marcadorMotoristaRastreio.setLatLng([p.lat, p.lng]);
  }
});

/* ---------------------------------------------------------------------- */
/* Inicialização                                                           */
/* ---------------------------------------------------------------------- */

atualizarSessaoUI();
