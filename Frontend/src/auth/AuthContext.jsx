import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  loginApi,
  registerApi,
  getMeApi,
  logoutApi,
} from "../utils/apiAuth.js";

const AuthContext = createContext(null);

export const ROLES = {
  STUDENT: "STUDENT",
  ADMIN: "ADMIN",
  TEACHER: "TEACHER",
};

export const ROLE_LABELS = {
  [ROLES.STUDENT]: "Étudiant",
  [ROLES.ADMIN]: "Administrateur",
  [ROLES.TEACHER]: "Professeur",
};

/** Destination de chaque rôle : source unique de vérité pour toutes les redirections. */
export const ROLE_HOME = {
  [ROLES.STUDENT]: "/dashboard/student",
  [ROLES.ADMIN]: "/admin",
  [ROLES.TEACHER]: "/dashboard/teacher",
};

export function getRoleHome(role) {
  return ROLE_HOME[role] || "/connexion";
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  // Restaure la session persistée (localStorage) au premier montage.
  useEffect(() => {
    const token = localStorage.getItem('token');
    if (token) {
      getMeApi()
        .then(setUser)
        .catch(() => logoutApi())
        .finally(() => setIsLoading(false));
    } else {
      setIsLoading(false);
    }
  }, []);

  const login = useCallback(async ({ email, password }) => {
    const nextUser = await loginApi(email, password);
    setUser(nextUser);
    return nextUser;
  }, []);

  const register = useCallback(async (values) => {
    const nextUser = await registerApi(values);
    setUser(nextUser);
    return nextUser;
  }, []);

  const logout = useCallback(() => {
    logoutApi();
    setUser(null);
  }, []);

  const updateProfile = useCallback(async (updates) => {
    console.warn("Update profile API non implémentée");
    return null;
  }, []);

  const refresh = useCallback(async () => {
    const user = await getMeApi();
    setUser(user);
  }, []);

  const value = useMemo(() => {
    const role = user?.role ? String(user.role).toUpperCase() : null;
    return {
      user,
      isLoading,
      isAuthenticated: Boolean(user),
      role,
      isStudent: role === ROLES.STUDENT,
      isAdmin: role === ROLES.ADMIN,
      isTeacher: role === ROLES.TEACHER,
      // Le backend fournit le chemin du dashboard ; repli sur la table locale.
      homePath: user?.dashboardPath || getRoleHome(role),
      login,
      register,
      logout,
      updateProfile,
      refresh,
    };
  }, [user, isLoading, login, register, logout, updateProfile, refresh]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth doit être utilisé à l'intérieur d'un AuthProvider.");
  }
  return context;
}
