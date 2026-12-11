import mongoose from "mongoose";

export const isValidMongoUri = (uri = "") =>
  typeof uri === "string" &&
  (uri.startsWith("mongodb://") || uri.startsWith("mongodb+srv://"));

export const isAtlasSrvUri = (uri = "") =>
  typeof uri === "string" && uri.startsWith("mongodb+srv://");

export const detectVectorSearchSupport = async () => {
  try {
    const db = mongoose.connection.db;
    if (!db) return { supported: false, reason: "Database not connected" };

    const collections = await db.listCollections().toArray();
    const targetName =
      collections.find((c) => c.name === "documentchunks")?.name ||
      collections[0]?.name;

    if (!targetName) {
      return {
        supported: isAtlasSrvUri(process.env.MONGODB_URI),
        reason: "No collections found to probe $listSearchIndexes"
      };
    }

    await db.collection(targetName).listSearchIndexes().toArray();
    return { supported: true, reason: "Atlas Vector Search commands supported" };
  } catch (error) {
    const msg = error?.message || "";
    if (
      msg.includes("$listSearchIndexes") ||
      msg.includes("Atlas Search") ||
      msg.includes("AtlasCLI") ||
      error?.code === 40324 ||
      error?.code === 31082
    ) {
      return {
        supported: false,
        reason:
          "Connected MongoDB deployment does not support Atlas Vector Search ($listSearchIndexes / $vectorSearch)."
      };
    }
    return { supported: false, reason: "Unable to verify Atlas Search support" };
  }
};

const connectDB = async () => {
  try {
    const uri = process.env.MONGODB_URI?.trim();
    if (!uri) {
      throw new Error("MONGODB_URI environment variable is required");
    }

    if (!isValidMongoUri(uri)) {
      throw new Error(
        "MONGODB_URI must start with mongodb:// or mongodb+srv://"
      );
    }

    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 10000
    });

    const dbName = mongoose.connection.db?.databaseName || "unknown";
    const host = mongoose.connection.host || "unknown";
    console.log(`MongoDB Connected Successfully (host: ${host}, db: ${dbName})`);

    if (process.env.NODE_ENV !== "test") {
      const capability = await detectVectorSearchSupport();
      if (!capability.supported) {
        if (process.env.REQUIRE_ATLAS_VECTOR_SEARCH === "true") {
          throw new Error(
            `${capability.reason} Set MONGODB_URI to a MongoDB Atlas cluster.`
          );
        }
        console.warn(
          `[VectorSearch] ${capability.reason} Document Q&A vector queries require MongoDB Atlas.`
        );
      } else {
        console.log("[VectorSearch] MongoDB Atlas Search capability verified");
      }
    }
  } catch (error) {
    console.error("MongoDB Connection Failed:", error.message);
    process.exit(1);
  }
};

export default connectDB;
