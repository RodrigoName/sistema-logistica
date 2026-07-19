import { env } from '../config/env.js';
import { haversineKm, interpolarRota } from './geo.js';

/**
 * Calcula distancia, duracao estimada e a geometria da rota entre dois pontos.
 *
 * Se houver um MAPBOX_TOKEN configurado, usa a Mapbox Directions API
 * (rota real seguindo as vias). Caso contrario, cai para um calculo
 * alternativo local (Haversine + interpolacao linear), garantindo que o
 * projeto funcione integralmente sem nenhuma chave de API paga/externa -
 * essencial para quem for clonar o repositorio e testar rapidamente.
 *
 * @param {{lat:number, lng:number}} origem
 * @param {{lat:number, lng:number}} destino
 */
export async function calcularRota(origem, destino) {
  if (env.mapboxToken) {
    try {
      const url =
        `https://api.mapbox.com/directions/v5/mapbox/driving/` +
        `${origem.lng},${origem.lat};${destino.lng},${destino.lat}` +
        `?geometries=geojson&overview=full&access_token=${env.mapboxToken}`;

      const resposta = await fetch(url);
      const dados = await resposta.json();
      const rota = dados?.routes?.[0];

      if (rota) {
        return {
          distanciaKm: Number((rota.distance / 1000).toFixed(2)),
          duracaoMin: Math.round(rota.duration / 60),
          coordenadas: rota.geometry.coordinates.map(([lng, lat]) => ({ lat, lng })),
          provedor: 'mapbox',
        };
      }
    } catch (erro) {
      console.warn('[routeService] Falha ao consultar a Mapbox Directions API, usando fallback local:', erro.message);
    }
  }

  const distanciaKm = haversineKm(origem.lat, origem.lng, destino.lat, destino.lng);
  const velocidadeMediaKmH = 38; // media urbana considerando transito
  const duracaoMin = Math.max(5, Math.round((distanciaKm / velocidadeMediaKmH) * 60));
  const coordenadas = interpolarRota(origem, destino, 24);

  return {
    distanciaKm: Number(distanciaKm.toFixed(2)),
    duracaoMin,
    coordenadas,
    provedor: 'fallback-haversine',
  };
}
