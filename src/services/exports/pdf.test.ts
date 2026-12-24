import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("html2canvas", () => ({
  default: vi.fn(async () => {
    throw new Error("stop after the iframe is set up");
  })
}));

vi.mock("jspdf", () => ({ jsPDF: class {} }));
vi.mock("./files", () => ({ saveFileToDevice: vi.fn() }));
vi.mock("../ui/toast", () => ({ showToast: vi.fn() }));

// The text-PDF path is skipped so the image-PDF path (the iframe) runs.
vi.mock("./pdfDocuments", () => ({
  createWriter: () => ({ lenient: false, unsupported: true, finish: () => {} })
}));
vi.mock("./pdfSurface", () => ({ createJsPdfSurface: () => ({}) }));

import { savePdfDocument } from "./pdf";
import type { ReportTheme } from "./reportTemplate";

interface FakeIframe {
  attrs: Record<string, string>;
  srcdoc: string;
  removed: boolean;
}

describe("PDF report iframe", () => {
  const iframes: FakeIframe[] = [];

  beforeEach(() => {
    iframes.length = 0;
    vi.spyOn(console, "error").mockImplementation(() => {});

    vi.stubGlobal("document", {
      body: { appendChild: () => {} },
      createElement: () => {
        const frame: FakeIframe & Record<string, unknown> = {
          attrs: {},
          srcdoc: "",
          removed: false,
          style: { cssText: "", height: "" },
          contentDocument: {
            body: { scrollHeight: 10 },
            documentElement: { scrollHeight: 10 }
          },
          setAttribute(name: string, value: string) {
            frame.attrs[name] = value;
          },
          addEventListener(_event: string, handler: () => void) {
            handler();
          },
          remove() {
            frame.removed = true;
          }
        };

        iframes.push(frame);
        return frame;
      }
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("is sandboxed so no script can run inside a report", async () => {
    const html = "<p>&lt;img src=x onerror=alert(1)&gt;</p>";

    await savePdfDocument(
      "report",
      {} as ReportTheme,
      () => {},
      () => html
    );

    expect(iframes).toHaveLength(1);

    const sandbox = iframes[0].attrs.sandbox;

    expect(sandbox).toBeDefined();
    expect(sandbox).toContain("allow-same-origin");
    expect(sandbox).not.toContain("allow-scripts");
    expect(iframes[0].srcdoc).toBe(html);
  });

  it("removes the iframe when drawing fails", async () => {
    await savePdfDocument(
      "report",
      {} as ReportTheme,
      () => {},
      () => "<p>x</p>"
    );

    expect(iframes[0].removed).toBe(true);
  });
});
