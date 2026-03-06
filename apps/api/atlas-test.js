import { MongoClient } from "mongodb";
const uri = process.env.MONGO_URI_ATLAS;

const client = new MongoClient(uri, {
  serverSelectionTimeoutMS: 10000,
  tls: true,
  tlsAllowInvalidCertificates: true,
});

try {
  await client.connect();
  console.log("✅ Connected OK");
  await client.db("admin").command({ ping: 1 });
  console.log("✅ Ping OK");
} catch (e) {
  console.error("❌ ERROR", e);
} finally {
  await client.close();
}
