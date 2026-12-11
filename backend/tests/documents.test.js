import zlib from "node:zlib";
import { afterEach, describe, expect, it, jest } from "@jest/globals";
import mongoose from "mongoose";
import request from "supertest";
import app from "../server.js";
import Document from "../models/Document.js";
import DocumentChunk from "../models/DocumentChunk.js";
import { buildDocumentChunks } from "../services/documentChunkService.js";
import { extractDocumentText } from "../services/documentExtractionService.js";
import { generateEmbedding } from "../services/embeddingService.js";
import { chunkText } from "../utils/textChunker.js";
import {
  addMemberToWorkspace,
  ensureWorkspaceForAgent,
  registerAndLoginUser
} from "./helpers/testHelpers.js";

const MOCK_VECTOR_1536 = Array.from({ length: 1536 }, (_, idx) =>
  idx === 0 ? 0.5 : 0.01
);

const buildTestPdfBuffer = () => {
  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 5 0 R /Resources << /Font << /F1 7 0 R >> >> >>\nendobj\n",
    "4 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 6 0 R /Resources << /Font << /F1 7 0 R >> >> >>\nendobj\n",
    "5 0 obj\n<< /Length 44 >>\nstream\nBT /F1 12 Tf 72 720 Td (Page one policy) Tj ET\nendstream\nendobj\n",
    "6 0 obj\n<< /Length 46 >>\nstream\nBT /F1 12 Tf 72 720 Td (Page two budget) Tj ET\nendstream\nendobj\n",
    "7 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n"
  ];

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += obj;
  }

  const xrefOffset = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, "utf8");
};

const buildStoredZip = (entries) => {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const { name, content } of entries) {
    const nameBuf = Buffer.from(name, "utf8");
    const dataBuf = Buffer.from(content, "utf8");
    const crc = zlib.crc32(dataBuf) >>> 0;

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(0, 8);
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(dataBuf.length, 18);
    localHeader.writeUInt32LE(dataBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, dataBuf);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(0, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(dataBuf.length, 20);
    centralHeader.writeUInt32LE(dataBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + dataBuf.length;
  }

  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const endRecord = Buffer.alloc(22);
  endRecord.writeUInt32LE(0x06054b50, 0);
  endRecord.writeUInt16LE(0, 4);
  endRecord.writeUInt16LE(0, 6);
  endRecord.writeUInt16LE(entries.length, 8);
  endRecord.writeUInt16LE(entries.length, 10);
  endRecord.writeUInt32LE(centralSize, 12);
  endRecord.writeUInt32LE(offset, 16);
  endRecord.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, ...centralParts, endRecord]);
};

const buildTestDocxBuffer = (text) =>
  buildStoredZip([
    {
      name: "[Content_Types].xml",
      content:
        '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'
    },
    {
      name: "_rels/.rels",
      content:
        '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'
    },
    {
      name: "word/document.xml",
      content: `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>${text}</w:t></w:r></w:p></w:body></w:document>`
    }
  ]);

const mockOpenAiCompatibleFetch = ({
  answerText = "The Q4 release deadline is December 18, 2026 (policy.txt, Page 1)."
} = {}) => {
  return jest.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
    const targetUrl = String(url);
    const body = init?.body ? JSON.parse(init.body) : {};

    if (targetUrl.includes("/embeddings")) {
      const inputs = Array.isArray(body.input) ? body.input : [body.input];
      return {
        ok: true,
        status: 200,
        json: async () => ({
          data: inputs.map((_, index) => ({
            index,
            embedding: MOCK_VECTOR_1536
          }))
        })
      };
    }

    if (targetUrl.includes("/chat/completions")) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          choices: [{ message: { content: answerText } }]
        })
      };
    }

    throw new Error(`Unexpected fetch URL in test: ${targetUrl}`);
  });
};

