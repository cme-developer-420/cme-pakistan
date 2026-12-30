import { SubmitButton, type Question } from "@/components/Form";
import { ConfirmButton } from "@/components/ConfirmButton";
import { fileLifecycle, retryFile } from "./files";

export function FileLifecycle({ id, title, status, textStatus, textError, canEdit }: { id: string; title: string; status: string; textStatus: string; textError: string | null; canEdit: boolean }) {
  const ASK: Record<string, Question> = {
    submit: { title: "Send these notes for checking?", text: `A reviewer checks “${title}” before students see it.`, yes: "Send" },
    recall: { title: "Take these notes back?", text: `“${title}” becomes a draft again and leaves the list of the reviewers.`, yes: "Take back" },
    hide: { title: "Hide these notes?", text: `“${title}” is hidden from students, search and the AI at once. You can show it again at any time.`, yes: "Hide" },
    unhide: { title: "Show these notes again?", text: `Students, search and the AI can use “${title}” again.`, yes: "Show" },
    restore: { title: "Restore these notes?", text: `“${title}” comes back. Students see it only after you show or publish it.`, yes: "Restore" },
    remove: { title: "Delete these notes?", text: `Students, search and the AI stop using “${title}” at once. You can bring it back from Removed for a few days.`, yes: "Delete", danger: true },
  };
  const btn = (op: string, label: string) => (
    <form action={fileLifecycle} className="inline-form"><input type="hidden" name="id" value={id} /><input type="hidden" name="op" value={op} />
      <ConfirmButton ask={ASK[op]} className={ASK[op].danger ? "btn-danger" : "btn-ghost"}>{label}</ConfirmButton></form>
  );
  return (
    <div className="stack">
      <div className="card">
        <p>Status: <span className={`status-pill ${status}`}>{status.replaceAll("_", " ")}</span>{` Preparing: `}<b className={textStatus === "ready" ? "status-ok" : textStatus === "failed" ? "status-err" : "status-off"}>{textStatus === "ready" ? "Ready" : textStatus === "failed" ? "Failed, try again" : "Preparing…"}</b></p>
        {textError && <p className="error">{textError}</p>}
        {canEdit && textStatus === "preparing" && <p className="muted">The file is being sent or read. If you closed the website before it had arrived, choose it again below.</p>}
        {canEdit && textStatus === "failed" && (
          <form action={retryFile} className="inline-form"><input type="hidden" name="id" value={id} /><SubmitButton className="btn-ghost" busy="Reading…">Try again</SubmitButton></form>
        )}
      </div>
      {canEdit && (
        <div className="inline-form">
          {status === "draft" && textStatus === "ready" && btn("submit", "Send for checking")}
          {status === "waiting_for_checking" && btn("recall", "Take back to draft")}
          {status === "published" && btn("hide", "Hide from students")}
          {status === "hidden" && btn("unhide", "Show to students again")}
          {status === "removed" && btn("restore", "Restore")}
          {status !== "removed" && btn("remove", "Delete")}
        </div>
      )}
    </div>
  );
}
