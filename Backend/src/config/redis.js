const { createClient } = require('redis');
require('dotenv').config();

const redisClient = createClient({
  url: process.env.REDIS_URL || 'redis://localhost:6379'
});

redisClient.on('error', (err) => console.error('Redis Client Error', err));

(async () => {
  try {
    await redisClient.connect();
    console.log('Connected to Redis cache');
  } catch (err) {
    console.warn('Redis connection failed (running without cache or fallback):', err.message);
  }
})();

module.exports = redisClient;
