import { migrateReportCover } from "@/presets/cover-draft";
import type { ReportConfig } from "@/types/report";

interface StoredDraft {
  version: 1 | 2;
  report: ReportConfig;
}

export function openDraftStore(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("reporter", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("drafts");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function readDraft(db: IDBDatabase): Promise<ReportConfig | undefined> {
  return new Promise((resolve, reject) => {
    const request = db.transaction("drafts").objectStore("drafts").get("current");
    request.onsuccess = () => {
      const draft = request.result as StoredDraft | ReportConfig | undefined;
      const report = draft && "version" in draft ? draft.report : draft;
      resolve(report && migrateReportCover(report));
    };
    request.onerror = () => reject(request.error);
  });
}

export function saveDraft(db: IDBDatabase, report: ReportConfig): Promise<void> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("drafts", "readwrite", { durability: "strict" });
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error);
    transaction.objectStore("drafts").put({ version: 2, report } satisfies StoredDraft, "current");
  });
}
