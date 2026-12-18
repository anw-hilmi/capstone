import { useEffect, useState } from "react";
import { LuUserPlus, LuShieldCheck, LuUser, LuPencil } from "react-icons/lu";
import AkunModal from "../../components/Admin/AkunModal";
import TombolInput from "../../components/Admin/TombolInput";
import HeaderHalaman from "../../components/HeaderHalaman";
import Tabel, { Td } from "../../components/Tabel";
import FilterSearch from "../../components/FilterSearch";
import { useToast } from "../../hooks/useToast";
import { authApi, userApi } from "../../services/api";

const ACCOUNTS_KEY = "capcinku.accounts.v1";

const hasActiveAdmin = (accounts) =>
  accounts.some((acc) => acc.role === "admin" && acc.status === "Aktif");

function normalizeAccount(raw) {
  const role = raw?.role === "admin" ? "admin" : "karyawan";
  const status =
    typeof raw?.isActive === "boolean"
      ? raw.isActive
        ? "Aktif"
        : "Nonaktif"
      : raw?.status || "Aktif";

  return {
    id: raw?.id,
    username: raw?.name || raw?.userName || raw?.username || "",
    email: raw?.email || "",
    role,
    status,
  };
}

function readCachedAccounts(currentUser) {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    const list = Array.isArray(parsed) ? parsed.map(normalizeAccount) : [];
    if (list.length > 0) return list;
  } catch {
    // Abaikan error parsing storage
  }
  return currentUser ? [normalizeAccount(currentUser)] : [];
}

function writeCachedAccounts(list) {
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(list));
  } catch {
    // Abaikan error quota storage
  }
}

const TABLE_HEADERS = ["Username", "Role", "Email", "Status", "Aksi"];

