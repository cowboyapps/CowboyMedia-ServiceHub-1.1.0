import { lazy, Suspense, useState, type ComponentType, type ComponentProps } from "react";
import { PageLoadBoundary, PageImportError } from "@/components/lazy-page";

// Same missing-chunk recovery as full pages, while preserving tool props.
function lazyTool<T extends ComponentType<any>>(load: () => Promise<{ default: T }>) {
  const loadTool = () => load().catch(error => { throw new PageImportError(error); });
  const Initial = lazy(loadTool);
  return function LazyTool(props: ComponentProps<T>) {
    const [attempt, setAttempt] = useState(() => ({ Tool: Initial, key: 0 }));
    const Tool = attempt.Tool as ComponentType<ComponentProps<T>>;
    return <PageLoadBoundary key={attempt.key} onRetry={() => setAttempt(current => ({ Tool: lazy(loadTool), key: current.key + 1 }))}>
      <Suspense fallback={<p role="status" className="p-3 text-sm text-muted-foreground">Loading tool…</p>}><Tool {...props} /></Suspense>
    </PageLoadBoundary>;
  };
}
export const LazyRichTextEditor = lazyTool(() => import("@/components/rich-text-editor").then(module => ({ default: module.RichTextEditor })));
export const LazyAdminDashboard = lazyTool(() => import("@/pages/admin-dashboard"));
export const LazyTelegramImportPanel = lazyTool(() => import("@/components/admin/telegram-import-panel").then(module => ({ default: module.TelegramImportPanel })));
export const LazyImageCropDialog = lazyTool(() => import("@/components/image-crop-dialog").then(module => ({ default: module.ImageCropDialog })));
export const LazyBillingSummaryView = lazyTool(() => import("@/components/billing-summary").then(module => ({ default: module.BillingSummaryView })));
export const LazyTicketAutoCloseSettings = lazyTool(() => import("@/components/ticket-auto-close-settings").then(module => ({ default: module.TicketAutoCloseSettingsPanel })));
