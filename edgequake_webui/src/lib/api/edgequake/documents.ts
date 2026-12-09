/**
 * Domain API module — split from edgequake.ts (SPEC-017 UI-DRY-001).
 */

import { postMultipart, type MultipartUploadProgress } from "@/lib/upload/multipart-upload-client";
import { appendExtractionMode } from "@/lib/upload/extraction-mode-field";
import { buildPdfUploadFormData } from "@/lib/upload/pdf-upload-form-data";
import type { ExtractionModeWord } from "@/constants/extraction-mode";
import { api, DOCUMENTS_API_TIMEOUT_MS } from "../client";
import { buildQueryString, withQuery } from "../query-params";

import type {
    Document,
    DocumentStatusCounts,
    ListDocumentsResponse,
    PaginatedResponse,
    PaginationParams,
    PdfUploadOptions,
    PdfUploadResponse,
    UploadDocumentRequest,
    UploadDocumentResponse,
} from "@/types";

/** Extended paginated response that includes status_counts from the server. */
export interface DocumentsListResult extends PaginatedResponse<Document> {
  status_counts: DocumentStatusCounts;
}

export async function getDocuments(
  params?: PaginationParams & {
    status?: string;
    /** @implements SPEC-005 */
    date_from?: string;
    /** @implements SPEC-005 */
    date_to?: string;
    /** @implements SPEC-005 */
    document_pattern?: string;
  },
): Promise<DocumentsListResult> {
  const query = buildQueryString({
    page: params?.page,
    page_size: params?.page_size,
    sort_by: params?.sort_by,
    sort_order: params?.sort_order,
    status: params?.status,
    date_from: params?.date_from,
    date_to: params?.date_to,
    document_pattern: params?.document_pattern,
  });

  // API now returns { documents: [...], total, page, page_size, total_pages, has_more, status_counts }
  // Fail-fast: never spin skeletons until the browser TCP timeout under ingest load.
  const response = await api.get<ListDocumentsResponse>(
    withQuery("/documents", query),
    { timeoutMs: DOCUMENTS_API_TIMEOUT_MS },
  );

  return {
    items: response.documents || [],
    total: response.total || 0,
    page: response.page || 1,
    page_size: response.page_size || 20,
    total_pages:
      response.total_pages ||
      Math.ceil((response.total || 0) / (response.page_size || 20)),
    has_more:
      response.has_more ?? response.page * response.page_size < response.total,
    status_counts: response.status_counts || {
      pending: 0,
      processing: 0,
      completed: 0,
      failed: 0,
    },
  };
}

export async function getDocument(documentId: string): Promise<Document> {
  return api.get<Document>(`/documents/${documentId}`, {
    timeoutMs: DOCUMENTS_API_TIMEOUT_MS,
  });
}

export async function uploadDocument(
  data: UploadDocumentRequest,
): Promise<UploadDocumentResponse> {
  return api.post<UploadDocumentResponse>("/documents", data);
}

export async function uploadFile(
  file: File,
  options?: {
    onUploadProgress?: (progress: MultipartUploadProgress) => void;
    /** SPEC-160: omit to inherit the workspace default. */
    extraction_mode?: ExtractionModeWord;
  },
): Promise<UploadDocumentResponse> {
  const formData = new FormData();
  formData.append("file", file);
  appendExtractionMode(formData, options?.extraction_mode);

  return postMultipart<UploadDocumentResponse>("/documents/upload", formData, {
    fileSizeBytes: file.size,
    onProgress: options?.onUploadProgress,
  });
}

export type PdfUploadRequestOptions = PdfUploadOptions & {
  onUploadProgress?: (progress: MultipartUploadProgress) => void;
};

/**
 * Upload a PDF document for vision-based extraction.
 * @param file The PDF file to upload
 * @param options Upload options (vision settings, title, metadata)
 * @returns PDF upload response with processing status
 */
export async function uploadPdfDocument(
  file: File,
  options?: PdfUploadRequestOptions,
): Promise<PdfUploadResponse> {
  const formData = buildPdfUploadFormData(file, options);

  return postMultipart<PdfUploadResponse>("/documents/pdf", formData, {
    fileSizeBytes: file.size,
    onProgress: options?.onUploadProgress,
  });
}

