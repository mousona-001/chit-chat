import admin from 'firebase-admin';
import dotenv from 'dotenv';
import logger from '../utils/logger.js';
dotenv.config();

try {
  // Try to initialize from a stringified JSON in the environment
  if (process.env.FIREBASE_SERVICE_ACCOUNT) {
    const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount)
    });
    logger.log("[AUTH] Firebase Admin initialized via env variables.");
  } else {
    // Fallback to default application credentials (e.g. GOOGLE_APPLICATION_CREDENTIALS)
    admin.initializeApp();
    logger.log("[AUTH] Firebase Admin initialized with default credentials.");
  }
} catch (err) {
  logger.warn("[AUTH] Warning: Failed to initialize Firebase Admin SDK. Please configure credentials.", err.message);
}

export default admin;
