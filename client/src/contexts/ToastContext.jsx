import { useCallback, useState } from "react";
import NotifikasiToast from "../components/NotifikasiToast";
import { ToastContext } from "../hooks/useToast";

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismissToast = useCallback((id) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const showToast = useCallback(
    (message, type = "success") => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((current) => [...current.slice(-3), { id, message, type }]);

      setTimeout(() => {
        dismissToast(id);
      }, 3200);
    },
    [dismissToast],
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <NotifikasiToast toasts={toasts} onDismiss={dismissToast} />
    </ToastContext.Provider>
  );
}
