import Redis from 'ioredis';
import { env } from './env.js';

// URL do Redis obtida pelas variáveis de ambiente
const redisUrl = new URL(env.redisUrl);

// Configuração compartilhada entre os clientes Redis
const redisOptions = {
  lazyConnect: false,
  maxRetriesPerRequest: 3,

  // TLS SNI obrigatório para conexões com o Layerbase
  ...(redisUrl.protocol === 'rediss:' && {
    tls: {
      servername: redisUrl.hostname
    }
  }),

  // Reconexão automática com intervalo progressivo
  retryStrategy(times) {
    return Math.min(times * 500, 5000);
  },

  connectTimeout: 10000
};

// Cliente principal: cache, geo, locks e sets
export const redis = new Redis(env.redisUrl, redisOptions);

// Cliente dedicado à publicação de eventos
export const redisPub = new Redis(env.redisUrl, redisOptions);

// Cliente dedicado à assinatura de eventos
export const redisSub = new Redis(env.redisUrl, redisOptions);

// Monitoramento das conexões
const clients = [
  { client: redis, name: 'redis' },
  { client: redisPub, name: 'redis-pub' },
  { client: redisSub, name: 'redis-sub' }
];

for (const { client, name } of clients) {
  client.on('ready', () => {
    console.log(`[${name}] Conectado com sucesso.`);
  });

  client.on('error', (error) => {
    console.error(`[${name}] Erro:`, error.message);
  });

  client.on('reconnecting', (delay) => {
    console.warn(`[${name}] Reconectando em ${delay}ms...`);
  });

  client.on('close', () => {
    console.warn(`[${name}] Conexão encerrada.`);
  });
}

// Chaves e prefixos utilizados pelo Mococa Food
export const RedisKeys = {
  restaurantCache: (id) => `cache:restaurant:${id}`,

  restaurantMenuCache: (id) =>
    `cache:restaurant:${id}:menu`,

  restaurantListCache: (city) =>
    `cache:restaurants:list:${city || 'all'}`,

  // Localização dos entregadores
  couriersGeoSet: 'couriers:geo',

  // Entregadores disponíveis
  courierAvailableSet: 'couriers:available',

  // Ofertas de corrida
  courierOffers: (courierId) =>
    `courier:${courierId}:offers`,

  // Impede dois entregadores de aceitarem a mesma corrida
  orderAcceptLock: (orderId) =>
    `lock:order:${orderId}:accept`,

  // Atualização de pedidos em tempo real
  orderStatusChannel: (orderId) =>
    `order:${orderId}:status`,

  // Controle de tentativas de login
  loginAttempts: (email) =>
    `security:login-attempts:${email}`,

  adminLoginAttempts: (email) =>
    `security:admin-login-attempts:${email}`
};