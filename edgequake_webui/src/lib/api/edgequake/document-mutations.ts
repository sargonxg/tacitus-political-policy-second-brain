/** Document lifecycle, deletion impact, retry and search API. */
import { api } from "../client";
import { buildQueryString, withQuery } from "../query-params";

/** Async delete admit response (HTTP 202). Terminal state arrives via WebSocket. */
export interface DeleteDocumentAccepted {
  document_id: string;
  deleted: boolean;
  accepted: boolean;
  track_id?: string | null;
  chunks_deleted: number;
  entities_affected: number;
  relationships_affected: number;
  embeddings_deleted?: number;
  partial_failure?: boolean;
  partial_failure_reason?: string | null;
}

export async function deleteDocument(
  documentId: string,
): Promise<DeleteDocumentAccepted> {
  // Fast admit — cascade runs as a background job; do not wait on graph size.
  return api.delete<DeleteDocumentAccepted>(`/documents/${documentId}`);
}

export interface DeleteAllDocumentsResponse {
  /** True when wipe was accepted asynchronously (HTTP 202). */
  accepted?: boolean;
  /** Durable WorkspaceWipe task track id for WS correlation / poll. */
  wipe_track_id?: string;
  /** Planned delete count at admit time (final counts arrive via WS/task). */
  deleted_count: number;
  total_chunks_deleted?: number;
  total_entities_removed?: number;
  total_relationships_removed?: number;
  total_pdfs_deleted?: number;
  skipped_count?: number;
  skipped_documents?: string[];
}

export async function deleteAllDocuments(): Promise<DeleteAllDocumentsResponse> {
  // ISSUE-309: server returns 202 + wipe_track_id; terminal via WS or task poll.
  return api.delete<DeleteAllDocumentsResponse>("/documents");
}

/** SPEC-084 / GH-317: selected multi-delete (one durable batch task). */
export interface BatchDeleteDocumentsResponse {
  accepted: boolean;
  batch_track_id: string;
  planned_delete_count: number;
}

export async function batchDeleteDocuments(
  documentIds: string[],
): Promise<BatchDeleteDocumentsResponse> {
  return api.post<BatchDeleteDocumentsResponse>("/documents/batch-delete", {
    document_ids: documentIds,
  });
}

// ---------------------------------------------------------------------------
// Deletion Impact Analysis (SPEC-050)
// ---------------------------------------------------------------------------

/**
 * Pre-delete impact analysis — shows what will be removed without actually deleting.
 *
 * @implements SPEC-050: Show impact before confirm.
 * @implements SPEC-050/EC-2: Shared entity semantics.
 */
export interface DeletionImpact {
  /** Document ID being analysed. */
  document_id: string;
  /** Number of chunks (KV records) that would be deleted. */
  chunks_to_delete: number;
  /**
   * Entities that would be fully removed (no other source documents).
   * SPEC-050/EC-1: These entities exist ONLY in this document → DELETED.
   */
  entities_to_remove: number;
  /**
   * Entities that would be updated (still referenced by other documents).
   * SPEC-050/EC-2: These entities SURVIVE with pruned source_ids.
   * They are NOT deleted — they persist in the graph with fewer supporting sources.
   */
  entities_to_update: number;
  /**
   * Relationships that would be fully removed.
   * Includes exclusive relationships AND those whose endpoint entity is removed.
   */
  relationships_to_remove: number;
  /**
   * Relationships that would be updated (still referenced by other documents).
   * SPEC-050/EC-6: These relationships SURVIVE with pruned source_ids.
   */
  relationships_to_update: number;
  /** Always true — this endpoint is read-only. */
  preview_only: boolean;
}

/**
 * Fetch deletion impact for a document without deleting it.
 *
 * @implements SPEC-050: Pre-delete impact analysis.
 * @param documentId The document to analyse.
 */
export async function getDeletionImpact(
  documentId: string,
): Promise<DeletionImpact> {
  return api.get<DeletionImpact>(`/documents/${documentId}/deletion-impact`);
}

/**
 * Reprocess intent for a document.
 * - `entities`: reuse cached markdown, only re-run the KG pipeline (default).
 * - `full`: re-run PDF -> markdown conversion from the stored PDF bytes
 *   (spends vision tokens) before re-running the KG pipeline.
 */
export type ReprocessMode = "entities" | "full";

/**
 * Reprocess a single document by its document ID.
 * Uses the reprocess endpoint with document_id filter and force flag.
 * @param documentId The ID of the document to reprocess
 * @param force Whether to force reprocess even if document is not failed (default: true)
 * @param mode Reprocess intent: "entities" (reuse markdown) or "full" (re-convert PDF)
 */
export async function reprocessDocument(
  documentId: string,
  force: boolean = true,
  mode: ReprocessMode = "entities",
): Promise<ReprocessFailedResponse> {
  return api.post<ReprocessFailedResponse>("/documents/reprocess", {
    document_id: documentId,
    force,
    max_documents: 1,
    mode,
  });
}