/**
 * Response type for PDF progress endpoint.
 * Matches backend PdfUploadProgress struct (edgequake-tasks/src/progress.rs).
 *
 * WHY: The backend serializes is_complete/is_failed booleans (not a status
 * string), and phases as PhaseProgress objects (not a tagged union).
 * The hook computes a normalized `status` string from these fields.
 *
 * @implements OODA-19: PDF progress API integration
 */
export interface PdfProgressResponse {
  track_id: string;
  pdf_id: string;
  document_id?: string | null;
  filename: string;
  /** Computed by usePdfProgress hook from is_complete / is_failed */
  status?: "pending" | "processing" | "completed" | "failed";
  phases: PhaseProgressData[];
  overall_percentage: number;
  is_complete: boolean;
  is_failed: boolean;
  started_at: string;
  updated_at: string;
  completed_at?: string | null;
  eta_seconds?: number | null;
  /** Top-level error (set from the first failed phase message) */
  error?: string;
}

/**
 * Phase progress data from the backend PhaseProgress struct.
 *
 * WHY: Backend serializes phase status as `status: "active" | "complete" | ...`
 * (not a tagged union `type`), and uses `percentage` (not `percent`).
 * A `message` field carries real-time human-readable progress text.
 */
export interface PhaseProgressData {
  /** Phase identifier: "upload" | "pdf_conversion" | "chunking" | "embedding" | "extraction" | "graph_storage" */
  phase: string;
  /** Phase status: "pending" | "active" | "complete" | "failed" | "skipped" */
  status: "pending" | "active" | "complete" | "failed" | "skipped";
  current: number;
  total: number;
  /** Completion percentage 0–100 */
  percentage: number;
  /** Human-readable progress message, e.g. "Converting PDF: page 5/23 (22%)" */
  message: string;
  eta_seconds?: number | null;
  error?: PhaseErrorData | null;
  started_at?: string | null;
  completed_at?: string | null;
}

/**
 * Error details for a failed phase.
 */
export interface PhaseErrorData {
  message: string;
  code: string;
  retryable: boolean;
  suggestion: string;
  affected_item?: string | null;
}

/**
 * Legacy PhaseStatus discriminated union kept for backward compatibility
 * with components that haven't been updated yet.
 *
 * @deprecated Use PhaseProgressData instead.
 */
export type PhaseStatus =
  | { type: "pending" }
  | { type: "active"; current: number; total: number; percent: number }
  | { type: "completed" }
  | { type: "failed"; error: string };

/**
 * Response type for PDF retry/cancel operations.
 */
export interface PdfOperationResponse {
  success: boolean;
  pdf_id: string;
  message: string;
  task_id?: string;
}

/**
 * Get PDF upload progress by track ID.
 *
 * @implements OODA-19: PDF progress tracking
 * @param trackId The upload tracking ID
 * @returns Progress state with phase details
 */
export async function getPdfProgress(
  trackId: string,
): Promise<PdfProgressResponse> {
  return api.get<PdfProgressResponse>(`/documents/pdf/progress/${trackId}`);
}

/**
 * Authenticated SSE stream for PDF page progress (SPEC-149).
 * @see document-core.streamPdfProgress
 */
export { streamPdfProgress } from "./document-core";

/** @deprecated Use streamPdfProgress — EventSource cannot authenticate. */
export function createPdfProgressEventSource(_trackId: string): EventSource {
  throw new Error(
    "createPdfProgressEventSource is removed (SPEC-149). Use streamPdfProgress with AbortSignal.",
  );
}

/**
 * Retry a failed PDF processing.
 *
 * @implements OODA-19: PDF retry functionality
 * @param pdfId The PDF document ID
 * @returns Operation result with new task ID
 */
export async function retryPdfProcessing(
  pdfId: string,
): Promise<PdfOperationResponse> {
  return api.post<PdfOperationResponse>(`/documents/pdf/${pdfId}/retry`);
}

/**
 * Cancel an in-progress PDF processing.
 *
 * @implements OODA-19: PDF cancel functionality
 * @param pdfId The PDF document ID
 * @returns Operation result
 */
export async function cancelPdfProcessing(
  pdfId: string,
): Promise<PdfOperationResponse> {
  return api.delete<PdfOperationResponse>(`/documents/pdf/${pdfId}/cancel`);
}

// Keep the public document API surface stable while separating responsibilities.
export * from "./document-viewer";
export * from "./document-mutations";
