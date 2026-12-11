import { chunkText } from "../utils/textChunker.js";

const DEFAULT_CHUNK_SIZE = 1000;
const DEFAULT_CHUNK_OVERLAP = 200;
const DEFAULT_MAX_CHUNKS = 500;

export const buildDocumentChunks = ({
  document,
  pages,
  chunkSize = Number.parseInt(process.env.DOCUMENT_CHUNK_SIZE || String(DEFAULT_CHUNK_SIZE), 10),
  chunkOverlap = Number.parseInt(process.env.DOCUMENT_CHUNK_OVERLAP || String(DEFAULT_CHUNK_OVERLAP), 10),
  maxChunks = Number.parseInt(process.env.DOCUMENT_MAX_CHUNKS || String(DEFAULT_MAX_CHUNKS), 10)
}) => {
  if (!document || !Array.isArray(pages) || pages.length === 0) {
    return [];
  }

  const chunks = [];
  let chunkIndex = 0;

  for (const page of pages) {
    if (chunks.length >= maxChunks) break;

    const remainingCapacity = maxChunks - chunks.length;
    const pageChunks = chunkText(page.text, {
      chunkSize,
      chunkOverlap,
      maxChunks: remainingCapacity
    });

    for (const text of pageChunks) {
      chunks.push({
        documentId: document._id.toString(),
        originalFilename: document.originalFilename,
        taskId: document.task.toString(),
        workspaceId: document.workspace.toString(),
        uploadedBy: document.uploadedBy.toString(),
        chunkIndex,
        pageNumber: page.pageNumber || 1,
        text
      });
      chunkIndex += 1;
    }
  }

  return chunks;
};
