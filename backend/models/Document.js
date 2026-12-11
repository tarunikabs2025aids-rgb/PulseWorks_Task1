import mongoose from "mongoose";

const documentPageSchema = new mongoose.Schema(
  {
    pageNumber: {
      type: Number,
      required: true,
      min: 1
    },
    text: {
      type: String,
      required: true
    }
  },
  { _id: false }
);

const documentSchema = new mongoose.Schema(
  {
    task: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Task",
      required: true,
      index: true
    },

    workspace: {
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

    mimeType: {
      type: String,
      required: true,
      enum: [
        "application/pdf",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "text/plain"
      ]
    },

    extension: {
      type: String,
      required: true,
      enum: [".pdf", ".docx", ".txt"]
    },

    sizeBytes: {
      type: Number,
      required: true,
      min: 1
    },

    fileHash: {
      type: String,
      required: true,
      trim: true
    },

    cloudinaryUrl: {
      type: String,
      default: null
    },

    cloudinaryPublicId: {
      type: String,
      default: null
    },

    pageCount: {
      type: Number,
      default: 1,
      min: 1
    },

    pages: {
      type: [documentPageSchema],
      default: [],
      select: false
    },

    indexingStatus: {
      type: String,
      enum: ["pending", "processing", "chunks_stored", "indexed", "failed"],
      default: "pending"
    },

    vectorSearchReady: {
      type: Boolean,
      default: false
    },

    vectorIndexName: {
      type: String,
      default: ""
    },

    vectorIndexStatus: {
      type: String,
      default: ""
    },

    indexingError: {
      type: String,
      default: "",
      maxlength: 500
    },

    chunkCount: {
      type: Number,
      default: 0,
      min: 0
    },

    vectorProvider: {
      type: String,
      enum: ["mongodb", "pinecone", null],
      default: null
    },

    embeddingModel: {
      type: String,
      default: ""
    },

    embeddingDimensions: {
      type: Number,
      default: 0
    },

    indexedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true,
    strict: "throw"
  }
);

documentSchema.index({ workspace: 1, task: 1, createdAt: -1 });
documentSchema.index({ workspace: 1, fileHash: 1 });

const Document = mongoose.model("Document", documentSchema);

export default Document;
