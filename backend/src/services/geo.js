/**
 * Calcula a distancia em km entre duas coordenadas usando a formula de Haversine.
 */
export function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371; // raio da Terra em km
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function toRad(graus) {
  return (graus * Math.PI) / 180;
}

/**
 * Gera pontos intermediarios em linha reta entre origem e destino.
 * Usado como plano B quando nao ha um token do Mapbox configurado,
 * simulando uma rota para fins de demonstracao/visualizacao no mapa.
 */
export function interpolarRota(origem, destino, passos = 24) {
  const pontos = [];
  for (let i = 0; i <= passos; i++) {
    const fracao = i / passos;
    pontos.push({
      lat: origem.lat + (destino.lat - origem.lat) * fracao,
      lng: origem.lng + (destino.lng - origem.lng) * fracao,
    });
  }
  return pontos;
}
