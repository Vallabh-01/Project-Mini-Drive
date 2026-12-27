import { useState } from "react";
import { Moon, Contrast } from "lucide-react";

export function ThemeButton() {
  const [dark, setDark] = useState(
    document.documentElement.dataset.theme === "dark",
  );
  function toggle() {
    const next = dark ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    setDark(!dark);
    try {
      localStorage.setItem("theme", next);
    } catch {
      // Storage can be disabled. The current tab still keeps its theme.
    }
  }

  return (
    <button
      className="theme"
      aria-label="Toggle theme"
      aria-pressed={dark}
      title={dark ? "Switch to light mode" : "Switch to dark mode"}
      onClick={toggle}
    >
      {dark ? <Contrast /> : <Moon />}
    </button>
  );
}
