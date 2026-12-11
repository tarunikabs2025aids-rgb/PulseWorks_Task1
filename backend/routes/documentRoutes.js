import crypto from "node:crypto";
import express from "express";
import mongoose from "mongoose";
import Document from "../models/Document.js";
import Task from "../models/Task.js";
import aiRateLimit from "../middleware/aiRateLimit.js";
import { protect } from "../middleware/auth.js";
import {
  documentUpload,
  getSafeFileExtension,
  isDocumentFile,
  sanitizeFilename
} from "../middleware/upload.js";
import { requireWorkspace } from "../middleware/workspaceAuth.js";
import { extractDocumentText } from "../services/documentExtractionService.js";
import {
  answerDocumentQuestion,
  applyVectorReadinessToDocument,
  indexDocumentById,
  removeDocumentVectors,
  syncDocumentVectorReadiness
} from "../services/documentQAService.js";
import { checkVectorIndexReadiness } from "../services/vectorStoreService.js";
import uploadToCloudinary, {
  deleteFromCloudinary
} from "../utils/cloudinaryUpload.js";

const router = express.Router();

router.use(protect, requireWorkspace);

export const serializeDocument = (doc) => ({
  id: doc._id,
  _id: doc._id,
  task: doc.task,
  workspace: doc.workspace,
  uploadedBy: doc.uploadedBy,
  originalFilename: doc.originalFilename,
  mimeType: doc.mimeType,
  extension: doc.extension,
  sizeBytes: doc.sizeBytes,
  cloudinaryUrl: doc.cloudinaryUrl,
  cloudinaryPublicId: doc.cloudinaryPublicId,
  pageCount: doc.pageCount,
  indexingStatus: doc.indexingStatus,
  vectorSearchReady:
    doc.indexingStatus === "indexed" && Boolean(doc.vectorSearchReady),
  vectorIndexName: doc.vectorIndexName,
  vectorIndexStatus: doc.vectorIndexStatus,
  indexingError: doc.indexingError,
  chunkCount: doc.chunkCount,
  vectorProvider: doc.vectorProvider,
  embeddingModel: doc.embeddingModel,
  embeddingDimensions: doc.embeddingDimensions,
  indexedAt: doc.indexedAt,
  createdAt: doc.createdAt,
  updatedAt: doc.updatedAt
});

const hasCloudinaryConfig = () =>
  Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );

export const createDocumentRecordFromFile = async ({
  file,
  taskId,
  workspaceId,
  userId
}) => {
  const safeName = sanitizeFilename(file.originalname);
  const extension = getSafeFileExtension(safeName);

  if (!safeName || !isDocumentFile({ ...file, originalname: safeName })) {
    const err = new Error(
      "Unsupported document type. Only PDF, DOCX, and TXT files are allowed."
    );
    err.statusCode = 400;
    throw err;
  }

  const extracted = await extractDocumentText(file.buffer, {
    mimeType: file.mimetype,
    extension
  });

  const fileHash = crypto.createHash("sha256").update(file.buffer).digest("hex");

  let cloudinaryUrl = null;
  let cloudinaryPublicId = null;

  if (hasCloudinaryConfig()) {
    const uploaded = await uploadToCloudinary(file.buffer, {
      folder: "pulseworks/task-documents",
      resource_type: "raw",
      use_filename: true,
      unique_filename: true
    });
    cloudinaryUrl = uploaded.url;
    cloudinaryPublicId = uploaded.publicId;
  }

  const document = await Document.create({
    task: taskId,
    workspace: workspaceId,
    uploadedBy: userId,
    originalFilename: safeName,
    mimeType: file.mimetype,
    extension,
    sizeBytes: file.size || file.buffer.length,
    fileHash,
    cloudinaryUrl,
    cloudinaryPublicId,
    pageCount: extracted.pageCount,
    pages: extracted.pages,
    indexingStatus: "pending"
  });

  return document;
};

// UPLOAD DOCUMENT ATTACHMENT FOR A TASK
router.post(
  "/upload",
  documentUpload.single("file"),
  async (req, res, next) => {
    try {
      const taskId = req.body?.taskId || req.query?.taskId;

      if (!mongoose.isValidObjectId(taskId)) {
        return res.status(400).json({
          success: false,
          message: "Valid taskId is required"
        });
      }

      if (!req.file) {
        return res.status(400).json({
          success: false,
          message: "Please upload a PDF, DOCX, or TXT document"
        });
      }

      const task = await Task.findOne({
        _id: taskId,
        workspace: req.workspace._id
      });

      if (!task) {
        return res.status(404).json({
          success: false,
          message: "Task not found"
        });
      }

      const document = await createDocumentRecordFromFile({
        file: req.file,
        taskId: task._id,
        workspaceId: req.workspace._id,
        userId: req.user._id
      });

      return res.status(201).json({
        success: true,
        message: "Document uploaded successfully",
        data: serializeDocument(document)
      });
    } catch (error) {
      return next(error);
    }
  }
);

