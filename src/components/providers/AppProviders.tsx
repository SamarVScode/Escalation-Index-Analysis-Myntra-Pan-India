"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NavigationProgressProvider } from "@/components/shell/NavigationProgress";
import { WorkspaceProvider } from "./WorkspaceContext";

export type ThemeMode = "light" | "dark";

interface ThemeCtxValue {
  theme: ThemeMode;
  setTheme: (mode: ThemeMode) => void;
  toggleTheme: () => void;
}

const ThemeCtx = createContext<ThemeCtxValue>({
  theme: "light",
  setTheme: () => {},
  toggleTheme: () => {},
});

export function useTheme() {
  return useContext(ThemeCtx);
}

interface ToastItem {
  id: string;
  message: string;
  tone: "default" | "emerald" | "cobalt" | "rose";
}

interface ToastCtxValue {
  showToast: (message: string, tone?: ToastItem["tone"]) => void;
}

const ToastCtx = createContext<ToastCtxValue>({ showToast: () => {} });

export function useToast() {
  return useContext(ToastCtx);
}

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            refetchOnWindowFocus: false,
            refetchOnReconnect: false,
            staleTime: Infinity,
            gcTime: 24 * 60 * 60_000,
            retry: 1,
          },
        },
      })
  );

  const [theme, setThemeState] = useState<ThemeMode>("light");
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("esc_theme") as ThemeMode | null;
      const isDark = saved === "dark" || document.documentElement.classList.contains("dark");
      setThemeState(isDark ? "dark" : "light");
    } catch {
      // ignore
    }
  }, []);

  const setTheme = useCallback((mode: ThemeMode) => {
    setThemeState(mode);
    document.documentElement.classList.toggle("dark", mode === "dark");
    try {
      localStorage.setItem("esc_theme", mode);
    } catch {
      // ignore
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(theme === "dark" ? "light" : "dark");
  }, [theme, setTheme]);

  const showToast = useCallback((message: string, tone: ToastItem["tone"] = "default") => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 2600);
  }, []);

  const themeVal = useMemo(() => ({ theme, setTheme, toggleTheme }), [theme, setTheme, toggleTheme]);
  const toastVal = useMemo(() => ({ showToast }), [showToast]);

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeCtx.Provider value={themeVal}>
        <ToastCtx.Provider value={toastVal}>
          <NavigationProgressProvider>
            <WorkspaceProvider>
              {children}
              <div className="fixed bottom-4 right-4 z-[1200] flex flex-col gap-2 pointer-events-none" aria-live="polite">
                {toasts.map((t) => {
                  const cls =
                    t.tone === "emerald"
                      ? "bg-emerald-900 text-emerald-50 border-emerald-500/40"
                      : t.tone === "cobalt"
                      ? "bg-blue-950 text-blue-50 border-blue-400/40"
                      : t.tone === "rose"
                      ? "bg-rose-950 text-rose-50 border-rose-500/40"
                      : "bg-slate-900 text-slate-50 border-slate-700";
                  return (
                    <div
                      key={t.id}
                      className={`pointer-events-auto rounded-lg border px-3.5 py-2 text-xs font-semibold shadow-lg transition-all animate-view-in ${cls}`}
                    >
                      {t.message}
                    </div>
                  );
                })}
              </div>
            </WorkspaceProvider>
          </NavigationProgressProvider>
        </ToastCtx.Provider>
      </ThemeCtx.Provider>
    </QueryClientProvider>
  );
}
