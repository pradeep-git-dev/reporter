import { migrateReportCover } from "@/presets/cover-draft";
import type { ChapterItem, ReportConfig } from "@/types/report";

export interface ImportDraft {
  source: string;
  html: string;
  numbered: boolean;
  review?: ChapterItem[];
}

export interface DraftWorkspace {
  report: ReportConfig;
  importDraft?: ImportDraft;
  contentMode?: "chapters" | "import";
}

type StoredDraft = { version: 1 | 2; report: ReportConfig } | (DraftWorkspace & { version: 3 });

export function openDraftStore(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("reporter", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("drafts");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function readDraft(db: IDBDatabase): Promise<DraftWorkspace | undefined> {
  return new Promise((resolve, reject) => {
    const request = db.transaction("drafts").objectStore("drafts").get("current");
    request.onsuccess = () => {
      const draft = request.result as StoredDraft | ReportConfig | undefined;
      if (!draft) return resolve(undefined);
      const workspace = "version" in draft ? draft : { report: draft };
      resolve({ ...workspace, report: migrateReportCover(workspace.report) });
    };
    request.onerror = () => reject(request.error);
  });
}

export function saveDraft(db: IDBDatabase, workspace: DraftWorkspace): Promise<void> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("drafts", "readwrite", { durability: "strict" });
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error);
    transaction.objectStore("drafts").put({ ...workspace, version: 3 } satisfies StoredDraft, "current");
  });
}
