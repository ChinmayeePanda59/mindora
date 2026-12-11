import mongoose from 'mongoose';
import { env } from './env.js';

const dbState = {
  configured: Boolean(env.mongoUri),
  connected: false,
  lastError: null,
};

export function getDbStatus() {
  const readyState = mongoose.connection.readyState;
  return {
    configured: Boolean(env.mongoUri),
    connected: readyState === 1,
    readyState,
    lastError: dbState.lastError,
  };
}

export async function connectDB() {
  if (!env.mongoUri) {
    dbState.configured = false;
    dbState.connected = false;
    dbState.lastError = 'MONGO_URI is not configured in server/.env';
    console.warn('[MINDORA DB] MONGO_URI is not configured. Database-backed routes will return 503 until configured.');
    return false;
  }

  dbState.configured = true;

  try {
    await mongoose.connect(env.mongoUri, {
      serverSelectionTimeoutMS: 8000,
    });
    dbState.connected = true;
    dbState.lastError = null;
    console.log(`[MINDORA DB] Connected to MongoDB (${mongoose.connection.host})`);
    return true;
  } catch (error) {
    dbState.connected = false;
    dbState.lastError = error.message;
    console.error(`[MINDORA DB] Connection failed: ${error.message}`);
    return false;
  }
}

export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  dbState.connected = false;
}
