import { EVENTS } from '../events/index.js';
import { roomManager } from '../rooms/roomManager.js';
import logger from '../../utils/logger.js';

export const registerRoomHandlers = (io, socket) => {
  socket.on(EVENTS.ROOM.JOIN, async (data, callback) => {
    try {
      if (!data || typeof data !== 'object') {
        throw new Error("Invalid payload format");
      }
      
      const { room = "group" } = data;
      const { uid, email, displayName } = socket.user;
      
      const user = roomManager.getUser(socket.id);
      if (user && user.room === room) {
        // Already in this room, just acknowledge
        if (typeof callback === "function") {
          return callback({ status: "success", room });
        }
        return;
      }
      
      const userObj = {
        socketId: socket.id,
        uid,
        displayName,
        email,
        room
      };

      roomManager.addUser(socket.id, userObj);
      
      // Update state
      roomManager.joinRoom(room, socket.id);
      
      // Transport logic
      await socket.join(room);
      logger.log(`[ROOM] ${displayName} joined room: ${room}`);

      socket.to(room).emit(EVENTS.ROOM.NOTICE, `${displayName} joined the group.`);
      
      // Acknowledgement callback
      if (typeof callback === "function") {
        callback({ status: "success", room });
      }
    } catch (err) {
      logger.error(`[ROOM] Error joining room:`, err);
      if (typeof callback === "function") {
        callback({ status: "error", message: err.message });
      }
    }
  });

  socket.on(EVENTS.ROOM.LEAVE, async (data, callback) => {
    try {
      const user = roomManager.getUser(socket.id);
      if (user && user.room) {
        const room = user.room;
        
        // Update state
        roomManager.leaveRoom(room, socket.id);
        
        // Transport logic
        await socket.leave(room);
        logger.log(`[ROOM] ${user.displayName} left room: ${room}`);
        
        socket.to(room).emit(EVENTS.ROOM.NOTICE, `${user.displayName} left the group.`);
        
        if (typeof callback === "function") {
          callback({ status: "success", room });
        }
      }
    } catch (err) {
      logger.error(`[ROOM] Error leaving room:`, err);
      if (typeof callback === "function") {
         callback({ status: "error", message: err.message });
      }
    }
  });
};
