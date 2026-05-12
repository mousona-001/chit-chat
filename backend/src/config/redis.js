import { createClient } from 'redis';
import logger from '../utils/logger.js';

const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';

export const pubClient = createClient({ url: redisUrl });
export const subClient = pubClient.duplicate();

export const connectRedis = async () => {
    try {
        await Promise.all([
            pubClient.connect(),
            subClient.connect()
        ]);
        logger.log("[REDIS] Successfully connected to Redis server.");
        return true;
    } catch (err) {
        logger.error("[REDIS] Failed to connect to Redis. Synchronization is disabled.", err.message);
        return false;
    }
};

// Handle unexpected connection errors gracefully
pubClient.on('error', (err) => logger.error('[REDIS] PubClient Error:', err.message));
subClient.on('error', (err) => logger.error('[REDIS] SubClient Error:', err.message));
