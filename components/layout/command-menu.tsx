"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { Search } from "lucide-react";

import { Button } from "@/components/ui/button";

/**
 * The dialog (cmdk + Radix Dialog + the menu items) is fetched on first use,
 * not with the dashboard shell. `ssr: false` is fine: it is closed on load.
 */
const CommandMenuDialog = dynamic(
  () =>
    import("@/components/layout/command-menu-dialog").then(
      (m) => m.CommandMenuDialog
    ),
  { ssr: false }
);

/**
 * Global search rendered as a command palette (⌘K / Ctrl+K).
 *
 * Like the sidebar, its contents are generated from `config/menu.ts` —
 * every navigable entry becomes a searchable command, grouped by section.
 * Add app-specific actions (e.g. "Create product") by appending
 * `CommandGroup`s below the generated ones.
 */
export function CommandMenu() {
  const [open, setOpen] = React.useState(false);
  // Mounted on first open and kept mounted afterwards (preserves close animation).
  const [loaded, setLoaded] = React.useState(false);

  const preload = React.useCallback(() => setLoaded(true), []);

  const toggle = React.useCallback((next: boolean | ((o: boolean) => boolean)) => {
    setLoaded(true);
    setOpen(next);
  }, []);

  // Global keyboard shortcut: ⌘K (macOS) / Ctrl+K (Windows, Linux).
  React.useEffect(() => {
    const down = (e: KeyboardEvent) => {
      // Caps Lock reports "K"; with Shift, the shortcut is the browser's own.
      if (
        (e.metaKey || e.ctrlKey) &&
        !e.shiftKey &&
        e.key.toLowerCase() === "k"
      ) {
        e.preventDefault();
        toggle((open) => !open);
      }
    };
    document.addEventListener("keydown", down);
    return () => document.removeEventListener("keydown", down);
  }, [toggle]);

  return (
    <>
      <Button
        variant="outline"
        className="text-muted-foreground bg-muted/40 relative h-8 w-full max-w-64 justify-start max-sm:w-11 max-sm:justify-center max-sm:px-0 rounded-md text-sm font-normal shadow-none sm:pe-12"
        onClick={() => toggle(true)}
        onPointerEnter={preload}
        onFocus={preload}
      >
        <Search className="size-4" aria-hidden />
        <span className="sr-only sm:not-sr-only sm:inline-flex">Search...</span>
        <kbd className="bg-muted pointer-events-none absolute top-1.5 end-1.5 hidden h-5 items-center gap-1 rounded border px-1.5 font-mono text-[10px] font-medium select-none sm:flex">
          <span className="text-xs">⌘</span>K
        </kbd>
      </Button>
      {loaded && <CommandMenuDialog open={open} onOpenChange={setOpen} />}
    </>
  );
}
