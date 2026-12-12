import React, { createContext, useContext, useState } from 'react';
import { TRANSLATIONS } from '../i18n/translations';
import { authApi } from '../services/api';
import type { AuthUser, LanguageCode, UserRole } from '../types/creditguard';

interface AppContextValue {
  user: AuthUser | null;
  language: LanguageCode;
  setLanguage: (lang: LanguageCode) => void;
  t: (key: string) => string;
  setUser: (user: AuthUser | null) => void;
  loginAsDemo: (role: UserRole) => Promise<AuthUser>;
  logout: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [language, setLanguage] = useState<LanguageCode>('en');

  const t = (key: string): string => {
    return TRANSLATIONS[language][key] ?? TRANSLATIONS.en[key] ?? key;
  };

  const loginAsDemo = async (role: UserRole): Promise<AuthUser> => {
    const res = await authApi.demoLogin(role);
    setUser(res.user);
    return res.user;
  };

  const logout = async (): Promise<void> => {
    await authApi.logout();
    setUser(null);
  };

  return (
    <AppContext.Provider value={{ user, language, setLanguage, t, setUser, loginAsDemo, logout }}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
