import mongoose from "mongoose";
import DocumentChunk from "../models/DocumentChunk.js";

const DEFAULT_MONGODB_VECTOR_INDEX = "pulseworks_document_chunks_vector";
const DEFAULT_EMBEDDING_DIMENSIONS = 1536;
const REQUIRED_FILTER_FIELDS = ["workspaceId", "documentId", "taskId"];

const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "::1"]);

const createStoreError = (message, statusCode = 503) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

export const getVectorStoreConfig = () => {
  return {
    provider: "mongodb",
    mongoVectorIndexName:
      process.env.MONGODB_VECTOR_INDEX_NAME?.trim() ||
      DEFAULT_MONGODB_VECTOR_INDEX
  };
};

export const checkVectorIndexReadiness = async ({
  expectedDimensions = Number.parseInt(
    process.env.EMBEDDING_DIMENSIONS || String(DEFAULT_EMBEDDING_DIMENSIONS),
    10
  ),
  config = getVectorStoreConfig()
} = {}) => {
  const collectionName = DocumentChunk.collection.collectionName;
  const indexName = config.mongoVectorIndexName;
  const connectedHost = mongoose.connection.host || "";

  if (
    process.env.NODE_ENV !== "test" &&
    LOCAL_HOSTS.has(connectedHost.toLowerCase())
  ) {
    return {
      ready: false,
      vectorSearchReady: false,
      status: "UNSUPPORTED_DEPLOYMENT",
      indexName,
      collectionName,
      message:
        "MongoDB Atlas connection required. Document chunks are stored, but questions cannot be answered until Atlas Vector Search is configured."
    };
  }

  let indexes = [];
  try {
    indexes = await DocumentChunk.collection
      .listSearchIndexes(indexName)
      .toArray();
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
        ready: false,
        vectorSearchReady: false,
        status: "UNSUPPORTED_DEPLOYMENT",
        indexName,
        collectionName,
        message:
          "MongoDB Atlas connection required. Document chunks are stored, but questions cannot be answered until Atlas Vector Search is configured."
      };
    }
    throw error;
  }

  const index = indexes.find((item) => item.name === indexName);
  if (!index) {
    return {
      ready: false,
      vectorSearchReady: false,
      status: "MISSING",
      indexName,
      collectionName,
      message: `MongoDB Atlas Vector Search index "${indexName}" was not found on collection "${collectionName}". Create it with vector field "embedding" (${expectedDimensions} dimensions, cosine) and filter fields "workspaceId", "documentId", "taskId".`
    };
  }

  const isQueryable = index.queryable === true || index.status === "READY";
  if (!isQueryable) {
    return {
      ready: false,
      vectorSearchReady: false,
      status: index.status || "BUILDING",
      indexName,
      collectionName,
      message: `MongoDB Atlas Vector Search index "${indexName}" is currently "${index.status || "BUILDING"}" and not yet queryable. Wait until its status is Active/READY in MongoDB Atlas.`
    };
  }

  const fields = index.latestDefinition?.fields;
  if (Array.isArray(fields)) {
    const vectorField = fields.find(
      (field) => field.type === "vector" && field.path === "embedding"
    );

    if (!vectorField) {
      return {
        ready: false,
        vectorSearchReady: false,
        status: "INVALID_DEFINITION",
        indexName,
        collectionName,
        message: `Atlas Vector Search index "${indexName}" is missing vector field "embedding".`
      };
    }

    if (
      typeof vectorField.numDimensions === "number" &&
      vectorField.numDimensions !== expectedDimensions
    ) {
      return {
        ready: false,
        vectorSearchReady: false,
        status: "DIMENSION_MISMATCH",
        indexName,
        collectionName,
        message: `Atlas Vector Search index "${indexName}" expects ${vectorField.numDimensions} dimensions, but configured embedding model uses ${expectedDimensions}.`
      };
    }

    if (vectorField.similarity && vectorField.similarity !== "cosine") {
      return {
        ready: false,
        vectorSearchReady: false,
        status: "INVALID_DEFINITION",
        indexName,
        collectionName,
        message: `Atlas Vector Search index "${indexName}" must use "cosine" similarity (found "${vectorField.similarity}").`
      };
    }

    const filterPaths = new Set(
      fields.filter((f) => f.type === "filter").map((f) => f.path)
    );
    const missingFilters = REQUIRED_FILTER_FIELDS.filter(
      (required) => !filterPaths.has(required)
    );
    if (missingFilters.length > 0) {
      return {
        ready: false,
        vectorSearchReady: false,
        status: "INVALID_DEFINITION",
        indexName,
        collectionName,
        message: `Atlas Vector Search index "${indexName}" is missing required filter fields: ${missingFilters.join(", ")}.`
      };
    }
  }

  return {
    ready: true,
    vectorSearchReady: true,
    status: index.status || "READY",
    indexName,
    collectionName,
    message: "MongoDB Atlas Vector Search index is active and queryable"
  };
};

