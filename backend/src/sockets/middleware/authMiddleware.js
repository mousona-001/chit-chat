import admin from '../../config/firebaseAdmin.js';
import logger from '../../utils/logger.js';

export const authMiddleware = async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token;
    
    if (!token) {
      logger.warn(`[AUTH] Rejected socket ${socket.id}: No token provided`);
      return next(new Error("Authentication error: No token provided"));
    }

    // Verify token using Firebase Admin
    const decodedToken = await admin.auth().verifyIdToken(token);
    
    // Attach verified identity to the socket
    socket.user = {
      uid: decodedToken.uid,
      email: decodedToken.email,
      displayName: decodedToken.name || decodedToken.email?.split('@')[0] || "Anonymous User",
      picture: decodedToken.picture
    };

    logger.log(`[AUTH] Verified user: ${socket.user.displayName} (uid: ${socket.user.uid})`);
    next();
  } catch (error) {
    logger.error(`[AUTH] Token verification failed for socket ${socket.id}:`, error.message);
    
    // Return specific errors for frontend connect_error to parse
    if (error.code === 'auth/id-token-expired') {
      return next(new Error("Authentication error: Token expired"));
    }
    
    return next(new Error("Authentication error: Invalid token"));
  }
};
