import { EVENTS } from './events/index.js';
import { authMiddleware } from './middleware/authMiddleware.js';
import { registerRoomHandlers } from './handlers/roomHandler.js';
import { registerChatHandlers } from './handlers/chatHandler.js';
import { roomManager } from './rooms/roomManager.js';
import logger from '../utils/logger.js';

export const initializeSockets = (io) => {
  // Apply Firebase JWT authentication middleware
  io.use(authMiddleware);

  io.on(EVENTS.CONNECTION, (socket) => {
    // Identity is guaranteed by authMiddleware at this point
    const { uid, displayName } = socket.user;
    logger.log(`[SOCKET] Client connected: ${displayName} (${uid}) on socket ${socket.id}`);

    // Register handlers
    registerRoomHandlers(io, socket);
    registerChatHandlers(io, socket);

    // Handle Disconnect
    socket.on(EVENTS.DISCONNECT, () => {
      const user = roomManager.getUser(socket.id);
      if (user) {
        logger.log(`[DISCONNECT] User disconnected: ${user.displayName} (uid: ${user.uid}, socket: ${socket.id})`);
        
        // Notify room members
        if (user.room) {
          io.to(user.room).emit(EVENTS.CHAT.STOP_TYPING, user.displayName);
          io.to(user.room).emit(EVENTS.ROOM.NOTICE, `${user.displayName} disconnected.`);
        }
        
        // Update state
        roomManager.removeUser(socket.id);
      } else {
        logger.log(`[DISCONNECT] Client disconnected: ${socket.id}`);
      }
    });
  });
};
