import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from './api.js';

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

export function AppProvider({ children }) {
  const [user, setUser] = useState(undefined); // undefined = yuklanmoqda
  const [lang, setLangState] = useState(() => localStorage.getItem('lang') || 'uz');

  useEffect(() => {
    api('/me').then(setUser).catch(() => setUser(null));
    const off = () => setUser(null);
    window.addEventListener('unauth', off);
    return () => window.removeEventListener('unauth', off);
  }, []);

  const setLang = (l) => {
    localStorage.setItem('lang', l);
    setLangState(l);
  };
  // t("o'zbekcha", "english")
  const t = useCallback((uz, en) => (lang === 'en' && en ? en : uz), [lang]);
  const logout = async () => {
    await api('/logout', { method: 'POST' }).catch(() => {});
    setUser(null);
  };

  return <Ctx.Provider value={{ user, setUser, lang, setLang, t, logout }}>{children}</Ctx.Provider>;
}
