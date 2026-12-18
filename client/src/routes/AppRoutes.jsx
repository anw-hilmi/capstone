import { Navigate, Route, Routes } from "react-router-dom";
import AdminLayout from "../layouts/AdminLayout";
import KaryawanLayout from "../layouts/KaryawanLayout";
import Ringkasan from "../pages/admin/Ringkasan";
import Stok from "../pages/admin/Stok";
import Peramalan from "../pages/admin/Peramalan";
import KelolaAkun from "../pages/admin/KelolaAkun";
import Kasir from "../pages/karyawan/Kasir";
import RiwayatTransaksi from "../pages/karyawan/RiwayatTransaksi";
import FeedbackRamalan from "../pages/karyawan/FeedbackRamalan";

export default function AppRoutes({ currentUser, advancedMode = false }) {
  const role = currentUser?.role;
  const homePath = role === "karyawan" ? "/karyawan/kasir" : "/admin/ringkasan";

  return (
    <Routes>
      <Route
        path="/admin"
        element={
          role === "admin" ? (
            <AdminLayout />
          ) : (
            <Navigate to={homePath} replace />
          )
        }
      >
        <Route index element={<Navigate to="stok" replace />} />
        <Route path="ringkasan" element={<Ringkasan />} />
        <Route path="stok" element={<Stok />} />
        <Route
          path="peramalan"
          element={
            advancedMode ? <Peramalan /> : <Navigate to={homePath} replace />
          }
        />
        <Route
          path="kelola-akun"
          element={<KelolaAkun currentUser={currentUser} />}
        />
      </Route>

      <Route
        path="/karyawan"
        element={
          role === "karyawan" ? (
            <KaryawanLayout />
          ) : (
            <Navigate to={homePath} replace />
          )
        }
      >
        <Route index element={<Navigate to="kasir" replace />} />
        <Route path="kasir" element={<Kasir />} />
        <Route
          path="riwayat"
          element={<RiwayatTransaksi currentUser={currentUser} />}
        />
        <Route
          path="feedback-ramalan"
          element={
            advancedMode ? (
              <FeedbackRamalan currentUser={currentUser} />
            ) : (
              <Navigate to={homePath} replace />
            )
          }
        />
      </Route>

      <Route path="*" element={<Navigate to={homePath} replace />} />
    </Routes>
  );
}
