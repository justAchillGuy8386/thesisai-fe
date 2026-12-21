"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useSyncExternalStore,
  ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AUTH_EXPIRED_EVENT, User } from "@/lib/api";
import { clearAllPageState } from "@/lib/pageStateCache";

interface AuthSnapshot {
  token: string | null;
  user: User | null;
  hydrated: boolean;
}

const SERVER_AUTH_SNAPSHOT: AuthSnapshot = {
  token: null,
  user: null,
  hydrated: false,
};

let cachedRawToken: string | null | undefined = undefined;
let cachedRawUser: string | null | undefined = undefined;
let cachedAuthSnapshot: AuthSnapshot = {
  token: null,
  user: null,
  hydrated: true,
};
const authStoreListeners = new Set<() => void>();

function emitAuthStoreChange() {
  authStoreListeners.forEach((listener) => listener());
}

function subscribeAuthStore(callback: () => void) {
  authStoreListeners.add(callback);
  const handleStorage = (event: StorageEvent) => {
    if (
      event.key === null ||
      event.key === "thesisai_token" ||
      event.key === "thesisai_user"
    ) {
      callback();
    }
  };
  window.addEventListener("storage", handleStorage);
  return () => {
    authStoreListeners.delete(callback);
    window.removeEventListener("storage", handleStorage);
  };
}

function getAuthClientSnapshot(): AuthSnapshot {
  try {
    const rawToken = localStorage.getItem("thesisai_token");
    const rawUser = localStorage.getItem("thesisai_user");

    if (rawToken === cachedRawToken && rawUser === cachedRawUser) {
      return cachedAuthSnapshot;
    }

    cachedRawToken = rawToken;
    cachedRawUser = rawUser;

    if (rawToken && rawUser) {
      const parsedUser = JSON.parse(rawUser) as User;
      cachedAuthSnapshot = {
        token: rawToken,
        user: parsedUser,
        hydrated: true,
      };
    } else {
      cachedAuthSnapshot = {
        token: null,
        user: null,
        hydrated: true,
      };
    }
    return cachedAuthSnapshot;
  } catch (e) {
    console.error("Error reading authentication cache", e);
    try {
      localStorage.removeItem("thesisai_token");
      localStorage.removeItem("thesisai_user");
    } catch {
      // Ignore storage cleanup errors
    }
    cachedRawToken = null;
    cachedRawUser = null;
    cachedAuthSnapshot = {
      token: null,
      user: null,
      hydrated: true,
    };
    return cachedAuthSnapshot;
  }
}

function getAuthServerSnapshot(): AuthSnapshot {
  return SERVER_AUTH_SNAPSHOT;
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (token: string, user: User) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { token, user, hydrated } = useSyncExternalStore(
    subscribeAuthStore,
    getAuthClientSnapshot,
    getAuthServerSnapshot
  );
  const isLoading = !hydrated;

  const login = (newToken: string, newUser: User) => {
    clearAllPageState();
    const serializedUser = JSON.stringify(newUser);
    try {
      localStorage.setItem("thesisai_token", newToken);
      localStorage.setItem("thesisai_user", serializedUser);
    } catch (e) {
      console.error("Error writing authentication to storage", e);
    }
    cachedRawToken = newToken;
    cachedRawUser = serializedUser;
    cachedAuthSnapshot = {
      token: newToken,
      user: newUser,
      hydrated: true,
    };
    emitAuthStoreChange();
  };

  const logout = useCallback(() => {
    clearAllPageState();
    try {
      localStorage.removeItem("thesisai_token");
      localStorage.removeItem("thesisai_user");
    } catch (e) {
      console.error("Error clearing storage during logout", e);
    }
    cachedRawToken = null;
    cachedRawUser = null;
    cachedAuthSnapshot = {
      token: null,
      user: null,
      hydrated: true,
    };
    emitAuthStoreChange();
    router.replace("/login");
  }, [router]);

  useEffect(() => {
    const handleExpired = () => {
      logout();
      toast.error("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.", { id: "auth-expired" });
    };
    window.addEventListener(AUTH_EXPIRED_EVENT, handleExpired);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, handleExpired);
  }, [logout]);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: !!token && !!user,
        isLoading,
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
