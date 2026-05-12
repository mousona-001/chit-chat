import { EVENTS } from '../events/index.js';
import { roomManager } from '../rooms/roomManager.js';
import logger from '../../utils/logger.js';

export const registerChatHandlers = (io, socket) => {
  socket.on(EVENTS.CHAT.MESSAGE, async (msg, callback) => {
    try {
      if (!msg || typeof msg !== 'object' || !msg.text || typeof msg.text !== 'string' || msg.text.trim() === '') {
        throw new Error("Invalid message payload");
      }

      const user = roomManager.getUser(socket.id);
      if (!user || !user.room) {
        throw new Error("User is not in a room");
      }
      
      // Transport: broadcast to dynamic room
      socket.to(user.room).emit(EVENTS.CHAT.MESSAGE, msg);
      
      // Acknowledgment
      if (typeof callback === "function") {
        callback({ status: "delivered", id: msg.id });
      }
    } catch (err) {
      logger.error(`[CHAT] Error sending message:`, err);
      if (typeof callback === "function") {
        callback({ status: "error", message: err.message });
      }
    }
  });

  socket.on(EVENTS.CHAT.TYPING, (userName) => {
    const user = roomManager.getUser(socket.id);
    if (user && user.room) {
      socket.to(user.room).emit(EVENTS.CHAT.TYPING, userName);
    }
  });

  socket.on(EVENTS.CHAT.STOP_TYPING, (userName) => {
    const user = roomManager.getUser(socket.id);
    if (user && user.room) {
      socket.to(user.room).emit(EVENTS.CHAT.STOP_TYPING, userName);
    }
  });
};
