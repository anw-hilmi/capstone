import { useState, useEffect, useRef } from "react";
import { LuX, LuEye, LuEyeOff, LuChevronDown } from "react-icons/lu";

export default function AkunModal({
  isOpen,
  mode = "add",
  initialData = null,
  existingAccounts = [],
  activeAdminCount = 0,
  currentUserId = null,
  onClose,
  onSave,
}) {
  const [form, setForm] = useState({
    role: "karyawan",
    username: "",
    email: "",
    password: "",
    status: "Aktif",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const submitLock = useRef(false);

  const isEdit = mode === "edit" && Boolean(initialData?.id);
  const isLastAdmin =
    isEdit &&
    initialData.role === "admin" &&
    initialData.status === "Aktif" &&
    activeAdminCount <= 1;
  const isSelf =
    isEdit && currentUserId != null && initialData.id === currentUserId;
  const isRoleOrStatusLocked = isLastAdmin || isSelf;

  useEffect(() => {
    if (!isOpen) return;
    submitLock.current = false;
    setError("");
    setShowPassword(false);
    setIsSubmitting(false);

    setForm(
      isEdit
        ? {
            role: initialData.role || "karyawan",
            username: initialData.username || "",
            email: initialData.email || "",
            password: "",
            status: initialData.status || "Aktif",
          }
        : {
            role: "karyawan",
            username: "",
            email: "",
            password: "",
            status: "Aktif",
          },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, isEdit, initialData?.id]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape" && !submitLock.current) onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const updateField = (field, value) => {
    if (error) setError("");
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitLock.current || isSubmitting) return;

    if (
      isRoleOrStatusLocked &&
      (form.role !== initialData.role || form.status !== initialData.status)
    ) {
      setError(
        isLastAdmin
          ? "Minimal harus ada 1 akun Admin aktif."
          : "Tidak dapat mengubah peran atau menonaktifkan akun sendiri.",
      );
      return;
    }

    const cleanUsername = form.username.trim();
    const cleanEmail = form.email.trim().toLowerCase();
    const rawPassword = form.password;

    if (!cleanUsername || !cleanEmail || (!isEdit && !rawPassword)) {
      setError(
        isEdit
          ? "Nama / username dan email wajib diisi."
          : "Nama / username, email, dan sandi wajib diisi.",
      );
      return;
    }

    if (cleanUsername.length < 3 || cleanUsername.length > 50) {
      setError("Nama / username minimal 3 dan maksimal 50 karakter.");
      return;
    }

    if (
      cleanEmail.length > 100 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) ||
      /\.\./.test(cleanEmail)
    ) {
      setError("Format email tidak valid.");
      return;
    }

    if (rawPassword) {
      if (/\s/.test(rawPassword)) {
        setError("Sandi tidak boleh mengandung spasi.");
        return;
      }
      if (rawPassword.length < 6) {
        setError("Sandi minimal 6 karakter.");
        return;
      }
      if (rawPassword.length > 72) {
        setError("Sandi maksimal 72 karakter.");
        return;
      }
    }

    const isDuplicateUsername = existingAccounts.some(
      (acc) =>
        acc.id !== initialData?.id &&
        acc.username?.trim().toLowerCase() === cleanUsername.toLowerCase(),
    );
    if (isDuplicateUsername) {
      setError("Username sudah digunakan akun lain.");
      return;
    }

    const isDuplicateEmail = existingAccounts.some(
      (acc) =>
        acc.id !== initialData?.id && acc.email?.toLowerCase() === cleanEmail,
    );
    if (isDuplicateEmail) {
      setError("Email sudah digunakan akun lain.");
      return;
    }

    if (isEdit) {
      const isUnchanged =
        form.role === (initialData.role || "karyawan") &&
        form.status === (initialData.status || "Aktif") &&
        cleanUsername === (initialData.username || "").trim() &&
        cleanEmail === (initialData.email || "").trim().toLowerCase() &&
        !rawPassword;

      if (isUnchanged) {
        onClose();
        return;
      }
    }

    submitLock.current = true;
    setIsSubmitting(true);

    try {
      const saveError = await onSave({
        role: form.role,
        status: form.status,
        username: cleanUsername,
        email: cleanEmail,
        ...(rawPassword ? { password: rawPassword } : {}),
      });
      if (saveError) setError(String(saveError));
    } catch (err) {
      setError(err?.message || "Gagal menyimpan data akun.");
    } finally {
      submitLock.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="akun-modal-title"
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={() => !isSubmitting && onClose()}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto p-5 sm:p-7 relative border border-border-main"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-4 border-b border-border-main">
          <div>
            <h3
              id="akun-modal-title"
              className="text-base sm:text-lg font-bold text-slate-900"
            >
              {isEdit ? "Edit Data Akun" : "Tambah Akun Baru"}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {isEdit
                ? "Perbarui peran, identitas, atau atur ulang sandi pengguna."
                : "Buat kredensial login baru untuk admin atau karyawan."}
            </p>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            aria-label="Tutup Dialog"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1.5 rounded-full hover:bg-surface-muted transition cursor-pointer shrink-0 disabled:opacity-50"
          >
            <LuX className="w-4 h-4 stroke-[2.5]" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4 pt-4">
          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-badge-warning-bg border border-badge-warning-border text-xs font-semibold text-badge-warning-text"
            >
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor="akun-role"
                className="block text-xs font-bold text-slate-700 mb-1.5"
              >
                Peran (Role)
              </label>
              <div className="relative">
                <select
                  id="akun-role"
                  value={form.role}
                  disabled={isRoleOrStatusLocked || isSubmitting}
                  onChange={(e) => updateField("role", e.target.value)}
                  className="w-full text-xs font-semibold text-slate-800 bg-white border border-border-main rounded-xl py-2.5 pl-3.5 pr-9 appearance-none focus:outline-none focus:ring-1 focus:ring-brand-primary focus:border-brand-primary disabled:bg-surface-muted disabled:text-slate-500 cursor-pointer"
                >
                  <option value="karyawan">Karyawan</option>
                  <option value="admin">Admin</option>
                </select>
                <LuChevronDown className="w-4 h-4 text-slate-500 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
              </div>
            </div>

            <div>
              <label
                htmlFor="akun-status"
                className="block text-xs font-bold text-slate-700 mb-1.5"
              >
                Status Akun
              </label>
              <div className="relative">
                <select
                  id="akun-status"
                  value={form.status}
                  disabled={isRoleOrStatusLocked || isSubmitting}
                  onChange={(e) => updateField("status", e.target.value)}
                  className="w-full text-xs font-semibold text-slate-800 bg-white border border-border-main rounded-xl py-2.5 pl-3.5 pr-9 appearance-none focus:outline-none focus:ring-1 focus:ring-brand-primary focus:border-brand-primary disabled:bg-surface-muted disabled:text-slate-500 cursor-pointer"
                >
                  <option value="Aktif">Aktif</option>
                  <option value="Nonaktif">Nonaktif</option>
                </select>
                <LuChevronDown className="w-4 h-4 text-slate-500 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
              </div>
            </div>
          </div>

          {isRoleOrStatusLocked && (
            <p className="text-[11px] text-badge-warning-text bg-badge-warning-bg border border-badge-warning-border px-3 py-2 rounded-xl">
              {isLastAdmin
                ? "Minimal harus ada 1 akun Admin aktif. Role dan status tidak dapat diubah."
                : "Role dan status akun yang sedang digunakan tidak dapat diubah."}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor="akun-username"
                className="block text-xs font-bold text-slate-700 mb-1.5"
              >
                Username
              </label>
              <input
                id="akun-username"
                type="text"
                maxLength={50}
                autoComplete="username"
                disabled={isSubmitting}
                value={form.username}
                onChange={(e) => updateField("username", e.target.value)}
                placeholder="Contoh: Budi Santoso"
                className="w-full text-xs sm:text-sm text-slate-800 bg-white border border-border-main rounded-xl py-2.5 px-3.5 focus:outline-none focus:ring-1 focus:ring-brand-primary focus:border-brand-primary disabled:bg-surface-muted"
              />
            </div>

            <div>
              <label
                htmlFor="akun-email"
                className="block text-xs font-bold text-slate-700 mb-1.5"
              >
                Email
              </label>
              <input
                id="akun-email"
                type="email"
                maxLength={100}
                autoComplete="email"
                disabled={isSubmitting}
                value={form.email}
                onChange={(e) => updateField("email", e.target.value)}
                placeholder="nama@capcinku.id"
                className="w-full text-xs sm:text-sm text-slate-800 bg-white border border-border-main rounded-xl py-2.5 px-3.5 focus:outline-none focus:ring-1 focus:ring-brand-primary focus:border-brand-primary disabled:bg-surface-muted"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="akun-password"
              className="block text-xs font-bold text-slate-700 mb-1.5"
            >
              {isEdit ? "Reset Sandi Baru" : "Sandi Login"}{" "}
              {isEdit && (
                <span className="text-slate-400 font-normal">(Opsional)</span>
              )}
            </label>
            <div className="relative">
              <input
                id="akun-password"
                type={showPassword ? "text" : "password"}
                maxLength={72}
                autoComplete="new-password"
                disabled={isSubmitting}
                value={form.password}
                onChange={(e) => updateField("password", e.target.value)}
                placeholder={
                  isEdit
                    ? "Kosongkan jika tidak ingin mengubah sandi"
                    : "Minimal 6 karakter tanpa spasi"
                }
                className="w-full text-xs sm:text-sm text-slate-800 bg-white border border-border-main rounded-xl py-2.5 pl-3.5 pr-10 focus:outline-none focus:ring-1 focus:ring-brand-primary focus:border-brand-primary disabled:bg-surface-muted"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label="Tampilkan atau sembunyikan sandi"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                {showPassword ? (
                  <LuEyeOff className="w-4 h-4" />
                ) : (
                  <LuEye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5 pt-4 border-t border-border-main">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="w-full sm:w-auto px-5 py-2.5 text-xs font-semibold text-slate-700 bg-white border border-border-main rounded-xl hover:bg-surface-card transition cursor-pointer disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full sm:w-auto px-5 py-2.5 text-xs font-bold text-white bg-brand-primary hover:bg-brand-primary-hover rounded-xl transition shadow-2xs cursor-pointer disabled:opacity-50"
            >
              {isSubmitting
                ? "Menyimpan..."
                : isEdit
                  ? "Simpan Perubahan"
                  : "Simpan Akun"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
