"use client";

import { useRouter } from "next/navigation";

import { isNavGroup, menuConfig } from "@/config/menu";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";

/**
 * The palette's dialog and its items, split out of `CommandMenu` so cmdk and
 * the dialog are only downloaded once the palette is first opened.
 */
export function CommandMenuDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();

  const runCommand = (command: () => void) => {
    onOpenChange(false);
    command();
  };

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput
        placeholder="Type a command or search..."
        aria-label="Type a command or search..."
      />
      <CommandList>
        <CommandEmpty>No results found.</CommandEmpty>
        {menuConfig.sections.map((section, index) => (
          <CommandGroup
            key={section.title ?? index}
            heading={section.title}
          >
            {section.items.flatMap((entry) =>
              !isNavGroup(entry) && entry.external
                ? []
                : isNavGroup(entry)
                ? entry.items.map((sub) => (
                    <CommandItem
                      key={`${entry.title}-${sub.title}`}
                      value={`${entry.title} ${sub.title}`}
                      onSelect={() =>
                        runCommand(() => router.push(sub.href))
                      }
                    >
                      <entry.icon />
                      <span>
                        {entry.title} / {sub.title}
                      </span>
                    </CommandItem>
                  ))
                : [
                    <CommandItem
                      key={entry.title}
                      value={entry.title}
                      onSelect={() =>
                        runCommand(() => router.push(entry.href))
                      }
                    >
                      <entry.icon />
                      <span>{entry.title}</span>
                    </CommandItem>,
                  ]
            )}
          </CommandGroup>
        ))}
      </CommandList>
    </CommandDialog>
  );
}
