import mammoth from "mammoth";
import { extractText as extractPdfText } from "unpdf";
import { normalizeText } from "../utils/textChunker.js";

const MAX_EXTRACTED_CHARS = 500000;

const createHttpError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const extractPdfPages = async (buffer) => {
  try {
    const result = await extractPdfText(new Uint8Array(buffer), {
      mergePages: false
    });

    const rawPages = Array.isArray(result?.text)
      ? result.text
      : typeof result?.text === "string"
        ? [result.text]
        : [];

    const pages = rawPages
      .map((pageText, index) => ({
        pageNumber: index + 1,
        text: normalizeText(pageText)
      }))
      .filter((page) => page.text.length > 0);

    return {
      pageCount: Math.max(result?.totalPages || pages.length || 1, 1),
      pages
    };
  } catch (error) {
    throw createHttpError(
      "Unable to read PDF document. Please verify the file is a valid, unencrypted PDF.",
      400
    );
  }
};

const extractDocxPages = async (buffer) => {
  try {
    const result = await mammoth.extractRawText({ buffer });
    const text = normalizeText(result?.value || "");

    return {
      pageCount: 1,
      pages: text ? [{ pageNumber: 1, text }] : []
    };
  } catch (error) {
    throw createHttpError(
      "Unable to read DOCX document. Please verify the file is not corrupted.",
      400
    );
  }
};

const extractTxtPages = async (buffer) => {
  if (buffer.includes(0x00)) {
    throw createHttpError("TXT file appears to contain binary data.", 400);
  }

  const text = normalizeText(buffer.toString("utf8"));

  return {
    pageCount: 1,
    pages: text ? [{ pageNumber: 1, text }] : []
  };
};

export const extractDocumentText = async (buffer, { mimeType, extension } = {}) => {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw createHttpError("Uploaded document is empty.", 400);
  }

  const ext = (extension || "").toLowerCase();
  let extracted;

  if (ext === ".pdf" || mimeType === "application/pdf") {
    extracted = await extractPdfPages(buffer);
  } else if (
    ext === ".docx" ||
    mimeType ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    extracted = await extractDocxPages(buffer);
  } else if (ext === ".txt" || mimeType === "text/plain") {
    extracted = await extractTxtPages(buffer);
  } else {
    throw createHttpError(
      "Unsupported document type. Only PDF, DOCX, and TXT files are allowed.",
      400
    );
  }

  if (!extracted.pages || extracted.pages.length === 0) {
    throw createHttpError(
      "The uploaded document does not contain readable text.",
      400
    );
  }

  const totalChars = extracted.pages.reduce(
    (sum, page) => sum + page.text.length,
    0
  );

  if (totalChars > MAX_EXTRACTED_CHARS) {
    throw createHttpError(
      `Document text exceeds the maximum supported length of ${MAX_EXTRACTED_CHARS} characters.`,
      400
    );
  }

  return extracted;
};