const mongoVectorStore = {
  name: "mongodb",

  async upsertDocumentChunks({ documentId, workspaceId, chunks }) {
    const docObjectId = new mongoose.Types.ObjectId(documentId);
    const wsObjectId = new mongoose.Types.ObjectId(workspaceId);

    await DocumentChunk.deleteMany({
      documentId: docObjectId,
      workspaceId: wsObjectId
    });

    if (!chunks.length) return;

    const docs = chunks.map((chunk) => ({
      documentId: docObjectId,
      taskId: new mongoose.Types.ObjectId(chunk.taskId),
      workspaceId: wsObjectId,
      uploadedBy: new mongoose.Types.ObjectId(chunk.uploadedBy),
      originalFilename: chunk.originalFilename,
      chunkIndex: chunk.chunkIndex,
      pageNumber: chunk.pageNumber,
      text: chunk.text,
      embedding: chunk.embedding
    }));

    await DocumentChunk.insertMany(docs);
  },

  async querySimilarChunks({
    workspaceId,
    documentId,
    taskId,
    queryVector,
    topK = 5,
    config
  }) {
    const readiness = await checkVectorIndexReadiness({
      expectedDimensions: queryVector.length,
      config
    });

    if (!readiness.ready) {
      throw createStoreError(readiness.message, 503);
    }

    const filter = {
      workspaceId: new mongoose.Types.ObjectId(workspaceId)
    };
    if (documentId) {
      filter.documentId = new mongoose.Types.ObjectId(documentId);
    }
    if (taskId) {
      filter.taskId = new mongoose.Types.ObjectId(taskId);
    }

    const pipeline = [
      {
        $vectorSearch: {
          index: config.mongoVectorIndexName,
          path: "embedding",
          queryVector,
          numCandidates: Math.max(topK * 10, 50),
          limit: topK,
          filter
        }
      },
      {
        $project: {
          _id: 0,
          documentId: 1,
          taskId: 1,
          workspaceId: 1,
          originalFilename: 1,
          chunkIndex: 1,
          pageNumber: 1,
          text: 1,
          score: { $meta: "vectorSearchScore" }
        }
      }
    ];

    try {
      const results = await DocumentChunk.aggregate(pipeline);
      return results.map((item) => ({
        documentId: item.documentId?.toString(),
        taskId: item.taskId?.toString(),
        workspaceId: item.workspaceId?.toString(),
        originalFilename: item.originalFilename,
        chunkIndex: item.chunkIndex,
        pageNumber: item.pageNumber,
        text: item.text,
        score: typeof item.score === "number" ? item.score : 0
      }));
    } catch (error) {
      const msg = error?.message || "";
      if (
        msg.includes("$vectorSearch") ||
        msg.includes("Search") ||
        msg.includes("index") ||
        error?.code === 40324 ||
        error?.code === 31082
      ) {
        throw createStoreError(
          `MongoDB Atlas Vector Search index "${config.mongoVectorIndexName}" is not configured or not ready on collection "${DocumentChunk.collection.collectionName}". Create the Vector Search index on path "embedding" with cosine similarity and filter fields "workspaceId", "documentId", "taskId".`,
          503
        );
      }
      throw error;
    }
  },

  async deleteDocumentChunks({ documentId, workspaceId }) {
    await DocumentChunk.deleteMany({
      documentId: new mongoose.Types.ObjectId(documentId),
      workspaceId: new mongoose.Types.ObjectId(workspaceId)
    });
  }
};

export const getVectorStore = () => {
  const config = getVectorStoreConfig();
  return { store: mongoVectorStore, config };
};

export const upsertDocumentChunks = async (params) => {
  const { store, config } = getVectorStore();
  await store.upsertDocumentChunks({ ...params, config });
  return { provider: store.name };
};

export const querySimilarChunks = async (params) => {
  const { store, config } = getVectorStore();
  const matches = await store.querySimilarChunks({ ...params, config });
  return { provider: store.name, matches };
};

export const deleteDocumentChunks = async (params) => {
  const { store, config } = getVectorStore();
  await store.deleteDocumentChunks({ ...params, config });
  return { provider: store.name };
};
