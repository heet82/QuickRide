const mongoose = require("mongoose");

const MONGO_DB = {
  production: { url: process.env.MONGODB_PROD_URL, type: "Atlas" },
  development: { url: process.env.MONGODB_DEV_URL, type: "Compass" },
};

const environment = process.env.ENVIRONMENT || "development";
const mongoConfig = MONGO_DB[environment];
const mongoUrl = mongoConfig?.url;
const dbName = process.env.MONGODB_DB_NAME || "QuickRideDB";

if (!mongoUrl) {
  console.error(`MongoDB URL is missing for ENVIRONMENT=${environment}`);
  process.exit(1);
}

mongoose
  .connect(mongoUrl, { dbName })
  .then(() => {
    console.log(`Connected to Mongo DB ${mongoConfig.type} (db: ${dbName})`);
  })
  .catch((err) => {
    console.log("Failed to connect to MongoDB:", err.message);
  });

module.exports = mongoose.connection;