export default function KelolaAkun({ currentUser }) {
  const { showToast } = useToast();
  const [accounts, setAccounts] = useState(() =>
    readCachedAccounts(currentUser),
  );
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [filterRole, setFilterRole] = useState("all");
  const [search, setSearch] = useState("");
  const [modalState, setModalState] = useState({
    open: false,
    mode: "add",
    data: null,
  });

  useEffect(() => {
    let active = true;

    async function loadAccounts() {
      setIsLoading(true);
      setLoadError("");
      try {
        const res = await userApi.getUsers();
        const rawList = Array.isArray(res)
          ? res
          : res?.users || res?.data || [];
        const normalized = rawList.map(normalizeAccount);

        if (active) {
          setAccounts(normalized);
          writeCachedAccounts(normalized);
        }
      } catch (error) {
        if (!active) return;
        setLoadError(error?.message || "Gagal memuat daftar akun.");
      } finally {
        if (active) setIsLoading(false);
      }
    }

    loadAccounts();
    return () => {
      active = false;
    };
  }, [currentUser]);

  const activeAdminCount = accounts.filter(
    (acc) => acc.role === "admin" && acc.status === "Aktif",
  ).length;
  const adminCount = accounts.filter((acc) => acc.role === "admin").length;
  const karyawanCount = accounts.filter(
    (acc) => acc.role === "karyawan",
  ).length;

  const filteredAccounts = accounts.filter((acc) => {
    const matchRole = filterRole === "all" || acc.role === filterRole;
    const keyword = search.trim().toLowerCase();
    const roleLabel = acc.role === "admin" ? "admin" : "karyawan";

    const matchSearch =
      !keyword ||
      [acc.id, acc.username, roleLabel, acc.email, acc.status].some((val) =>
        String(val ?? "")
          .toLowerCase()
          .includes(keyword),
      );

    return matchRole && matchSearch;
  });

  const handleSaveAccount = async (formData) => {
    const cleanName = formData.username.trim();
    const cleanEmail = formData.email.trim();
    const apiRole = formData.role === "admin" ? "admin" : "employee";
    const isActive = formData.status === "Aktif";

    if (modalState.mode === "add") {
      try {
        const res = await userApi.createUser({
          name: cleanName,
          email: cleanEmail,
          role: apiRole,
          isActive,
          password: formData.password,
        });

        const created = normalizeAccount({
          ...(res?.user || res?.data || {}),
          name: (res?.user || res?.data)?.name || cleanName,
          email: (res?.user || res?.data)?.email || cleanEmail,
          role: (res?.user || res?.data)?.role || apiRole,
          isActive:
            typeof (res?.user || res?.data)?.isActive === "boolean"
              ? (res?.user || res?.data).isActive
              : isActive,
        });

        const updated = [...accounts, created];
        setAccounts(updated);
        writeCachedAccounts(updated);
        setModalState({ open: false, mode: "add", data: null });
        showToast("Akun berhasil ditambahkan.");
        return "";
      } catch (error) {
        return error?.message || "Gagal menambahkan akun.";
      }
    }

    if (modalState.mode === "edit" && modalState.data) {
      const targetId = modalState.data.id;
      const optimistic = accounts.map((acc) =>
        acc.id === targetId
          ? {
              ...acc,
              username: cleanName,
              email: cleanEmail,
              role: formData.role,
              status: formData.status,
            }
          : acc,
      );

      if (!hasActiveAdmin(optimistic)) {
        return "Minimal harus ada 1 akun Admin aktif.";
      }

      try {
        const res = await userApi.updateUser(targetId, {
          name: cleanName,
          email: cleanEmail,
          role: apiRole,
          isActive,
          ...(formData.password ? { password: formData.password } : {}),
        });

        if (formData.password && formData.role === "karyawan") {
          await authApi.changePassword({
            userId: targetId,
            newPassword: formData.password,
          });
        }

        const savedRaw = res?.user || res?.data;
        const updatedList = savedRaw
          ? accounts.map((acc) =>
              acc.id === targetId
                ? {
                    ...normalizeAccount(savedRaw),
                    username: normalizeAccount(savedRaw).username || cleanName,
                  }
                : acc,
            )
          : optimistic;

        setAccounts(updatedList);
        writeCachedAccounts(updatedList);
        setModalState({ open: false, mode: "add", data: null });
        showToast("Akun berhasil diperbarui.");
        return "";
      } catch (error) {
        return error?.message || "Gagal memperbarui akun.";
      }
    }

    return "";
  };

  const renderRoleBadge = (isAdmin) => (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold ${
        isAdmin
          ? "bg-badge-ai-bg text-badge-ai-text"
          : "bg-brand-mint text-brand-primary"
      }`}
    >
      {isAdmin ? (
        <LuShieldCheck className="w-3 h-3 shrink-0" />
      ) : (
        <LuUser className="w-3 h-3 shrink-0" />
      )}
      {isAdmin ? "Admin" : "Karyawan"}
    </span>
  );

  const renderStatusBadge = (status) => (
    <span
      className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-bold ${
        status === "Aktif"
          ? "bg-badge-tunai-bg text-badge-tunai-text"
          : "bg-slate-100 text-slate-500"
      }`}
    >
      {status}
    </span>
  );

  const renderActionButtons = (acc) => (
    <button
      type="button"
      onClick={() => setModalState({ open: true, mode: "edit", data: acc })}
      title="Edit akun, username, email, status, atau reset sandi"
      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-badge-tunai-bg hover:bg-brand-mint-hover text-brand-primary transition cursor-pointer"
    >
      <LuPencil className="w-3.5 h-3.5 shrink-0" />
      <span>Edit</span>
    </button>
  );

  return (
    <section className="space-y-6">
      <HeaderHalaman
        title="Kelola Akun Admin & Karyawan"
        subtitle="Kelola hak akses login, email, dan status akun untuk admin maupun kasir."
      >
        <TombolInput
          label="Tambah Akun Baru"
          icon={<LuUserPlus className="w-4 h-4 shrink-0" />}
          onClick={() => setModalState({ open: true, mode: "add", data: null })}
          className="w-fit"
        />
      </HeaderHalaman>

      {loadError && (
        <p
          role="alert"
          className="rounded-xl border border-danger-border bg-danger-bg px-4 py-3 text-sm text-danger-text"
        >
          {loadError}
        </p>
      )}

      {isLoading && (
        <p className="text-sm text-slate-500">Memuat daftar akun...</p>
      )}

      <FilterSearch
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Cari username, role, email, atau status..."
        filters={[
          {
            key: "role",
            value: filterRole,
            onChange: setFilterRole,
            options: [
              { value: "all", label: `Semua Role (${accounts.length})` },
              { value: "admin", label: `Admin (${adminCount})` },
              { value: "karyawan", label: `Karyawan (${karyawanCount})` },
            ],
          },
        ]}
      />

      <Tabel
        align="center"
        headers={TABLE_HEADERS}
        data={filteredAccounts}
        emptyMessage="Tidak ada akun yang cocok dengan filter atau pencarian."
        mobileCard={(acc) => ({
          topLeft: {
            label: "Username",
            value: (
              <span className="font-bold text-slate-900">
                {acc.username || "-"}
              </span>
            ),
          },
          topRight: {
            label: "Role",
            value: renderRoleBadge(acc.role === "admin"),
          },
          details: [
            { label: "Email", value: acc.email || "-" },
            { label: "Status", value: renderStatusBadge(acc.status) },
            { label: "Aksi", value: renderActionButtons(acc) },
          ],
        })}
        renderRow={(acc) => (
          <tr key={acc.id} className="hover:bg-surface-card transition-colors">
            <Td className="font-bold text-slate-900">
              {acc.username || <span className="text-slate-400">-</span>}
            </Td>
            <Td>{renderRoleBadge(acc.role === "admin")}</Td>
            <Td className="text-xs text-slate-600">
              {acc.email || <span className="text-slate-400">-</span>}
            </Td>
            <Td>{renderStatusBadge(acc.status)}</Td>
            <Td className="!text-right">{renderActionButtons(acc)}</Td>
          </tr>
        )}
      />

      <AkunModal
        isOpen={modalState.open}
        mode={modalState.mode}
        initialData={modalState.data}
        existingAccounts={accounts}
        activeAdminCount={activeAdminCount}
        currentUserId={currentUser?.id}
        onClose={() => setModalState({ open: false, mode: "add", data: null })}
        onSave={handleSaveAccount}
      />
    </section>
  );
}
