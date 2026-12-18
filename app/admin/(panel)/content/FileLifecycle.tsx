import { ConfirmButton } from "@/components/ConfirmButton";
import { fileLifecycle, retryFile } from "./files";

export function FileLifecycle({ id, table, status, textStatus, textError, canEdit }: { id: string; table: "notes" | "chapters"; status: string; textStatus: string; textError: string | null; canEdit: boolean }) {
  const btn = (op: string, label: string, danger = false) => (
    <form action={fileLifecycle} className="inline-form"><input type="hidden" name="id" value={id} /><input type="hidden" name="table" value={table} /><input type="hidden" name="op" value={op} />
      <ConfirmButton message={danger ? "Remove this? Students stop seeing it at once. You can restore it for a few days before it is deleted for good." : "Continue?"} className={danger ? "btn-danger" : "btn-ghost"}>{label}</ConfirmButton></form>
  );
  return (
    <div className="stack">
      <div className="card">
        <p>Status: <span className={`status-pill ${status}`}>{status.replaceAll("_", " ")}</span>{" "}
          Preparing: <b className={textStatus === "ready" ? "status-ok" : textStatus === "failed" ? "status-err" : "status-off"}>{textStatus === "ready" ? "Ready" : textStatus === "failed" ? "Failed — try again" : "Preparing…"}</b></p>
        {textError && <p className="error">{textError}</p>}
        {canEdit && textStatus !== "ready" && (
          <form action={retryFile} className="inline-form"><input type="hidden" name="id" value={id} /><input type="hidden" name="table" value={table} /><button className="btn-ghost">Try again</button></form>
        )}
      </div>
      {canEdit && (
        <div className="inline-form">
          {status === "draft" && textStatus === "ready" && btn("submit", "Send for checking")}
          {status === "waiting_for_checking" && btn("recall", "Take back to draft")}
          {status === "published" && btn("hide", "Hide from students")}
          {status === "hidden" && btn("unhide", "Show to students again")}
          {status === "removed" && btn("restore", "Restore")}
          {status !== "removed" && btn("remove", "Remove", true)}
        </div>
      )}
    </div>
  );
}
