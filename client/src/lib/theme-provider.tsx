import { createContext, useContext, useEffect } from "react";

interface ThemeContextType {
  theme: "dark";
  resolvedTheme: "dark";
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

const darkTheme: ThemeContextType = { theme: "dark", resolvedTheme: "dark" };

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove("light");
    root.classList.add("dark");
    root.style.colorScheme = "dark";
    // Retire stored light/system preferences without making storage access a
    // requirement: private browsing and storage policies must remain usable.
    try {
      window.localStorage.setItem("theme", "dark");
    } catch {
      // The document and context are already dark even when storage is denied.
    }
  }, []);

  return (
    <ThemeContext.Provider value={darkTheme}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
}
