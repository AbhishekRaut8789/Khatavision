import { MongoClient, ServerApiVersion } from 'mongodb';
import dns from 'node:dns';

// Ensure public DNS resolvers are configured for Atlas SRV record lookups on Windows
try {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
} catch (_) {}

let client = null;
let db = null;
let connectedDatabaseName = 'khatavision';
let connectionState = 'disconnected';
let connectionError = null;

export async function connectDB(rawUri) {
  let uri = rawUri ? rawUri.trim().replace(/^["']|["']$/g, '') : '';

  if (!uri || /<(?:YOUR_PASSWORD|password|username|MONGODB_URI)>/i.test(uri)) {
    connectionState = 'disconnected';
    connectionError = 'Database password placeholder detected in .env. Replace with your actual password.';
    console.warn(`⚠️ [MongoDB] ${connectionError}`);
    return null;
  }

  // If user provided localhost, prefer 127.0.0.1 for Node IPv4 resolution reliability
  if (uri.startsWith('mongodb://localhost')) {
    uri = uri.replace('mongodb://localhost', 'mongodb://127.0.0.1');
  }

  connectionState = 'connecting';
  connectionError = null;

  try {
    const isAtlas = uri.startsWith('mongodb+srv://');
    const options = {
      connectTimeoutMS: 5000,
      serverSelectionTimeoutMS: 5000,
    };

    if (isAtlas) {
      options.serverApi = {
        version: ServerApiVersion.v1,
        strict: true,
        deprecationErrors: true,
      };
    }

    client = new MongoClient(uri, options);

    await client.connect();
    await client.db('admin').command({ ping: 1 });

    // Extract database name from URI, or default to khatavision
    let dbName = 'khatavision';
    try {
      const urlObj = new URL(uri.replace(/^mongodb(\+srv)?:\/\//, 'http://'));
      const pathPart = urlObj.pathname.replace(/^\//, '');
      if (pathPart) dbName = pathPart;
    } catch (_) {}

    db = client.db(dbName);
    connectedDatabaseName = dbName;
    connectionState = 'connected';
    console.log(`✅ [MongoDB] Successfully connected! (${isAtlas ? 'Atlas Cloud' : 'Local MongoDB'}) Database: ${dbName}`);
    return db;
  } catch (err) {
    connectionState = 'error';
    let friendlyError = err.message;
    if (err.message.includes('ECONNREFUSED')) {
      friendlyError = 'Could not connect to local MongoDB on port 27017 (ECONNREFUSED). Please make sure MongoDB Server is installed and running on your computer.';
    } else if (err.message.includes('querySrv ENOTFOUND') || err.message.includes('ENOTFOUND')) {
      friendlyError = `Cluster host not found (${err.message}). Your Atlas cluster may be paused (log into cloud.mongodb.com and click 'Resume') or the cluster URL in .env is incorrect.`;
    } else if (err.message.includes('bad auth') || err.message.includes('Authentication failed')) {
      friendlyError = 'MongoDB authentication failed. Check your database username and password in .env.';
    } else if (err.message.includes('timed out') || err.message.includes('Server selection timed out')) {
      friendlyError = 'MongoDB connection timed out. Make sure MongoDB is reachable and running.';
    }
    connectionError = friendlyError;
    console.error('❌ [MongoDB] Connection failed:', friendlyError);
    db = null;
    return null;
  }
}

export function getDB() {
  return db;
}

export function getDBStatus() {
  return {
    state: connectionState,
    isConnected: connectionState === 'connected' && db !== null,
    error: connectionError,
    databaseName: connectedDatabaseName,
  };
}
