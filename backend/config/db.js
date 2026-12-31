const mongoose = require('mongoose');

async function connectDB(uri = process.env.MONGODB_URI) {
  if (!uri) throw new Error('MONGODB_URI is not configured');
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  if (mongoose.connection.readyState !== 1) {
    throw new Error('MongoDB connection was not established.');
  }
  // console.log(`MongoDB connected: ${mongoose.connection.host}`);
  console.log("MongoDB connected successfully!");
}

mongoose.connection.on('disconnected', () => {
  console.error('MongoDB connection lost.');
});

mongoose.connection.on('error', (error) => {
  console.error(`MongoDB connection error: ${error.message}`);
});

module.exports = { connectDB };

