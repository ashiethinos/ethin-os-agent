import { MongoClient } from 'mongodb';

declare global {
  // eslint-disable-next-line no-var
  var __ethinosMongoClientPromise: Promise<MongoClient> | undefined;
}

function getMongoUri(): string {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('Missing MONGODB_URI in environment');
  return uri;
}

async function getClient(): Promise<MongoClient> {
  if (global.__ethinosMongoClientPromise) return global.__ethinosMongoClientPromise;
  const client = new MongoClient(getMongoUri());
  const promise = client.connect();
  if (process.env.NODE_ENV !== 'production') {
    global.__ethinosMongoClientPromise = promise;
  }
  return promise;
}

export async function getDb() {
  const connectedClient = await getClient();
  const dbName = process.env.MONGODB_DB ?? 'ethinos';
  return connectedClient.db(dbName);
}

