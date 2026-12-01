"use client";

// The ⋯ menu on a feed post.
// Your posts: Edit, Delete, Copy link. Other people's: Save, Copy link, Hide, Report.
import { useEffect, useRef, useState } from "react";
import { Bookmark, BookmarkCheck, EyeOff, Flag, Link2, MoreHorizontal, Pencil, Trash2 } from "lucide-react";

export const REPORT_REASONS = ["Spam or scam", "Harassment or hate", "Nudity or violence", "Stolen music or copyright", "Fake account", "Something else"];

type Props = {
  isMine: boolean;
  saved: boolean;
  postUrl: string;
  onEdit: () => void;
  onDelete: () => void;
  onToggleSave: () => void;
  onHide: () => void;
  onReport: () => void;
};

export default function PostMenu({ isMine, saved, postUrl, onEdit, onDelete, onToggleSave, onHide, onReport }: Props) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // Close on outside click or Escape.
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  async function copy() {
    await navigator.clipboard?.writeText(postUrl).catch(() => {});
    setCopied(true);
    setTimeout(() => {
      setCopied(false);
      setOpen(false);
    }, 900);
  }

  const item = "w-full flex items-center gap-3 px-3 py-2.5 text-sm text-left text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-zinc-800 rounded-lg";
  const run = (fn: () => void) => () => {
    setOpen(false);
    fn();
  };

  return (
    <div ref={ref} className="relative flex-shrink-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Post options"
        className="w-8 h-8 grid place-items-center rounded-full text-gray-500 hover:bg-gray-100 dark:hover:bg-zinc-800 hover:text-gray-800 dark:hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
      >
        <MoreHorizontal className="w-5 h-5" aria-hidden="true" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-9 z-20 w-56 rounded-xl border border-gray-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-1.5 shadow-lg">
          {isMine && (
            <>
              <button type="button" role="menuitem" className={item} onClick={run(onEdit)}><Pencil className="w-4 h-4 text-emerald-600" aria-hidden="true" /> Edit post</button>
              <button type="button" role="menuitem" className={`${item} !text-red-600 hover:!bg-red-50 dark:hover:!bg-red-950/30`} onClick={run(onDelete)}><Trash2 className="w-4 h-4" aria-hidden="true" /> Delete post</button>
            </>
          )}
          <button type="button" role="menuitem" className={item} onClick={run(onToggleSave)}>
            {saved ? <BookmarkCheck className="w-4 h-4 text-emerald-600" aria-hidden="true" /> : <Bookmark className="w-4 h-4 text-emerald-600" aria-hidden="true" />}
            {saved ? "Remove from saved" : "Save for later"}
          </button>
          <button type="button" role="menuitem" className={item} onClick={copy}><Link2 className="w-4 h-4 text-emerald-600" aria-hidden="true" /> {copied ? "Link copied" : "Copy link"}</button>
          {!isMine && (
            <>
              <button type="button" role="menuitem" className={item} onClick={run(onHide)}><EyeOff className="w-4 h-4 text-gray-500" aria-hidden="true" /> Hide this post</button>
              <button type="button" role="menuitem" className={item} onClick={run(onReport)}><Flag className="w-4 h-4 text-gray-500" aria-hidden="true" /> Report post</button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/** A small GRID-styled dialog for confirming a delete or choosing a report reason. */
export function Dialog({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} className="w-full max-w-md rounded-2xl bg-white dark:bg-zinc-900 p-5 shadow-xl">
        <h2 className="text-lg font-bold text-gray-900 dark:text-white">{title}</h2>
        {children}
      </div>
    </div>
  );
}
