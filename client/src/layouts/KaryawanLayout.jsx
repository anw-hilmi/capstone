import { Outlet } from "react-router-dom";

export default function KaryawanLayout() {
  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-8 pt-6 pb-24 lg:pb-12">
      <Outlet />
    </main>
  );
}
