"use client";

import { createContext, useContext, useEffect, useSyncExternalStore } from "react";

const ThemeContext = createContext({ theme: "light", toggleTheme: () => {} });
const THEME_KEY = "moubadir-theme";

const subscribe = (callback) => {
  window.addEventListener("storage", callback);
  window.addEventListener("moubadir-theme-change", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("moubadir-theme-change", callback);
  };
};

const getTheme = () => window.localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light";
const getServerTheme = () => "light";

export function ThemeProvider({ children }) {
  const theme = useSyncExternalStore(subscribe, getTheme, getServerTheme);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const toggleTheme = () => {
    const nextTheme = theme === "dark" ? "light" : "dark";
    window.localStorage.setItem(THEME_KEY, nextTheme);
    document.documentElement.dataset.theme = nextTheme;
    window.dispatchEvent(new Event("moubadir-theme-change"));
  };

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
