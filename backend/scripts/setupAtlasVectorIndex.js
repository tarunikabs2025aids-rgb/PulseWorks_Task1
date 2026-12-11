import dotenv from "dotenv";
import mongoose from "mongoose";
import { fileURLToPath } from "node:url";
import DocumentChunk from "../models/DocumentChunk.js";
import { detectVectorSearchSupport } from "../config/db.js";
import { getVectorStoreConfig } from "../services/vectorStoreService.js";

dotenv.config({ path: fileURLToPath(new URL("../.env", import.meta.url)) });

const DEFAULT_DIMENSIONS = 1536;
const POLL_INTERVAL_MS = 5000;
const MAX_WAIT_MS = 120000;

const buildVectorIndexDefinition = (dimensions) => ({
  fields: [
    {
      type: "vector",
      path: "embedding",
      numDimensions: dimensions,
      similarity: "cosine"
    },
    { type: "filter", path: "workspaceId" },
    { type: "filter", path: "documentId" },
    { type: "filter", path: "taskId" }
  ]
});

const setupAtlasVectorIndex = async () => {
  try {
    const uri = process.env.MONGODB_URI?.trim();
    if (!uri) {
      throw new Error("MONGODB_URI is required in backend/.env");
    }

    await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
    const db = mongoose.connection.db;
    const { mongoVectorIndexName: indexName } = getVectorStoreConfig();
    const collectionName = DocumentChunk.collection.collectionName;
    const dimensions = Number.parseInt(
      process.env.EMBEDDING_DIMENSIONS || String(DEFAULT_DIMENSIONS),
      10
    );

    const existingCols = await db
      .listCollections({ name: collectionName })
      .toArray();
    if (existingCols.length === 0) {
      await db.createCollection(collectionName);
      console.log(`Created collection "${collectionName}"`);
    }

    const capability = await detectVectorSearchSupport();
    if (!capability.supported) {
      console.error(
        `Cannot create Atlas Vector Search index: ${capability.reason}`
      );
      process.exitCode = 1;
      return;
    }

    const collection = db.collection(collectionName);
    const existing = await collection.listSearchIndexes(indexName).toArray();
    let targetIndex = existing.find((idx) => idx.name === indexName);

    if (!targetIndex) {
      console.log(
        `Creating Atlas Vector Search index "${indexName}" on "${db.databaseName}.${collectionName}" (${dimensions} dims, cosine)...`
      );
      await collection.createSearchIndex({
        name: indexName,
        type: "vectorSearch",
        definition: buildVectorIndexDefinition(dimensions)
      });
    } else {
      console.log(
        `Vector Search index "${indexName}" already exists (status: ${targetIndex.status}, queryable: ${targetIndex.queryable}).`
      );
    }

    const startTime = Date.now();
    while (Date.now() - startTime < MAX_WAIT_MS) {
      const refreshed = await collection.listSearchIndexes(indexName).toArray();
      targetIndex = refreshed.find((idx) => idx.name === indexName);
      const isReady =
        targetIndex?.queryable === true || targetIndex?.status === "READY";

      if (isReady) {
        console.log(
          `Atlas Vector Search index "${indexName}" is ACTIVE/READY on "${db.databaseName}.${collectionName}".`
        );
        return;
      }

      console.log(
        `Waiting for index "${indexName}" (status: ${targetIndex?.status || "PENDING"})...`
      );
      await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    }

    console.warn(
      `Index "${indexName}" is still building after ${MAX_WAIT_MS / 1000}s. Check status in MongoDB Atlas UI.`
    );
    process.exitCode = 1;
  } catch (error) {
    console.error("Atlas Vector Index setup failed:", error.message);
    process.exitCode = 1;
  } finally {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  }
};

setupAtlasVectorIndex();
