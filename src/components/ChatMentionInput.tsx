"use client";

import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Avatar } from "@/components/ui";
import {
  applyMention,
  filterMentionProfiles,
  getMentionContext,
} from "@/lib/mentions";
import { slashSuggestions } from "@/lib/chat-slash";
import type { Profile } from "@/lib/types";

type ChatMentionInputProps = {
  value: string;
  onChange: (value: string) => void;
  profiles: Profile[];
  currentUserId?: string;
  placeholder?: string;
  onPaste?: (e: React.ClipboardEvent<HTMLTextAreaElement>) => void;
  disabled?: boolean;
  describedBy?: string;
};

export type ChatMentionInputHandle = {
  insertAtCursor: (text: string) => void;
  focus: () => void;
};

export const ChatMentionInput = forwardRef<ChatMentionInputHandle, ChatMentionInputProps>(
  function ChatMentionInput(
    {
      value,
      onChange,
      profiles,
      currentUserId,
      placeholder,
      onPaste,
      disabled,
      describedBy,
    },
    ref
  ) {
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [cursor, setCursor] = useState(0);
  const [highlightIndex, setHighlightIndex] = useState(0);
  const [dismissed, setDismissed] = useState(false);

  const slashItems = useMemo(() => slashSuggestions(value), [value]);
  const slashOpen = slashItems.length > 0 && !/\s/.test(value) && !dismissed;

  const mentionContext = useMemo(
    () => (slashItems.length > 0 && !/\s/.test(value) ? null : getMentionContext(value, cursor)),
    [value, cursor, slashItems.length]
  );

  const suggestions = useMemo(() => {
    if (!mentionContext || dismissed) return [];
    return filterMentionProfiles(
      profiles,
      mentionContext.query,
      currentUserId
    );
  }, [mentionContext, dismissed, profiles, currentUserId]);

  const showMenu = (suggestions.length > 0 && !!mentionContext) || slashOpen;

  useEffect(() => {
    setHighlightIndex(0);
    setDismissed(false);
  }, [mentionContext?.query, mentionContext?.start, slashItems.length]);

  useLayoutEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    const resize = () => {
      input.style.height = "auto";
      input.style.height = `${Math.min(input.scrollHeight, 192)}px`;
    };
    resize();
    let width = input.clientWidth;
    const observer = new ResizeObserver(() => {
      if (input.clientWidth === width) return;
      width = input.clientWidth;
      resize();
    });
    observer.observe(input);
    return () => observer.disconnect();
  }, [value]);

  useImperativeHandle(ref, () => ({
    insertAtCursor(text: string) {
      const input = inputRef.current;
      const start = input?.selectionStart ?? value.length;
      const end = input?.selectionEnd ?? value.length;
      const next = `${value.slice(0, start)}${text}${value.slice(end)}`;
      onChange(next);
      requestAnimationFrame(() => {
        if (!input) return;
        const pos = start + text.length;
        input.focus({ preventScroll: true });
        input.setSelectionRange(pos, pos);
        setCursor(pos);
      });
    },
    focus() {
      inputRef.current?.focus({ preventScroll: true });
    },
  }));

  const syncCursor = useCallback(() => {
    setCursor(inputRef.current?.selectionStart ?? value.length);
  }, [value.length]);

  const pickSuggestion = useCallback(
    (profile: Profile) => {
      if (!mentionContext) return;
      const { text, cursor: nextCursor } = applyMention(
        value,
        mentionContext,
        profile.username
      );
      onChange(text);
      setDismissed(true);
      requestAnimationFrame(() => {
        const input = inputRef.current;
        if (!input) return;
        input.focus({ preventScroll: true });
        input.setSelectionRange(nextCursor, nextCursor);
        setCursor(nextCursor);
      });
    },
    [mentionContext, onChange, value]
  );

  function pickSlashCommand(command: string) {
    const next = `${command} `;
    onChange(next);
    requestAnimationFrame(() => {
      const input = inputRef.current;
      input?.focus({ preventScroll: true });
      input?.setSelectionRange(next.length, next.length);
      setCursor(next.length);
    });
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (disabled) { if (e.key === "Enter") e.preventDefault(); return; }
    // Let the IME finish a character before handling shortcuts (including Safari).
    if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
    if (e.key === "Enter" && e.shiftKey) return;

    if (slashOpen) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setHighlightIndex((i) => (i + 1) % slashItems.length);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setHighlightIndex(
          (i) => (i - 1 + slashItems.length) % slashItems.length
        );
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        pickSlashCommand((slashItems[highlightIndex] ?? slashItems[0]).cmd);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setDismissed(true);
      }
      return;
    }

    if (!showMenu) {
      if (e.key === "Enter") {
        e.preventDefault();
        if (!disabled && !e.repeat) e.currentTarget.form?.requestSubmit();
      }
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightIndex((i) => (i + 1) % suggestions.length);
      return;
    }

    if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightIndex(
        (i) => (i - 1 + suggestions.length) % suggestions.length
      );
      return;
    }

    if (e.key === "Enter" || e.key === "Tab") {
      e.preventDefault();
      pickSuggestion(suggestions[highlightIndex] ?? suggestions[0]);
      return;
    }

    if (e.key === "Escape") {
      e.preventDefault();
      setDismissed(true);
    }
  }

  return (
    <div className="relative flex-1 min-w-0">
      {slashOpen && (
        <ul
          role="listbox"
          className="absolute bottom-full left-0 right-0 mb-1 max-h-48 overflow-y-auto overscroll-contain rounded-xl border border-border bg-card shadow-(--shadow-float) z-20 py-1"
        >
          {slashItems.map((item, index) => (
            <li key={item.cmd} role="option" aria-selected={index === highlightIndex}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pickSlashCommand(item.cmd)}
                className={`w-full px-3 py-2 text-left text-sm transition-colors ${
                  index === highlightIndex
                    ? "bg-accent-soft text-accent"
                    : "hover:bg-card-hover"
                }`}
              >
                <span className="font-medium">{item.cmd}</span>
                <span className="ml-2 text-muted">{item.hint}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {showMenu && !slashOpen && (
        <ul
          role="listbox"
          className="absolute bottom-full left-0 right-0 mb-1 max-h-48 overflow-y-auto overscroll-contain rounded-xl border border-border bg-card shadow-(--shadow-float) z-20 py-1"
        >
          {suggestions.map((profile, index) => (
            <li key={profile.id} role="option" aria-selected={index === highlightIndex}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pickSuggestion(profile)}
                className={`w-full flex items-center gap-2 px-3 py-2 text-left text-sm transition-colors ${
                  index === highlightIndex
                    ? "bg-accent-soft text-accent"
                    : "hover:bg-card-hover"
                }`}
              >
                <Avatar
                  name={profile.display_name}
                  src={profile.avatar_url}
                  size="sm"
                />
                <span className="font-medium">@{profile.username}</span>
                <span className="text-muted truncate">{profile.display_name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <textarea
        ref={inputRef}
        rows={1}
        aria-label={placeholder ?? "ข้อความ"}
        aria-describedby={describedBy}
        value={value}
        readOnly={disabled}
        aria-busy={disabled}
        onChange={(e) => {
          onChange(e.target.value);
          setCursor(e.target.selectionStart ?? e.target.value.length);
          setDismissed(false);
        }}
        onKeyDown={handleKeyDown}
        onKeyUp={syncCursor}
        onClick={syncCursor}
        onSelect={syncCursor}
        onPaste={onPaste}
        placeholder={placeholder}
        className="block min-h-11 max-h-32 w-full resize-none overflow-y-auto bg-transparent px-2 py-1.5 text-base leading-relaxed placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      />
    </div>
  );
  }
);
