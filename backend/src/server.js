import { createServer } from "node:http";
import { Server } from "socket.io";
import app from "./app.js";
import { initializeSockets } from "./sockets/index.js";
import logger from "./utils/logger.js";
import { createAdapter } from "@socket.io/redis-adapter";
import { connectRedis, pubClient, subClient } from "./config/redis.js";

const server = createServer(app);

const io = new Server(server, {
  cors: {
    origin: "*",
  },
});

const startServer = async () => {
  const isRedisConnected = await connectRedis();

  if (isRedisConnected) {
    io.adapter(createAdapter(pubClient, subClient));
    logger.log("[SERVER] Redis adapter successfully attached to Socket.IO.");
  } else {
    logger.warn("[SERVER] Running in local-only mode due to Redis failure.");
  }

  // Initialize Socket.IO architecture
  initializeSockets(io);

  const PORT = process.env.PORT || 4600;

  server.listen(PORT, () => {
    logger.log(`Server running at http://localhost:${PORT}`);
  });
};

startServer();
