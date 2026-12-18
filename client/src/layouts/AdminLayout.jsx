import { Outlet } from "react-router-dom";

export default function AdminLayout() {
  return (
    <main className="max-w-7xl w-full mx-auto px-4 sm:px-8 pt-6 sm:pt-8 pb-24 lg:pb-10 font-sans text-slate-800">
      <Outlet />
    </main>
  );
}
