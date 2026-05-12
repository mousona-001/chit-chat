// Map to track all connected users: socketId -> { socketId, uid, displayName, email, room }
const users = new Map();

// Map to track rooms and their participants: roomName -> Set<socketId>
const rooms = new Map();

export const roomManager = {
  addUser(socketId, userObj) {
    users.set(socketId, userObj);
  },

  getUser(socketId) {
    return users.get(socketId);
  },

  removeUser(socketId) {
    const user = users.get(socketId);
    if (user && user.room) {
      this.leaveRoom(user.room, socketId);
    }
    users.delete(socketId);
    return user;
  },

  joinRoom(room, socketId) {
    if (!rooms.has(room)) {
      rooms.set(room, new Set());
    }
    rooms.get(room).add(socketId);
    
    // update user's room if user exists
    const user = users.get(socketId);
    if (user) {
      user.room = room;
      users.set(socketId, user);
    }
  },

  leaveRoom(room, socketId) {
    if (rooms.has(room)) {
      const roomSet = rooms.get(room);
      roomSet.delete(socketId);
      if (roomSet.size === 0) {
        rooms.delete(room);
      }
    }
    
    const user = users.get(socketId);
    if (user && user.room === room) {
      user.room = null;
      users.set(socketId, user);
    }
  },

  getUsersInRoom(room) {
    const socketIds = rooms.get(room) || new Set();
    return Array.from(socketIds).map(id => users.get(id)).filter(Boolean);
  }
};
