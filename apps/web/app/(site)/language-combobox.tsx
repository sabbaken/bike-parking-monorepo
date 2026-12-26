"use client";

import type { WebLanguage } from "@bike-parking/i18n/src/web";
import * as Popover from "@radix-ui/react-popover";
import { Command } from "cmdk";
import { Check, Globe, Search } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { selectSiteLanguage } from "./language-actions";

type Props = {
  locale: WebLanguage;
  options: readonly { code: WebLanguage; name: string; emoji: string }[];
  label: string;
  searchLabel: string;
  emptyText: string;
};

function matchesLanguage(code: string, search: string, names: string[] = []) {
  const query = search.trim().toLowerCase();
  return [code, ...names].some((text) => text.toLowerCase().includes(query)) ? 1 : 0;
}

export function LanguageCombobox({ locale, options, label, searchLabel, emptyText }: Props) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger type="button" className="language-trigger" aria-label={label} aria-busy={pending}>
        <Globe size={18} aria-hidden />
        <span>{locale.toUpperCase()}</span>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={6}
          collisionPadding={12}
          aria-label={label}
          className="language-popover"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            input.current?.focus();
          }}
        >
          <Command label={searchLabel} filter={matchesLanguage}>
            <div className="language-search">
              <Search size={16} aria-hidden />
              <Command.Input ref={input} placeholder={searchLabel} />
            </div>
            <Command.List label={label} className="language-options">
              <Command.Empty className="language-empty">{emptyText}</Command.Empty>
              {options.map(({ code, name, emoji }) => (
                <Command.Item
                  key={code}
                  value={code}
                  keywords={[name]}
                  className="language-option"
                  onSelect={() => {
                    setOpen(false);
                    startTransition(() => selectSiteLanguage(code));
                  }}
                >
                  <span aria-hidden>{emoji}</span>
                  <span lang={code}>{name}</span>
                  {code === locale && <Check size={16} className="language-check" aria-hidden />}
                </Command.Item>
              ))}
            </Command.List>
          </Command>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
