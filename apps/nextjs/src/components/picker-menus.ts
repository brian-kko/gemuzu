import type React from "react";
import { useEffect } from "react";

/**
 * Popover pickers (`details.popover-picker`) close when another opens or
 * when focus or a pointer moves outside. Mounted once by the navbar.
 */
export function usePickerMenus() {
  useEffect(() => {
    const pickers = () => [
      ...document.querySelectorAll<HTMLDetailsElement>(
        "details.popover-picker",
      ),
    ];
    const onToggle = (event: Event) => {
      const opened = event.target;
      if (!(opened instanceof HTMLDetailsElement) || !opened.open) return;
      for (const other of pickers()) if (other !== opened) other.open = false;
    };
    const closeOutside = (event: PointerEvent | FocusEvent) => {
      for (const picker of pickers())
        if (picker.open && !picker.contains(event.target as Node))
          picker.open = false;
    };
    // "toggle" doesn't bubble, so listen in the capture phase.
    document.addEventListener("toggle", onToggle, true);
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("focusin", closeOutside);
    return () => {
      document.removeEventListener("toggle", onToggle, true);
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("focusin", closeOutside);
    };
  }, []);
}

/** Escape closes a picker and returns focus to its summary. */
export const closeOnEscape = (
  event: React.KeyboardEvent<HTMLDetailsElement>,
) => {
  if (event.key !== "Escape" || !event.currentTarget.open) return;
  event.preventDefault();
  event.currentTarget.open = false;
  event.currentTarget.querySelector("summary")?.focus();
};
