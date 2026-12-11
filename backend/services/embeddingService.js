const EMBEDDING_BATCH_SIZE = 20;

const createServiceError = (message, statusCode = 502) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

export const getEmbeddingConfig = () => {
  const explicitKey = process.env.EMBEDDING_API_KEY?.trim();
  const openAiKey = process.env.OPENAI_API_KEY?.trim();
  const openRouterKey = process.env.OPENROUTER_API_KEY?.trim();

  const apiKey = explicitKey || openAiKey || openRouterKey || "";
  const usingOpenRouter = !explicitKey && !openAiKey && Boolean(openRouterKey);

  const apiUrl =
    process.env.EMBEDDING_API_URL?.trim() ||
    (usingOpenRouter
      ? "https://openrouter.ai/api/v1/embeddings"
      : "https://api.openai.com/v1/embeddings");

  const model =
    process.env.EMBEDDING_MODEL?.trim() ||
    (usingOpenRouter
      ? "openai/text-embedding-3-small"
      : "text-embedding-3-small");

  const dimensions = Number.parseInt(
    process.env.EMBEDDING_DIMENSIONS || "1536",
    10
  );

  if (!Number.isInteger(dimensions) || dimensions <= 0) {
    throw createServiceError(
      "EMBEDDING_DIMENSIONS must be a positive integer",
      500
    );
  }

  return {
    apiKey,
    apiUrl,
    model,
    dimensions
  };
};

const requestEmbeddingBatch = async (inputs, config) => {
  const response = await fetch(config.apiUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: config.model,
      input: inputs
    })
  });

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    if (response.status === 429) {
      throw createServiceError(
        "Embedding service rate limit reached. Please try again shortly.",
        429
      );
    }

    const detail = payload?.error?.message || payload?.message || `HTTP ${response.status}`;
    throw createServiceError(`Embedding request failed: ${detail}`, 502);
  }

  const items = Array.isArray(payload?.data) ? payload.data : [];
  if (items.length !== inputs.length) {
    throw createServiceError(
      "Embedding service returned an unexpected number of vectors",
      502
    );
  }

  const sorted = [...items].sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  const vectors = sorted.map((item) => item?.embedding);

  for (const vector of vectors) {
    if (!Array.isArray(vector) || vector.length === 0) {
      throw createServiceError("Embedding service returned an empty vector", 502);
    }
    if (vector.length !== config.dimensions) {
      throw createServiceError(
        `Embedding dimension mismatch: expected ${config.dimensions}, received ${vector.length}. Update EMBEDDING_DIMENSIONS and vector index dimensions to match.`,
        500
      );
    }
  }

  return vectors;
};

export const generateEmbeddings = async (texts) => {
  if (!Array.isArray(texts) || texts.length === 0) {
    return [];
  }

  const config = getEmbeddingConfig();
  if (!config.apiKey) {
    throw createServiceError(
      "Embedding API key is not configured. Set EMBEDDING_API_KEY (or OPENROUTER_API_KEY / OPENAI_API_KEY).",
      500
    );
  }

  const vectors = [];

  for (let i = 0; i < texts.length; i += EMBEDDING_BATCH_SIZE) {
    const batch = texts.slice(i, i + EMBEDDING_BATCH_SIZE);
    const batchVectors = await requestEmbeddingBatch(batch, config);
    vectors.push(...batchVectors);
  }

  return {
    vectors,
    model: config.model,
    dimensions: config.dimensions
  };
};

export const generateEmbedding = async (text) => {
  const clean = typeof text === "string" ? text.trim() : "";
  if (!clean) {
    throw createServiceError("Text is required to generate an embedding", 400);
  }

  const result = await generateEmbeddings([clean]);
  return {
    vector: result.vectors[0],
    model: result.model,
    dimensions: result.dimensions
  };
};
