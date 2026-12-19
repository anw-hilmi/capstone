import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import NavBar from "./components/NavBar";
import LoginPage from "./pages/LoginPage";
import AppRoutes from "./routes/AppRoutes";
import { ToastProvider } from "./contexts/ToastContext";
import { useToast } from "./hooks/useToast";
import { ApiError, authApi } from "./services/api";

const ADVANCED_MODE_KEY = "capcinku.advanced-mode.v1";
let pendingRefreshPromise = null;

restoreSessionOnce()
  .then((user) => {
    if (active) applyUserSession(user);
  })
  .catch((error) => {
    if (active) {
      setAuthError(
        `[${error?.status || "ERR"}] ${error?.message || "Gagal refresh sesi."}`,
      );
    }
  })
  .finally(() => {
    if (active) setIsRestoringSession(false);
  });

function readStoredAdvancedMode(fallback = false) {
  try {
    const raw = localStorage.getItem(ADVANCED_MODE_KEY);
    if (raw === "true") return true;
    if (raw === "false") return false;
  } catch {
    // Abaikan error storage
  }
  return Boolean(fallback);
}

function CapcinkuShell() {
  const { showToast } = useToast();
  const [currentUser, setCurrentUser] = useState(null);
  const [advancedMode, setAdvancedMode] = useState(() =>
    readStoredAdvancedMode(false),
  );
  const [isRestoringSession, setIsRestoringSession] = useState(true);
  const [authError, setAuthError] = useState("");
  const navigate = useNavigate();

  const applyUserSession = (user) => {
    setCurrentUser(user);
    setAdvancedMode(readStoredAdvancedMode(user?.advancedModeEnabled));
  };

  useEffect(() => {
    let active = true;

    restoreSessionOnce()
      .then((user) => {
        if (active) applyUserSession(user);
      })
      .catch((error) => {
        if (error instanceof ApiError && error.status === 401) return;
        if (active) {
          setAuthError(
            error?.message || "Tidak dapat menghubungi server. Coba lagi.",
          );
        }
      })
      .finally(() => {
        if (active) setIsRestoringSession(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleToggleAdvancedMode = () => {
    setAdvancedMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(ADVANCED_MODE_KEY, String(next));
      } catch {
        // Abaikan error storage
      }
      return next;
    });
  };

  const handleLogin = async ({ identifier, email, password }) => {
    setAuthError("");
    try {
      const loginEmail = (identifier || email || "").trim().toLowerCase();
      const user = await authApi.login(loginEmail, password);
      applyUserSession(user);
      navigate(
        user.role === "karyawan" ? "/karyawan/kasir" : "/admin/ringkasan",
        {
          replace: true,
        },
      );
    } catch (error) {
      setAuthError(error?.message || "Email atau password salah.");
      throw error;
    }
  };

  const handleLogout = async () => {
    pendingRefreshPromise = null;
    setCurrentUser(null);
    navigate("/", { replace: true });
    try {
      await authApi.logout();
    } catch (error) {
      showToast(
        error?.message || "Sesi lokal berakhir, tetapi logout gagal.",
        "error",
      );
    }
  };

  if (isRestoringSession) {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center bg-bg-main px-4 select-none">
        {/* Ikon / Logo Berdenyut */}
        <div className="relative flex items-center justify-center mb-5">
          <span className="absolute inline-flex h-16 w-16 rounded-2xl bg-emerald-500/20 animate-ping" />
          <img
            src="/192x192.png"
            alt="Logo Capcinku"
            className="relative h-14 w-14 object-contain"
          />
        </div>

        {/* Nama Brand & Teks Status */}
        <h1 className="text-lg font-semibold tracking-tight text-slate-800">
          Capcinku
        </h1>
        <p className="mt-1 text-xs text-slate-500">Memeriksa sesi</p>

        {/* Tiga Titik Animasi */}
        <div className="mt-5 flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-emerald-600 animate-bounce [animation-delay:-0.3s]" />
          <span className="h-2 w-2 rounded-full bg-emerald-600 animate-bounce [animation-delay:-0.15s]" />
          <span className="h-2 w-2 rounded-full bg-emerald-600 animate-bounce" />
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return <LoginPage onLogin={handleLogin} initialError={authError} />;
  }

  return (
    <div className="min-h-screen bg-bg-main font-sans">
      <NavBar
        role={currentUser.role}
        userName={currentUser.userName || currentUser.name}
        advancedMode={advancedMode}
        onToggleAdvancedMode={handleToggleAdvancedMode}
        onLogout={handleLogout}
      />
      <AppRoutes currentUser={currentUser} advancedMode={advancedMode} />
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <CapcinkuShell />
    </ToastProvider>
  );
}
