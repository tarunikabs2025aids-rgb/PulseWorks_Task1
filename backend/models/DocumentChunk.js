import mongoose from "mongoose";

const documentChunkSchema = new mongoose.Schema(
  {
    documentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Document",
      required: true,
      index: true
    },

    taskId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Task",
      required: true,
      index: true
    },

    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
      index: true
    },

    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    originalFilename: {
      type: String,
      required: true,
      trim: true,
      maxlength: 180
    },

    chunkIndex: {
      type: Number,
      required: true,
      min: 0
    },

    pageNumber: {
      type: Number,
      default: 1,
      min: 1
    },

    text: {
      type: String,
      required: true
    },

    embedding: {
      type: [Number],
      required: true
    }
  },
  {
    timestamps: true,
    strict: "throw"
  }
);

documentChunkSchema.index({ workspaceId: 1, documentId: 1, chunkIndex: 1 }, { unique: true });

const DocumentChunk = mongoose.model("DocumentChunk", documentChunkSchema);

export default DocumentChunk;
