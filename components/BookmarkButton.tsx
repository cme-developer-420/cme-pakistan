"use client";

import { useActionState } from "react";
import { toggleBookmark, type BookmarkResult } from "@/lib/student/actions";
import { SubmitButton } from "./Form";
import { Icon } from "./Icon";

/** Save/saved for a note. Says what happened: the label changes and the result is announced. */
export function BookmarkButton({ type, id, back, saved }: { type: "note"; id: string; back: string; saved: boolean }) {
  const [r, action] = useActionState<BookmarkResult, FormData>(toggleBookmark, {});
  return (
    <form action={action} className="bookmark">
      <input type="hidden" name="type" value={type} /><input type="hidden" name="id" value={id} /><input type="hidden" name="back" value={back} />
      <span role="status" className={r.error ? "error" : "sr-only"}>{r.error ?? (r.on === undefined ? "" : r.on ? "Saved to Bookmarks" : "Removed from Bookmarks")}</span>
      <SubmitButton className="btn-ghost" busy="Saving…" aria-pressed={saved} aria-label={saved ? "Remove bookmark" : "Bookmark"}><Icon name="bookmark" size={17} />{` ${saved ? "Saved" : "Save"}`}</SubmitButton>
    </form>
  );
}
