import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  FileText,
  Loader2,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react'
import {
  askDocumentQuestion,
  deleteDocument,
  getDocumentIndexStatus,
  indexDocument,
  uploadTaskDocument,
} from '../services/document'

const ALLOWED_EXTENSIONS = ['.pdf', '.docx', '.txt']
const MAX_DOCUMENT_SIZE_BYTES = 10 * 1024 * 1024

const STATUS_LABELS = {
  indexed: 'Indexed',
  chunks_stored: 'Chunks stored (Vector index needed)',
  processing: 'Indexing...',
  pending: 'Pending index',
  failed: 'Index failed',
}

const formatBytes = (bytes = 0) => {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export default function DocumentQuestionPanel({
  tasks,
  documents,
  selectedTaskId,
  onSelectTaskId,
  onDocumentsChange,
  onShowToast,
}) {
  const [selectedDocId, setSelectedDocId] = useState('')
  const [question, setQuestion] = useState('')
  const [uploading, setUploading] = useState(false)
  const [indexingDocId, setIndexingDocId] = useState('')
  const [asking, setAsking] = useState(false)
  const [error, setError] = useState('')
  const [qaResult, setQaResult] = useState(null)

  const fileInputRef = useRef(null)

  const activeTaskId = selectedTaskId || tasks[0]?.id || ''

  const visibleDocuments = useMemo(() => {
    if (!selectedTaskId) return documents
    return documents.filter((doc) => doc.task === selectedTaskId)
  }, [documents, selectedTaskId])

  useEffect(() => {
    if (visibleDocuments.length === 0) {
      setSelectedDocId('')
      return
    }
    const stillExists = visibleDocuments.some((doc) => doc.id === selectedDocId)
    if (!stillExists) {
      setSelectedDocId(visibleDocuments[0].id)
      setQaResult(null)
    }
  }, [visibleDocuments, selectedDocId])

  const selectedDocument = useMemo(
    () => visibleDocuments.find((doc) => doc.id === selectedDocId) || null,
    [visibleDocuments, selectedDocId]
  )

  const isSelectedDocSearchable = Boolean(
    selectedDocument &&
      selectedDocument.indexingStatus === 'indexed' &&
      selectedDocument.vectorSearchReady === true
  )

  const upsertDocumentInState = (updatedDoc) => {
    onDocumentsChange((current) => {
      const exists = current.some((doc) => doc.id === updatedDoc.id)
      if (!exists) return [updatedDoc, ...current]
      return current.map((doc) => (doc.id === updatedDoc.id ? updatedDoc : doc))
    })
  }

  const syncDocumentStatusFromServer = async (docId) => {
    const statusData = await getDocumentIndexStatus(docId)
    onDocumentsChange((current) =>
      current.map((doc) =>
        doc.id === docId
          ? {
              ...doc,
              indexingStatus: statusData.indexingStatus,
              vectorSearchReady: Boolean(
                statusData.indexingStatus === 'indexed' && statusData.vectorSearchReady
              ),
              vectorIndexName: statusData.vectorIndexName,
              vectorIndexStatus: statusData.vectorIndexStatus,
              indexingError: statusData.indexingError || '',
              chunkCount: statusData.chunkCount ?? doc.chunkCount,
            }
          : doc
      )
    )
    return statusData
  }

  const handleIndexDocument = async (docId) => {
    setIndexingDocId(docId)
    setError('')
    setQaResult(null)
    onDocumentsChange((current) =>
      current.map((doc) =>
        doc.id === docId
          ? {
              ...doc,
              indexingStatus: 'processing',
              vectorSearchReady: false,
              indexingError: '',
            }
          : doc
      )
    )
    try {
      const indexedDoc = await indexDocument(docId)
      upsertDocumentInState(indexedDoc)
      if (indexedDoc.indexingStatus === 'indexed' && indexedDoc.vectorSearchReady) {
        onShowToast?.(`Indexed "${indexedDoc.originalFilename}" (${indexedDoc.chunkCount} chunks)`)
      }
    } catch (err) {
      setError(err.message || 'Document indexing failed')
      onDocumentsChange((current) =>
        current.map((doc) =>
          doc.id === docId
            ? {
                ...doc,
                indexingStatus: 'failed',
                vectorSearchReady: false,
                indexingError: err.message,
              }
            : doc
        )
      )
    } finally {
      setIndexingDocId('')
    }
  }

  const handleVerifyVectorIndex = async (docId) => {
    setIndexingDocId(docId)
    setError('')
    setQaResult(null)
    try {
      const statusData = await syncDocumentStatusFromServer(docId)
      if (statusData.indexingStatus === 'indexed' && statusData.vectorSearchReady) {
        onShowToast?.(`Vector search is active for "${statusData.originalFilename}".`)
      }
    } catch (err) {
      setError(err.message || 'Failed to verify Atlas Vector Search index')
    } finally {
      setIndexingDocId('')
    }
  }

  const handleUploadButtonClick = () => {
    setError('')
    fileInputRef.current?.click()
  }

  const handleFileChange = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    if (!activeTaskId) {
      setError('Create or select a task before uploading a document.')
      return
    }

    const lowerName = file.name.toLowerCase()
    const hasValidExtension = ALLOWED_EXTENSIONS.some((ext) =>
      lowerName.endsWith(ext)
    )
    if (!hasValidExtension) {
      setError('Unsupported file type. Please upload a PDF, DOCX, or TXT document.')
      return
    }

    if (file.size > MAX_DOCUMENT_SIZE_BYTES) {
      setError('Document file size cannot exceed 10MB.')
      return
    }

    setUploading(true)
    setError('')
    setQaResult(null)

    try {
      const uploadedDoc = await uploadTaskDocument(activeTaskId, file)
      upsertDocumentInState(uploadedDoc)
      setSelectedDocId(uploadedDoc.id)
      onShowToast?.(`Uploaded "${uploadedDoc.originalFilename}". Generating embeddings...`)

      await handleIndexDocument(uploadedDoc.id)
    } catch (err) {
      setError(err.message || 'Failed to upload document')
    } finally {
      setUploading(false)
    }
  }

  const handleDeleteDocument = async (doc) => {
    setError('')
    try {
      await deleteDocument(doc.id)
      onDocumentsChange((current) => current.filter((item) => item.id !== doc.id))
      if (selectedDocId === doc.id) {
        setQaResult(null)
      }
      onShowToast?.(`Removed "${doc.originalFilename}"`)
    } catch (err) {
      setError(err.message || 'Failed to delete document')
    }
  }

  const handleAskQuestion = async (event) => {
    event.preventDefault()
    const cleanQuestion = question.trim()

    if (!selectedDocument) {
      setError('Select an indexed document first.')
      return
    }
    if (!isSelectedDocSearchable) {
      setError('Questions cannot be answered until Atlas Vector Search is configured and active.')
      return
    }
    if (!cleanQuestion) {
      setError('Please enter a question about the document.')
      return
    }

    setAsking(true)
    setError('')

    try {
      const result = await askDocumentQuestion(selectedDocument.id, cleanQuestion)
      setQaResult(result)
    } catch (err) {
      setQaResult(null)
      let synced = null
      try {
        synced = await syncDocumentStatusFromServer(selectedDocument.id)
      } catch {
        synced = null
      }

      if (synced && !synced.vectorSearchReady) {
        setError('')
      } else {
        setError(err.message || 'Failed to answer question')
      }
    } finally {
      setAsking(false)
    }
  }

  return (
    <section id="document-qa-panel" className="tasks-section doc-qa-section">
      <div className="section-heading">
        <div>
          <div className="section-kicker">DOCUMENT RAG ASSISTANT</div>
          <h2>Ask Questions on Attachment Documents</h2>
          <p>
            Upload PDF, DOCX, or TXT attachments to extract text, index vector embeddings, and ask grounded questions.
          </p>
        </div>

        <div className="section-actions">
          <select
            className="doc-task-select"
            value={selectedTaskId}
            onChange={(e) => {
              onSelectTaskId(e.target.value)
              setQaResult(null)
              setError('')
            }}
            aria-label="Filter documents by task"
          >
            <option value="">All workspace tasks</option>
            {tasks.map((task) => (
              <option key={task.id} value={task.id}>
                {task.title}
              </option>
            ))}
          </select>

          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,.txt"
            className="doc-file-input"
            aria-label="Select PDF, DOCX, or TXT document"
            onChange={handleFileChange}
          />

          <button
            type="button"
            className="button-primary doc-upload-btn"
            disabled={uploading}
            onClick={handleUploadButtonClick}
          >
            {uploading ? (
              <>
                <Loader2 size={15} className="spin-icon" /> Uploading...
              </>
            ) : (
              <>
                <Upload size={15} /> Upload document
              </>
            )}
          </button>
        </div>
      </div>

      {error && (
        <div className="doc-error-banner" role="alert">
          <AlertCircle size={15} />
          <span>{error}</span>
        </div>
      )}

      <div className="doc-qa-grid">
        <div className="doc-list-panel">
          <div className="doc-panel-header">
            <strong>Uploaded Documents ({visibleDocuments.length})</strong>
            <small>PDF, DOCX, TXT · up to 10 MB</small>
          </div>

          {visibleDocuments.length === 0 ? (
            <div className="doc-empty-box">
              <FileText size={20} />
              <strong>No documents uploaded yet</strong>
              <p>
                {tasks.length === 0
                  ? 'Create a task first, then attach a PDF, DOCX, or TXT document.'
                  : 'Upload a PDF, DOCX, or TXT document to index and ask questions.'}
              </p>
            </div>
          ) : (
            <div className="doc-items-list">
              {visibleDocuments.map((doc) => {
                const isSelected = doc.id === selectedDocId
                const isIndexing =
                  indexingDocId === doc.id || doc.indexingStatus === 'processing'
                const taskTitle =
                  tasks.find((t) => t.id === doc.task)?.title || 'Task attachment'

                return (
                  <div
                    key={doc.id}
                    className={`doc-item-card ${isSelected ? 'selected' : ''}`}
                    onClick={() => {
                      setSelectedDocId(doc.id)
                      setQaResult(null)
                      setError('')
                    }}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        setSelectedDocId(doc.id)
                        setQaResult(null)
                      }
                    }}
                  >
                    <div className="doc-item-top">
                      <div className="doc-item-name">
                        <FileText size={15} />
                        <span title={doc.originalFilename}>{doc.originalFilename}</span>
                      </div>
                      <div className="doc-item-actions" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          className="icon-button doc-mini-btn"
                          title={
                            doc.indexingStatus === 'chunks_stored'
                              ? 'Verify Atlas Vector Search index'
                              : 'Re-index document vectors'
                          }
                          aria-label={`Index ${doc.originalFilename}`}
                          disabled={isIndexing}
                          onClick={() =>
                            doc.indexingStatus === 'chunks_stored'
                              ? handleVerifyVectorIndex(doc.id)
                              : handleIndexDocument(doc.id)
                          }
                        >
                          <RefreshCw size={13} className={isIndexing ? 'spin-icon' : ''} />
                        </button>
                        <button
                          type="button"
                          className="icon-button doc-mini-btn"
                          title="Delete document"
                          aria-label={`Delete ${doc.originalFilename}`}
                          onClick={() => handleDeleteDocument(doc)}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>

                    <div className="doc-item-meta">
                      <span className={`doc-status-pill status-${doc.indexingStatus}`}>
                        {isIndexing ? 'Indexing...' : STATUS_LABELS[doc.indexingStatus] || doc.indexingStatus}
                        {(doc.indexingStatus === 'indexed' || doc.indexingStatus === 'chunks_stored')
                          ? ` · ${doc.chunkCount} chunks`
                          : ''}
                      </span>
                      <span>{doc.pageCount} pg</span>
                      <span>{formatBytes(doc.sizeBytes)}</span>
                    </div>

                    <div className="doc-item-task">{taskTitle}</div>

                    {(doc.indexingStatus === 'failed' || doc.indexingStatus === 'chunks_stored') &&
                      doc.indexingError && (
                        <div className="doc-item-error">{doc.indexingError}</div>
                      )}
                  </div>
                )
              })}
            </div>
          )}
        </div>

        <div className="doc-ask-panel">
          <div className="doc-panel-header">
            <strong>
              <Sparkles size={14} />{' '}
              {selectedDocument
                ? `Ask about: ${selectedDocument.originalFilename}`
                : 'Select a document to ask questions'}
            </strong>
            {selectedDocument?.vectorProvider && (
              <small>Vector store: {selectedDocument.vectorProvider}</small>
            )}
          </div>

          <form className="doc-question-form" onSubmit={handleAskQuestion}>
            {selectedDocument && isSelectedDocSearchable && !error && (
              <div className="doc-ready-notice">
                <CheckCircle2 size={14} />
                <span>
                  Document ready for questions · {selectedDocument.chunkCount} chunks searchable in{' '}
                  {selectedDocument.vectorIndexName || 'MongoDB Atlas Vector Search'}.
                </span>
              </div>
            )}
            {selectedDocument && !isSelectedDocSearchable && (
              <div
                className={`doc-index-notice ${
                  selectedDocument.indexingStatus === 'failed' ||
                  (selectedDocument.indexingStatus === 'chunks_stored' &&
                    selectedDocument.vectorIndexStatus !== 'BUILDING' &&
                    selectedDocument.vectorIndexStatus !== 'INITIAL_SYNC')
                    ? 'doc-index-error'
                    : ''
                }`}
              >
                {indexingDocId === selectedDocument.id ||
                selectedDocument.indexingStatus === 'processing' ? (
                  <>
                    <Loader2 size={14} className="spin-icon" />
                    <span>
                      Indexing document chunks and generating vector embeddings... Questions will be enabled once indexing completes.
                    </span>
                  </>
                ) : (
                  <>
                    <AlertCircle size={14} />
                    <span>
                      {selectedDocument.indexingStatus === 'failed'
                        ? `Indexing failed: ${selectedDocument.indexingError || 'Unknown error'}`
                        : selectedDocument.indexingStatus === 'chunks_stored'
                          ? selectedDocument.vectorIndexStatus === 'UNSUPPORTED_DEPLOYMENT'
                            ? 'MongoDB Atlas connection required. Document chunks are stored, but questions cannot be answered until Atlas Vector Search is configured.'
                            : selectedDocument.vectorIndexStatus === 'MISSING'
                              ? `Vector index missing: ${selectedDocument.indexingError}`
                              : selectedDocument.vectorIndexStatus === 'BUILDING' ||
                                  selectedDocument.vectorIndexStatus === 'INITIAL_SYNC'
                                ? `Index still building: ${selectedDocument.indexingError}`
                                : selectedDocument.indexingError ||
                                  'MongoDB Atlas connection required. Document chunks are stored, but questions cannot be answered until Atlas Vector Search is configured.'
                          : 'This document must be indexed before asking questions.'}
                    </span>
                    <button
                      type="button"
                      className="button-secondary doc-retry-btn"
                      onClick={() =>
                        selectedDocument.indexingStatus === 'chunks_stored'
                          ? handleVerifyVectorIndex(selectedDocument.id)
                          : handleIndexDocument(selectedDocument.id)
                      }
                    >
                      <RefreshCw size={12} />{' '}
                      {selectedDocument.indexingStatus === 'chunks_stored'
                        ? 'Verify Vector Index'
                        : 'Index Now'}
                    </button>
                  </>
                )}
              </div>
            )}
            <textarea
              rows={3}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={
                isSelectedDocSearchable
                  ? 'Ask a question grounded in this document (e.g., What are the main deliverables or deadlines?)'
                  : selectedDocument
                    ? 'Question answering is disabled until Atlas Vector Search is configured and active.'
                    : 'Upload or select a document on the left first...'
              }
              maxLength={1000}
              disabled={!isSelectedDocSearchable || asking}
              aria-label="Ask a question about the selected document"
            />
            <div className="doc-form-footer">
              <small>{question.length}/1000 characters</small>
              <button
                type="submit"
                className="button-primary"
                disabled={
                  asking ||
                  !isSelectedDocSearchable ||
                  !question.trim()
                }
              >
                {asking ? (
                  <>
                    <Loader2 size={15} className="spin-icon" /> Searching & Answering...
                  </>
                ) : (
                  <>
                    <Send size={14} /> Ask Question
                  </>
                )}
              </button>
            </div>
          </form>

          {qaResult && (
            <div className="doc-answer-box">
              <div className="doc-answer-header">
                {qaResult.found ? (
                  <span className="doc-answer-badge found">
                    <CheckCircle2 size={14} /> Grounded Answer
                  </span>
                ) : (
                  <span className="doc-answer-badge not-found">
                    <AlertCircle size={14} /> Not Found in Document
                  </span>
                )}
                <small>
                  {qaResult.document?.originalFilename}
                  {qaResult.provider ? ` · ${qaResult.provider}` : ''}
                </small>
              </div>

              <div className="doc-answer-text">{qaResult.answer}</div>

              {Array.isArray(qaResult.sources) && qaResult.sources.length > 0 && (
                <div className="doc-sources-wrap">
                  <div className="doc-sources-title">
                    <BookOpen size={13} /> Source References ({qaResult.sources.length})
                  </div>
                  <div className="doc-sources-list">
                    {qaResult.sources.map((source, idx) => (
                      <div
                        key={`${source.documentId}-${source.chunkIndex}-${idx}`}
                        className="doc-source-item"
                      >
                        <div className="doc-source-meta">
                          <strong>{source.originalFilename}</strong>
                          <span>
                            Page {source.pageNumber} · Chunk {source.chunkIndex + 1} · Score{' '}
                            {source.score}
                          </span>
                        </div>
                        <p>{source.excerpt}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
