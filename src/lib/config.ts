import Constants from 'expo-constants';

/**
 * Em desenvolvimento no celular, "localhost" é o próprio aparelho. Sem EXPO_PUBLIC_API_URL,
 * usamos o IP da máquina que roda o Metro (o mesmo do QR code) na porta do backend.
 */
function devMachineUrl(): string | null {
  const hostUri = Constants.expoConfig?.hostUri; // "192.168.0.10:8081"
  if (!hostUri) return null;
  return `http://${hostUri.split(':')[0]}:8080`;
}

// tira a barra final para não gerar "//auth/login"
export const API_BASE_URL = (
  process.env.EXPO_PUBLIC_API_URL || devMachineUrl() || 'http://localhost:8080'
).replace(/\/+$/, '');

/**
 * URL completa de um arquivo servido pela API (ex.: a foto de perfil, "/users/ana/avatar?v=123").
 * Só aceita caminho relativo à raiz: "//outro.site/x" ou "https://..." apontaria para outro domínio.
 */
export function apiAssetUrl(path: string | null | undefined): string | null {
  if (!path || !path.startsWith('/') || path.startsWith('//')) return null;
  return `${API_BASE_URL}${path}`;
}

/** endereço do Nitrate web, para compartilhar links; sem ele, compartilha só o texto */
export const WEB_URL = process.env.EXPO_PUBLIC_WEB_URL?.replace(/\/+$/, '') || null;

/**
 * ID do app na Meta (developers.facebook.com), exigido pelo Instagram para abrir o Stories
 * já com a figurinha. Sem ele, a figurinha vai pela folha de compartilhar do sistema.
 */
export const FACEBOOK_APP_ID = process.env.EXPO_PUBLIC_FACEBOOK_APP_ID || null;
