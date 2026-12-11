import path from "node:path";
import multer from "multer";

export const IMAGE_MIME_TYPES = {
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
  "image/webp": [".webp"]
};

export const DOCUMENT_MIME_TYPES = {
  "application/pdf": [".pdf"],
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [
    ".docx"
  ],
  "text/plain": [".txt"]
};

export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;
export const MAX_DOCUMENT_SIZE_BYTES = 10 * 1024 * 1024;

export const sanitizeFilename = (rawName = "") => {
  if (typeof rawName !== "string") return "";
  if (rawName.includes("\0")) return "";

  // Strip both POSIX and Windows directory separators to prevent path traversal
  const base = rawName.split(/[/\\]/).pop() || "";
  if (!base || base === "." || base === ".." || base.includes("..")) {
    return "";
  }

  const cleaned = base
    .replace(/[\u0000-\u001f\u007f<>:"|?*]/g, "_")
    .trim();

  if (!cleaned || cleaned.startsWith(".")) return "";
  return cleaned.slice(0, 180);
};

export const getSafeFileExtension = (filename = "") =>
  path.extname(filename).toLowerCase();

export const isDocumentFile = (file) => {
  if (!file) return false;
  const safeName = sanitizeFilename(file.originalname);
  const ext = getSafeFileExtension(safeName);
  const allowedExts = DOCUMENT_MIME_TYPES[file.mimetype];
  return Boolean(safeName && allowedExts && allowedExts.includes(ext));
};

export const isImageFile = (file) => {
  if (!file) return false;
  const safeName = sanitizeFilename(file.originalname);
  const ext = getSafeFileExtension(safeName);
  const allowedExts = IMAGE_MIME_TYPES[file.mimetype];
  return Boolean(safeName && allowedExts && allowedExts.includes(ext));
};

const createUploadMiddleware = ({ allowImages = true, allowDocuments = true, maxSizeBytes }) =>
  multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: maxSizeBytes,
      files: 1
    },
    fileFilter: (req, file, cb) => {
      const safeName = sanitizeFilename(file.originalname);
      if (!safeName) {
        const err = new Error("Invalid or unsafe filename");
        err.statusCode = 400;
        return cb(err, false);
      }

      file.originalname = safeName;

      if (allowImages && isImageFile(file)) {
        if (file.size && file.size > MAX_IMAGE_SIZE_BYTES) {
          const err = new Error("Image file exceeds 5MB limit");
          err.statusCode = 400;
          return cb(err, false);
        }
        return cb(null, true);
      }

      if (allowDocuments && isDocumentFile(file)) {
        return cb(null, true);
      }

      const supported = [
        ...(allowImages ? ["JPG", "PNG", "WEBP"] : []),
        ...(allowDocuments ? ["PDF", "DOCX", "TXT"] : [])
      ].join(", ");

      const err = new Error(`Unsupported file type. Only ${supported} files are allowed`);
      err.statusCode = 400;
      return cb(err, false);
    }
  });

const upload = createUploadMiddleware({
  allowImages: true,
  allowDocuments: true,
  maxSizeBytes: MAX_DOCUMENT_SIZE_BYTES
});

export const documentUpload = createUploadMiddleware({
  allowImages: false,
  allowDocuments: true,
  maxSizeBytes: MAX_DOCUMENT_SIZE_BYTES
});

export default upload;
