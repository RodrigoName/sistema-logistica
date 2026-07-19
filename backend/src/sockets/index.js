/**
 * Eventos de tempo real:
 *  - cliente entra na "sala" de uma entrega especifica para receber
 *    apenas as atualizacoes daquele pedido (padrao usado por apps de
 *    rastreamento reais para escalar com muitos usuarios simultaneos)
 *  - 'entrega:atualizada' -> mudou status ou posicao do motorista
 *  - 'entrega:nova'       -> nova entrega criada (usado no painel admin)
 *  - 'motorista:posicao'  -> posicao de qualquer motorista mudou
 */
export function configurarSockets(io) {
  io.on('connection', (socket) => {
    socket.on('entrega:acompanhar', (entregaId) => {
      socket.join(`entrega:${entregaId}`);
    });

    socket.on('entrega:parar_acompanhar', (entregaId) => {
      socket.leave(`entrega:${entregaId}`);
    });

    socket.on('disconnect', () => {
      // limpeza automatica feita pelo socket.io
    });
  });
}