// LIST WORKSPACE DOCUMENTS (OPTIONAL ?taskId=...)
router.get("/", async (req, res, next) => {
  try {
    const filter = { workspace: req.workspace._id };

    if (req.query.taskId !== undefined) {
      if (!mongoose.isValidObjectId(req.query.taskId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid task ID"
        });
      }
      filter.task = req.query.taskId;
    }

    const documents = await Document.find(filter).sort({ createdAt: -1 });

    if (documents.some((doc) => doc.chunkCount > 0)) {
      const readiness = await checkVectorIndexReadiness();
      for (const doc of documents) {
        if (doc.chunkCount > 0) {
          const docReadiness =
            !doc.embeddingDimensions || doc.embeddingDimensions === 1536
              ? readiness
              : await checkVectorIndexReadiness({
                  expectedDimensions: doc.embeddingDimensions
                });
          await applyVectorReadinessToDocument(doc, docReadiness);
        }
      }
    }

    return res.status(200).json({
      success: true,
      count: documents.length,
      data: documents.map(serializeDocument)
    });
  } catch (error) {
    return next(error);
  }
});

// GET SINGLE DOCUMENT METADATA
router.get("/:documentId", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.documentId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid document ID"
      });
    }

    const document = await Document.findOne({
      _id: req.params.documentId,
      workspace: req.workspace._id
    });

    if (!document) {
      return res.status(404).json({
        success: false,
        message: "Document not found"
      });
    }

    if (document.chunkCount > 0) {
      await syncDocumentVectorReadiness(document);
    }

    return res.status(200).json({
      success: true,
      data: serializeDocument(document)
    });
  } catch (error) {
    return next(error);
  }
});

// INDEX DOCUMENT CHUNKS + VECTOR EMBEDDINGS
router.post("/:documentId/index", aiRateLimit, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.documentId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid document ID"
      });
    }

    const document = await indexDocumentById({
      documentId: req.params.documentId,
      workspaceId: req.workspace._id
    });

    return res.status(200).json({
      success: true,
      message:
        document.indexingStatus === "indexed"
          ? "Document indexed and vector search is active"
          : "Document chunks and embeddings stored, but MongoDB Atlas Vector Search index is not ready",
      data: serializeDocument(document)
    });
  } catch (error) {
    return next(error);
  }
});

// GET DOCUMENT INDEXING STATUS
router.get("/:documentId/index-status", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.documentId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid document ID"
      });
    }

    const document = await Document.findOne({
      _id: req.params.documentId,
      workspace: req.workspace._id
    });

    if (!document) {
      return res.status(404).json({
        success: false,
        message: "Document not found"
      });
    }

    if (document.chunkCount > 0) {
      await syncDocumentVectorReadiness(document);
    }

    return res.status(200).json({
      success: true,
      data: {
        documentId: document._id,
        originalFilename: document.originalFilename,
        indexingStatus: document.indexingStatus,
        vectorSearchReady:
          document.indexingStatus === "indexed" &&
          Boolean(document.vectorSearchReady),
        vectorIndexName: document.vectorIndexName,
        vectorIndexStatus: document.vectorIndexStatus,
        indexingError: document.indexingError,
        chunkCount: document.chunkCount,
        pageCount: document.pageCount,
        vectorProvider: document.vectorProvider,
        embeddingModel: document.embeddingModel,
        embeddingDimensions: document.embeddingDimensions,
        indexedAt: document.indexedAt
      }
    });
  } catch (error) {
    return next(error);
  }
});

// ASK QUESTION ON AN INDEXED DOCUMENT (RAG)
router.post("/:documentId/ask", aiRateLimit, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.documentId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid document ID"
      });
    }

    const { question } = req.body || {};

    if (typeof question !== "string" || !question.trim()) {
      return res.status(400).json({
        success: false,
        message: "Question is required"
      });
    }

    const result = await answerDocumentQuestion({
      documentId: req.params.documentId,
      workspaceId: req.workspace._id,
      question
    });

    return res.status(200).json({
      success: true,
      message: "Question answered successfully",
      data: result
    });
  } catch (error) {
    return next(error);
  }
});

// DELETE DOCUMENT AND CLEAN UP VECTORS
router.delete("/:documentId", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.documentId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid document ID"
      });
    }

    const document = await Document.findOne({
      _id: req.params.documentId,
      workspace: req.workspace._id
    });

    if (!document) {
      return res.status(404).json({
        success: false,
        message: "Document not found"
      });
    }

    const isAdmin = req.workspaceRole === "Admin";
    const isUploader =
      document.uploadedBy.toString() === req.user._id.toString();

    if (!isAdmin && !isUploader) {
      return res.status(403).json({
        success: false,
        message: "Only workspace admins or the uploader can delete this document"
      });
    }

    await removeDocumentVectors({
      documentId: document._id,
      workspaceId: req.workspace._id,
      previousChunkCount: document.chunkCount || 0
    });

    if (document.cloudinaryPublicId) {
      try {
        await deleteFromCloudinary(document.cloudinaryPublicId, "raw");
      } catch {
        // Do not block database cleanup if remote asset was already removed
      }
    }

    await Document.deleteOne({ _id: document._id });

    return res.status(200).json({
      success: true,
      message: "Document and associated vectors deleted successfully"
    });
  } catch (error) {
    return next(error);
  }
});

export default router;
