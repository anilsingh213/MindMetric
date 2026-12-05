const mongoose = require('mongoose');

async function connectDB() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI is missing. Configure it in server/.env or the hosting environment.');
  mongoose.set('strictQuery', true);
  if (mongoose.connection.readyState === 1) return mongoose.connection;
  if (mongoose.connection.readyState === 2) {
    await mongoose.connection.asPromise();
    return mongoose.connection;
  }
  const configuredPool = Number.parseInt(process.env.DB_MAX_POOL_SIZE, 10);
  const maxPoolSize = Number.isInteger(configuredPool) ? Math.min(50, Math.max(5, configuredPool)) : 10;
  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10000,
    socketTimeoutMS: 45000,
    maxIdleTimeMS: 30000,
    maxPoolSize,
    minPoolSize: 0
  });
  console.log(JSON.stringify({level:'info',event:'database.connected',poolSize:maxPoolSize}));
  return mongoose.connection;
}
module.exports = connectDB;