const mockAtlasSearchIndexes = (
  indexes = [
    {
      name: "pulseworks_document_chunks_vector",
      status: "READY",
      queryable: true,
      latestDefinition: {
        fields: [
          {
            type: "vector",
            path: "embedding",
            numDimensions: 1536,
            similarity: "cosine"
          },
          { type: "filter", path: "workspaceId" },
          { type: "filter", path: "documentId" },
          { type: "filter", path: "taskId" }
        ]
      }
    }
  ]
) => {
  return jest
    .spyOn(DocumentChunk.collection, "listSearchIndexes")
    .mockReturnValue({
      toArray: async () => indexes
    });
};

describe("Document RAG Feature (PDF/DOCX/TXT Extraction, Chunking, Embeddings, Atlas Vector QA)", () => {
  afterEach(() => {
    delete process.env.EMBEDDING_API_KEY;
    delete process.env.OPENAI_API_KEY;
    delete process.env.OPENROUTER_API_KEY;
    delete process.env.LLM_API_KEY;
    delete process.env.EMBEDDING_DIMENSIONS;
  });

  const createSampleTask = async (agent) => {
    const res = await agent.post("/api/tasks").send({
      title: "Review compliance policy",
      description: "Check Q4 guidelines",
      priority: "High",
      status: "To do",
      dueDate: "2026-12-20",
      assignee: "compliance@example.com"
    });
    return res.body.data;
  };

  describe("PDF, DOCX, TXT Extraction & Chunking Services", () => {
    it("extracts text and preserves page numbers from a multi-page PDF buffer", async () => {
      const pdfBuf = buildTestPdfBuffer();
      const extracted = await extractDocumentText(pdfBuf, {
        mimeType: "application/pdf",
        extension: ".pdf"
      });

      expect(extracted.pageCount).toBe(2);
      expect(extracted.pages).toEqual([
        { pageNumber: 1, text: "Page one policy" },
        { pageNumber: 2, text: "Page two budget" }
      ]);
    });

    it("extracts readable text from a valid DOCX buffer", async () => {
      const docxBuf = buildTestDocxBuffer(
        "PulseWorks DOCX Security Guidelines require rotating keys."
      );
      const extracted = await extractDocumentText(docxBuf, {
        mimeType:
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        extension: ".docx"
      });

      expect(extracted.pageCount).toBe(1);
      expect(extracted.pages[0].text).toContain(
        "PulseWorks DOCX Security Guidelines require rotating keys."
      );
    });

    it("extracts TXT content and rejects empty or corrupted files gracefully", async () => {
      const extracted = await extractDocumentText(
        Buffer.from("PulseWorks security policy: MFA is mandatory."),
        { mimeType: "text/plain", extension: ".txt" }
      );
      expect(extracted.pageCount).toBe(1);
      expect(extracted.pages[0].text).toContain("MFA is mandatory");

      await expect(
        extractDocumentText(Buffer.from("   \n  "), {
          mimeType: "text/plain",
          extension: ".txt"
        })
      ).rejects.toThrow("does not contain readable text");

      await expect(
        extractDocumentText(Buffer.from("not-a-valid-pdf"), {
          mimeType: "application/pdf",
          extension: ".pdf"
        })
      ).rejects.toThrow("Unable to read PDF document");

      await expect(
        extractDocumentText(Buffer.from("not-a-valid-docx"), {
          mimeType:
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          extension: ".docx"
        })
      ).rejects.toThrow("Unable to read DOCX document");
    });

    it("chunks text with overlap and attaches full document metadata", () => {
      const longText = Array.from(
        { length: 30 },
        (_, i) => `Sentence ${i + 1} explains security control requirement.`
      ).join(" ");

      const chunks = chunkText(longText, { chunkSize: 220, chunkOverlap: 50 });
      expect(chunks.length).toBeGreaterThan(2);

      const docStub = {
        _id: new mongoose.Types.ObjectId(),
        originalFilename: "security.pdf",
        task: new mongoose.Types.ObjectId(),
        workspace: new mongoose.Types.ObjectId(),
        uploadedBy: new mongoose.Types.ObjectId()
      };

      const built = buildDocumentChunks({
        document: docStub,
        pages: [{ pageNumber: 2, text: longText }],
        chunkSize: 220,
        chunkOverlap: 50
      });

      expect(built.length).toBe(chunks.length);
      expect(built[0]).toMatchObject({
        documentId: docStub._id.toString(),
        originalFilename: "security.pdf",
        taskId: docStub.task.toString(),
        workspaceId: docStub.workspace.toString(),
        uploadedBy: docStub.uploadedBy.toString(),
        chunkIndex: 0,
        pageNumber: 2
      });
    });
  });

  describe("Embedding Service Validation", () => {
    it("fails clearly when API key is missing, dimensions mismatch, or rate limit is hit", async () => {
      await expect(generateEmbedding("hello world")).rejects.toThrow(
        "Embedding API key is not configured"
      );

      process.env.EMBEDDING_API_KEY = "test-embedding-key";
      process.env.EMBEDDING_DIMENSIONS = "1536";

      jest.spyOn(globalThis, "fetch").mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          data: [{ index: 0, embedding: [0.1, 0.2, 0.3] }]
        })
      });

      await expect(generateEmbedding("hello world")).rejects.toThrow(
        "Embedding dimension mismatch"
      );

      jest.spyOn(globalThis, "fetch").mockResolvedValueOnce({
        ok: false,
        status: 429,
        json: async () => ({ error: { message: "Rate limit" } })
      });

      await expect(generateEmbedding("hello world")).rejects.toThrow(
        "Embedding service rate limit reached"
      );
    });
  });

  describe("Upload Validation, Missing Documents & Workspace Authorization (/api/documents)", () => {
    it("blocks unauthenticated requests to document endpoints", async () => {
      const fakeId = new mongoose.Types.ObjectId().toString();
      const listRes = await request(app).get("/api/documents");
      const askRes = await request(app)
        .post(`/api/documents/${fakeId}/ask`)
        .send({ question: "What is this?" });

      expect(listRes.status).toBe(401);
      expect(askRes.status).toBe(401);
    });

    it("uploads a valid PDF document via task attachment route and TXT via /api/documents/upload", async () => {
      const { agent } = await registerAndLoginUser({
        email: "docowner@example.com"
      });
      const workspace = await ensureWorkspaceForAgent(agent);
      const task = await createSampleTask(agent);

      const uploadRes = await agent
        .post("/api/documents/upload")
        .field("taskId", task._id)
        .attach(
          "file",
          Buffer.from("Q4 deliverable deadline is December 18, 2026."),
          { filename: "../../policy.txt", contentType: "text/plain" }
        );

      expect(uploadRes.status).toBe(201);
      expect(uploadRes.body.success).toBe(true);
      expect(uploadRes.body.data.originalFilename).toBe("policy.txt");
      expect(uploadRes.body.data.workspace).toBe(workspace._id);
      expect(uploadRes.body.data.task).toBe(task._id);
      expect(uploadRes.body.data.indexingStatus).toBe("pending");
      expect(uploadRes.body.data.pages).toBeUndefined();

      const pdfTaskRes = await agent
        .post(`/api/tasks/${task._id}/attachment`)
        .attach("attachment", buildTestPdfBuffer(), {
          filename: "brief.pdf",
          contentType: "application/pdf"
        });

      expect(pdfTaskRes.status).toBe(200);
      expect(pdfTaskRes.body.document.originalFilename).toBe("brief.pdf");
      expect(pdfTaskRes.body.document.pageCount).toBe(2);
    });

    it("rejects unsupported file types and handles missing/invalid document IDs", async () => {
      const { agent } = await registerAndLoginUser({
        email: "badfile@example.com"
      });
      await ensureWorkspaceForAgent(agent);
      const task = await createSampleTask(agent);

      const exeRes = await agent
        .post("/api/documents/upload")
        .field("taskId", task._id)
        .attach("file", Buffer.from("echo hi"), {
          filename: "script.exe",
          contentType: "text/plain"
        });

      expect(exeRes.status).toBe(400);
      expect(exeRes.body.success).toBe(false);

      const missingId = new mongoose.Types.ObjectId().toString();
      expect((await agent.get(`/api/documents/${missingId}`)).status).toBe(404);
      expect(
        (await agent.get(`/api/documents/${missingId}/index-status`)).status
      ).toBe(404);
      expect((await agent.post(`/api/documents/${missingId}/index`)).status).toBe(
        404
      );
      expect(
        (
          await agent
            .post(`/api/documents/${missingId}/ask`)
            .send({ question: "Hello?" })
        ).status
      ).toBe(404);
      expect((await agent.get("/api/documents/invalid-id")).status).toBe(400);
    });

    it("prevents users from accessing, indexing, querying, or deleting documents in another workspace", async () => {
      const userA = await registerAndLoginUser({
        name: "Owner A",
        email: "ownera@example.com"
      });
      await ensureWorkspaceForAgent(userA.agent);
      const taskA = await createSampleTask(userA.agent);

      const uploadRes = await userA.agent
        .post("/api/documents/upload")
        .field("taskId", taskA._id)
        .attach("file", Buffer.from("Secret Workspace A roadmap."), {
          filename: "roadmap.txt",
          contentType: "text/plain"
        });
      const docIdA = uploadRes.body.data.id;

      const userB = await registerAndLoginUser({
        name: "User B",
        email: "userb-doc@example.com"
      });
      await ensureWorkspaceForAgent(userB.agent);

      const listB = await userB.agent.get("/api/documents");
      expect(listB.status).toBe(200);
      expect(listB.body.count).toBe(0);

      expect((await userB.agent.get(`/api/documents/${docIdA}`)).status).toBe(404);
      expect((await userB.agent.post(`/api/documents/${docIdA}/index`)).status).toBe(
        404
      );
      expect(
        (
          await userB.agent
            .post(`/api/documents/${docIdA}/ask`)
            .send({ question: "What is the roadmap?" })
        ).status
      ).toBe(404);
      expect((await userB.agent.delete(`/api/documents/${docIdA}`)).status).toBe(
        404
      );
    });
  });

  describe("Indexing, Vector Search Filtering & RAG Question Answering", () => {
    it("indexes chunks without duplication on re-index and marks indexed when Atlas index is READY", async () => {
      process.env.EMBEDDING_API_KEY = "test-embedding-key";
      mockOpenAiCompatibleFetch();
      mockAtlasSearchIndexes();

      const { agent } = await registerAndLoginUser({
        email: "indexer@example.com"
      });
      await ensureWorkspaceForAgent(agent);
      const task = await createSampleTask(agent);

      const uploadRes = await agent
        .post("/api/documents/upload")
        .field("taskId", task._id)
        .attach(
          "file",
          Buffer.from("PulseWorks RAG Architecture uses MongoDB Atlas Vector Search."),
          { filename: "architecture.txt", contentType: "text/plain" }
        );
      const docId = uploadRes.body.data.id;

      const beforeAskRes = await agent
        .post(`/api/documents/${docId}/ask`)
        .send({ question: "What does PulseWorks use?" });
      expect(beforeAskRes.status).toBe(400);

      const firstIndex = await agent.post(`/api/documents/${docId}/index`);
      expect(firstIndex.status).toBe(200);
      expect(firstIndex.body.data.indexingStatus).toBe("indexed");
      expect(firstIndex.body.data.vectorSearchReady).toBe(true);
      expect(firstIndex.body.data.chunkCount).toBe(1);

      const secondIndex = await agent.post(`/api/documents/${docId}/index`);
      expect(secondIndex.status).toBe(200);

      const storedChunks = await DocumentChunk.find({ documentId: docId });
      expect(storedChunks).toHaveLength(1);

      const statusRes = await agent.get(`/api/documents/${docId}/index-status`);
      expect(statusRes.status).toBe(200);
      expect(statusRes.body.data.indexingStatus).toBe("indexed");
      expect(statusRes.body.data.vectorSearchReady).toBe(true);
      expect(statusRes.body.data.vectorProvider).toBe("mongodb");
    });

    it("enforces workspaceId/documentId vector filter, returns grounded answer with sources, and handles empty matches", async () => {
      process.env.EMBEDDING_API_KEY = "test-embedding-key";
      process.env.LLM_API_KEY = "test-llm-key";
      mockOpenAiCompatibleFetch({
        answerText: "The release deadline is December 18, 2026 (policy.txt, Page 1)."
      });
      mockAtlasSearchIndexes();

      const { agent } = await registerAndLoginUser({
        email: "ragqa@example.com"
      });
      const workspace = await ensureWorkspaceForAgent(agent);
      const task = await createSampleTask(agent);

      const uploadRes = await agent
        .post("/api/documents/upload")
        .field("taskId", task._id)
        .attach(
          "file",
          Buffer.from("The Q4 release deadline is December 18, 2026."),
          { filename: "policy.txt", contentType: "text/plain" }
        );
      const docId = uploadRes.body.data.id;

      await agent.post(`/api/documents/${docId}/index`);

      let capturedPipeline = null;
      const aggregateSpy = jest
        .spyOn(DocumentChunk, "aggregate")
        .mockImplementation(async (pipeline) => {
          capturedPipeline = pipeline;
          return [
            {
              documentId: new mongoose.Types.ObjectId(docId),
              taskId: new mongoose.Types.ObjectId(task._id),
              workspaceId: new mongoose.Types.ObjectId(workspace._id),
              originalFilename: "policy.txt",
              chunkIndex: 0,
              pageNumber: 1,
              text: "The Q4 release deadline is December 18, 2026.",
              score: 0.92
            }
          ];
        });

      const askRes = await agent
        .post(`/api/documents/${docId}/ask`)
        .send({ question: "When is the Q4 release deadline?" });

      expect(askRes.status).toBe(200);
      expect(askRes.body.success).toBe(true);
      expect(askRes.body.data.found).toBe(true);
      expect(askRes.body.data.answer).toContain("December 18, 2026");
      expect(askRes.body.data.sources).toHaveLength(1);
      expect(askRes.body.data.sources[0]).toMatchObject({
        originalFilename: "policy.txt",
        pageNumber: 1,
        chunkIndex: 0,
        score: 0.92
      });

      const vectorStage = capturedPipeline[0].$vectorSearch;
      expect(vectorStage.filter.workspaceId.toString()).toBe(workspace._id);
      expect(vectorStage.filter.documentId.toString()).toBe(docId);

      // Empty search result handling (must not hallucinate)
      aggregateSpy.mockResolvedValueOnce([]);
      const emptyRes = await agent
        .post(`/api/documents/${docId}/ask`)
        .send({ question: "What is the CEO's favorite color?" });

      expect(emptyRes.status).toBe(200);
      expect(emptyRes.body.data.found).toBe(false);
      expect(emptyRes.body.data.sources).toEqual([]);
      expect(emptyRes.body.data.answer).toContain("Information not found");
    });

    it("distinguishes chunks_stored from indexed and fails explicitly when Atlas Vector Search is missing, building, or unsupported", async () => {
      process.env.EMBEDDING_API_KEY = "test-embedding-key";
      mockOpenAiCompatibleFetch();

      const { agent } = await registerAndLoginUser({
        email: "novector@example.com"
      });
      await ensureWorkspaceForAgent(agent);
      const task = await createSampleTask(agent);

      const uploadRes = await agent
        .post("/api/documents/upload")
        .field("taskId", task._id)
        .attach("file", Buffer.from("Atlas Vector Search required."), {
          filename: "atlas.txt",
          contentType: "text/plain"
        });
      const docId = uploadRes.body.data.id;

      // 1. Unmocked MongoMemoryServer (unsupported deployment)
      const indexRes = await agent.post(`/api/documents/${docId}/index`);
      expect(indexRes.status).toBe(200);
      expect(indexRes.body.data.indexingStatus).toBe("chunks_stored");
      expect(indexRes.body.data.vectorSearchReady).toBe(false);
      expect(indexRes.body.data.chunkCount).toBe(1);

      const unsupportedAsk = await agent
        .post(`/api/documents/${docId}/ask`)
        .send({ question: "What is required?" });
      expect(unsupportedAsk.status).toBe(503);
      expect(unsupportedAsk.body.message).toContain("MongoDB Atlas connection required");

      // 2. Missing index on Atlas
      const spy = mockAtlasSearchIndexes([]);
      const missingAsk = await agent
        .post(`/api/documents/${docId}/ask`)
        .send({ question: "What is required?" });
      expect(missingAsk.status).toBe(503);
      expect(missingAsk.body.message).toContain("was not found");

      // 3. Invalid definition (missing filter fields)
      spy.mockReturnValue({
        toArray: async () => [
          {
            name: "pulseworks_document_chunks_vector",
            status: "READY",
            queryable: true,
            latestDefinition: {
              fields: [
                {
                  type: "vector",
                  path: "embedding",
                  numDimensions: 1536,
                  similarity: "cosine"
                }
              ]
            }
          }
        ]
      });
      const invalidDefAsk = await agent
        .post(`/api/documents/${docId}/ask`)
        .send({ question: "What is required?" });
      expect(invalidDefAsk.status).toBe(503);
      expect(invalidDefAsk.body.message).toContain("missing required filter fields");

      // 4. Building index on Atlas
      spy.mockReturnValue({
        toArray: async () => [
          {
            name: "pulseworks_document_chunks_vector",
            status: "BUILDING",
            queryable: false
          }
        ]
      });
      const buildingAsk = await agent
        .post(`/api/documents/${docId}/ask`)
        .send({ question: "What is required?" });
      expect(buildingAsk.status).toBe(503);
      expect(buildingAsk.body.message).toContain('currently "BUILDING"');

      // 5. Promotes chunks_stored -> indexed once Atlas index becomes READY
      spy.mockReturnValue({
        toArray: async () => [
          {
            name: "pulseworks_document_chunks_vector",
            status: "READY",
            queryable: true
          }
        ]
      });
      const promotedStatus = await agent.get(
        `/api/documents/${docId}/index-status`
      );
      expect(promotedStatus.status).toBe(200);
      expect(promotedStatus.body.data.indexingStatus).toBe("indexed");
      expect(promotedStatus.body.data.vectorSearchReady).toBe(true);

      // 6. Downgrades stale indexed -> chunks_stored on GET /api/documents if Atlas disappears
      spy.mockReturnValue({ toArray: async () => [] });
      const listAfterLost = await agent.get("/api/documents");
      expect(listAfterLost.status).toBe(200);
      expect(listAfterLost.body.data[0].indexingStatus).toBe("chunks_stored");
      expect(listAfterLost.body.data[0].vectorSearchReady).toBe(false);
    });

    it("cleans up Document and DocumentChunk records when a document or task is deleted", async () => {
      process.env.EMBEDDING_API_KEY = "test-embedding-key";
      mockOpenAiCompatibleFetch();

      const owner = await registerAndLoginUser({
        name: "Doc Admin",
        email: "docadmin@example.com"
      });
      const workspace = await ensureWorkspaceForAgent(owner.agent);
      const task = await createSampleTask(owner.agent);

      const uploadRes = await owner.agent
        .post("/api/documents/upload")
        .field("taskId", task._id)
        .attach("file", Buffer.from("Temporary specification document."), {
          filename: "temp.txt",
          contentType: "text/plain"
        });
      const docId = uploadRes.body.data.id;
      await owner.agent.post(`/api/documents/${docId}/index`);

      const otherMember = await registerAndLoginUser({
        name: "Other Member",
        email: "othermember@example.com"
      });
      await addMemberToWorkspace(workspace._id, otherMember.user.id, "Member");

      const forbiddenDel = await otherMember.agent.delete(
        `/api/documents/${docId}`
      );
      expect(forbiddenDel.status).toBe(403);

      const deleteRes = await owner.agent.delete(`/api/documents/${docId}`);
      expect(deleteRes.status).toBe(200);

      expect(await Document.findById(docId)).toBeNull();
      expect(await DocumentChunk.find({ documentId: docId })).toHaveLength(0);
    });
  });
});
