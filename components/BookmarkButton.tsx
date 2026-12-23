"use client";

import { useActionState } from "react";
import { toggleBookmark, type BookmarkResult } from "@/lib/student/actions";
import { Icon } from "./Icon";

/** Save/saved for a note or chapter. Says what happened: the label changes and the result is announced. */
export function BookmarkButton({ type, id, back, saved }: { type: "note" | "chapter"; id: string; back: string; saved: boolean }) {
  const [r, action, pending] = useActionState<BookmarkResult, FormData>(toggleBookmark, {});
  return (
    <form action={action} className="bookmark">
      <input type="hidden" name="type" value={type} /><input type="hidden" name="id" value={id} /><input type="hidden" name="back" value={back} />
      <span role="status" className={r.error ? "error" : "sr-only"}>{r.error ?? (r.on === undefined ? "" : r.on ? "Saved to Bookmarks" : "Removed from Bookmarks")}</span>
      <button className="btn-ghost" aria-pressed={saved} aria-label={saved ? "Remove bookmark" : "Bookmark"} disabled={pending}><Icon name="bookmark" size={17} />{` ${saved ? "Saved" : "Save"}`}</button>
    </form>
  );
}
