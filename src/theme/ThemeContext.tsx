import { createContext, PropsWithChildren, useContext, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';

export type ThemeMode = 'light' | 'dark' | 'system';

export type AppTheme = {
  mode: ThemeMode;
  isDark: boolean;
  colors: {
    background: string;
    surface: string;
    elevatedSurface: string;
    text: string;
    secondaryText: string;
    mutedText: string;
    border: string;
    inputBackground: string;
    tabBar: string;
  };
};

type ThemeContextValue = AppTheme & {
  setMode: (mode: ThemeMode) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: PropsWithChildren) {
  const [mode, setMode] = useState<ThemeMode>('system');
  const systemScheme = useColorScheme();
  const isDark = mode === 'dark' || (mode === 'system' && systemScheme === 'dark');

  const value = useMemo<ThemeContextValue>(
    () => ({
      mode,
      isDark,
      setMode,
      colors: isDark
        ? {
          background: '#0F172A',
          surface: '#1E293B',
          elevatedSurface: '#334155',
          text: '#F8FAFC',
          secondaryText: '#CBD5E1',
          mutedText: '#94A3B8',
          border: '#334155',
          inputBackground: '#1E293B',
          tabBar: '#1E293B',
        }
        : {
          background: '#F8FAFC',
          surface: '#FFFFFF',
          elevatedSurface: '#F1F5F9',
          text: '#0F172A',
          secondaryText: '#334155',
          mutedText: '#64748B',
          border: '#E2E8F0',
          inputBackground: '#F8FAFC',
          tabBar: '#FFFFFF',
        },
    }),
    [isDark, mode],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useAppTheme() {
  const context = useContext(ThemeContext);

  if (!context) {
    throw new Error('useAppTheme must be used inside ThemeProvider');
  }

  return context;
}
