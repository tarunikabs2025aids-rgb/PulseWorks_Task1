const DEFAULT_CHUNK_SIZE = 1000;
const DEFAULT_CHUNK_OVERLAP = 200;
const DEFAULT_MAX_CHUNKS = 500;

export const normalizeText = (rawText = "") => {
  if (typeof rawText !== "string") return "";
  return rawText
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\u0000/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
};

const findSplitIndex = (text, start, targetEnd) => {
  if (targetEnd >= text.length) return text.length;

  const minBreak = start + Math.floor((targetEnd - start) * 0.5);
  const windowText = text.slice(start, targetEnd);

  const paragraphBreak = windowText.lastIndexOf("\n\n");
  if (paragraphBreak !== -1 && start + paragraphBreak >= minBreak) {
    return start + paragraphBreak + 2;
  }

  const lineBreak = windowText.lastIndexOf("\n");
  if (lineBreak !== -1 && start + lineBreak >= minBreak) {
    return start + lineBreak + 1;
  }

  const sentenceBreak = Math.max(
    windowText.lastIndexOf(". "),
    windowText.lastIndexOf("! "),
    windowText.lastIndexOf("? ")
  );
  if (sentenceBreak !== -1 && start + sentenceBreak >= minBreak) {
    return start + sentenceBreak + 2;
  }

  const spaceBreak = windowText.lastIndexOf(" ");
  if (spaceBreak !== -1 && start + spaceBreak >= minBreak) {
    return start + spaceBreak + 1;
  }

  return targetEnd;
};

export const chunkText = (
  rawText,
  {
    chunkSize = DEFAULT_CHUNK_SIZE,
    chunkOverlap = DEFAULT_CHUNK_OVERLAP,
    maxChunks = DEFAULT_MAX_CHUNKS
  } = {}
) => {
  const cleanText = normalizeText(rawText);
  if (!cleanText) return [];

  const size = Number.isInteger(chunkSize) && chunkSize > 0 ? chunkSize : DEFAULT_CHUNK_SIZE;
  const overlap =
    Number.isInteger(chunkOverlap) && chunkOverlap >= 0 && chunkOverlap < size
      ? chunkOverlap
      : Math.min(DEFAULT_CHUNK_OVERLAP, Math.floor(size / 4));

  const chunks = [];
  let start = 0;

  while (start < cleanText.length && chunks.length < maxChunks) {
    const targetEnd = Math.min(start + size, cleanText.length);
    const end = findSplitIndex(cleanText, start, targetEnd);
    const slice = cleanText.slice(start, end).trim();

    if (slice) {
      chunks.push(slice);
    }

    if (end >= cleanText.length) {
      break;
    }

    const nextStart = Math.max(start + 1, end - overlap);
    start = nextStart;
  }

  return chunks;
};