/**
 * Scan input directory for new documents.
 * Triggers background scanning and processing of new files.
 * @param path Optional path to scan (defaults to configured input directory)
 */
export async function scanDocuments(
  path?: string,
): Promise<{ track_id: string; message: string }> {
  return api.post<{ track_id: string; message: string }>(
    "/documents/scan",
    path ? { path } : {},
  );
}

/**
 * Per-document progress identity from a reprocess response (SPEC-054 SSOT).
 */
export interface ReprocessDocumentTaskId {
  document_id: string;
  /** Server task track_id — sole progress / cancel / WS key */
  task_id: string;
}

/**
 * Response from reprocess failed documents endpoint.
 *
 * @implements OODA-37 - Fixed response type to match backend ReprocessFailedResponse
 */
export interface ReprocessFailedResponse {
  /** Batch correlation id (`reprocess_*`) — NOT a progress subscription key */
  track_id: string;
  /** Number of failed documents found */
  failed_found: number;
  /** Number of documents queued for reprocessing */
  requeued: number;
  /** Documents matched but not enqueued */
  skipped?: number;
  /** Counts by skip reason when requeued is less than expected */
  skip_reasons?: Record<string, number>;
  /** List of document IDs being reprocessed */
  document_ids: string[];
  /** Progress key when exactly one document was requeued (DRY with upload task_id) */
  task_id?: string | null;
  /** Per-document task ids for multi-doc honesty */
  document_task_ids?: ReprocessDocumentTaskId[];
}

/**
 * Reprocess all failed documents.
 * Retries processing of documents that previously failed.
 *
 * Sends an empty JSON body `{}` so Axum's Json<T> extractor does not
 * reject the request with 400 (empty body is not valid JSON).
 *
 * @returns ReprocessFailedResponse with track_id, counts, and document_ids
 */
export async function reprocessFailedDocuments(): Promise<ReprocessFailedResponse> {
  // WHY: Backend requires a JSON body (even empty {}); sending no body causes HTTP 400
  // "EOF while parsing a value at line 1 column 0"
  return api.post<ReprocessFailedResponse>("/documents/reprocess", {});
}

/**
 * Response from retry chunks endpoint.
 */
export interface RetryChunksResponse {
  /** Document ID */
  document_id: string;
  /** Number of chunks queued for retry */
  chunks_queued: number;
  /** Specific chunk indices being retried */
  chunk_indices: number[];
  /** Status message */
  message: string;
  /** Whether the feature is fully implemented */
  implemented: boolean;
}

/**
 * Information about a failed chunk.
 */
export interface FailedChunkApiInfo {
  /** Chunk index within the document */
  chunk_index: number;
  /** Chunk identifier */
  chunk_id: string;
  /** Error message from the failed extraction */
  error_message: string;
  /** Whether the failure was due to timeout */
  was_timeout: boolean;
  /** Number of retry attempts so far */
  retry_attempts: number;
  /** Current status: pending, retrying, succeeded, abandoned */
  status: string;
}

/**
 * Response from list failed chunks endpoint.
 */
export interface ListFailedChunksResponse {
  /** Document ID */
  document_id: string;
  /** List of failed chunks */
  failed_chunks: FailedChunkApiInfo[];
  /** Total number of chunks in the document */
  total_chunks: number;
  /** Number of successful chunks */
  successful_chunks: number;
}

/**
 * Retry failed chunks for a specific document.
 *
 * @implements OODA-03 - Chunk-level retry queue
 *
 * Note: This is a scaffolding endpoint. Full implementation pending.
 * Currently returns a placeholder response with implemented=false.
 *
 * @param documentId The ID of the document
 * @param chunkIndices Specific chunk indices to retry. If empty, retries all failed chunks.
 * @param force Whether to force retry even if chunk already succeeded
 */
export async function retryFailedChunks(
  documentId: string,
  chunkIndices: number[] = [],
  force: boolean = false,
): Promise<RetryChunksResponse> {
  return api.post<RetryChunksResponse>(
    `/documents/${documentId}/retry-chunks`,
    { chunk_indices: chunkIndices, force, max_retries: 3 },
  );
}

/**
 * List failed chunks for a document.
 *
 * @implements OODA-03 - Chunk-level retry queue
 *
 * @param documentId The ID of the document
 */
export async function listFailedChunks(
  documentId: string,
): Promise<ListFailedChunksResponse> {
  return api.get<ListFailedChunksResponse>(
    `/documents/${documentId}/failed-chunks`,
  );
}

/**
 * Search documents by title for the scope picker (type-ahead).
 * Returns minimal projections (id, title, status) — no chunk/entity counts.
 * @implements SPEC-031: Document search endpoint
 */
export async function searchDocuments(params: {
  q?: string;
  page_size?: number;
  status?: string;
}): Promise<import("@/types").DocumentSearchResponse> {
  const query = buildQueryString({
    q: params.q,
    page_size: params.page_size ?? 20,
    status: params.status ?? "completed",
  });
  return api.get<import("@/types").DocumentSearchResponse>(
    withQuery("/documents/search", query),
  );
}
