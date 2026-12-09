/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Span } from "@/lib/api/policy";
import { SourceInspector } from "./source-inspector";
import { CapsulePanel } from "./capsule-panel";
const mocks = vi.hoisted(() => ({ inspect: vi.fn(), sources: vi.fn(), preview: vi.fn() }));
vi.mock("@/lib/api/policy", () => ({ policy: mocks }));
afterEach(() => { cleanup(); vi.resetAllMocks(); });

const span = (source: string): Span => ({
  source, text_hash: source, start: 0, end: 4, locator: null,
  original_language: "en", translation: null,
});
const response = (id: string) => ({
  passage: "Passage " + id,
  source: { id, title: id, version: 1, author: null, language: "en",
    published_at: 0, valid_from: null, valid_until: 42, source_family: id,
    redistributable: false, license: null },
});

describe("Policy evidence scope", () => {
  it("clears prior evidence and ignores a late response when the source changes", async () => {
    let resolveOld!: (value: ReturnType<typeof response>) => void;
    mocks.inspect.mockImplementationOnce(() => new Promise(resolve => { resolveOld = resolve; }))
      .mockResolvedValueOnce(response("new"));
    const { rerender } = render(<SourceInspector span={span("old")} onClose={() => {}} />);
    rerender(<SourceInspector span={span("new")} onClose={() => {}} />);
    await screen.findByText("Passage new");
    expect(screen.getByLabelText(/Publication time/)).toHaveValue(0);
    expect(screen.getByLabelText(/World-valid until/)).toHaveValue(42);
    await act(async () => { resolveOld(response("old")); });
    expect(screen.queryByText("Passage old")).not.toBeInTheDocument();
    expect(screen.getByText("Passage new")).toBeInTheDocument();
  });

  it("does not authorize export using a preview for a changed selection", async () => {
    mocks.sources.mockResolvedValue({ sources: [{ key: "s@1", title: "Evidence", version: 1, redistributable: true }] });
    let resolvePreview!: (value: { preview_hash: string; files: Record<string,string>; warning: string }) => void;
    mocks.preview.mockImplementation(() => new Promise(resolve => { resolvePreview = resolve; }));
    render(<CapsulePanel analysis={null} methods={[]} onImported={() => {}} />);
    fireEvent.click(await screen.findByLabelText(/Evidence · v1/));
    fireEvent.click(screen.getByRole("button", { name: "Inspect exact export" }));
    await waitFor(() => expect(mocks.preview).toHaveBeenCalledTimes(1));
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Changed title" } });
    await act(async () => { resolvePreview({ preview_hash: "old", files: {}, warning: "Old preview" }); });
    expect(screen.getByRole("button", { name: "Export native capsule" })).toBeDisabled();
    expect(screen.queryByText("Old preview")).not.toBeInTheDocument();
  });
});
