import { Link } from "react-router-dom";

// Map on top and panel below on phones; panel beside the map on larger screens
const RideLayout = ({ map, children, historyTo, logoutTo, connected = true }) => (
  <div className="flex h-dvh flex-col bg-gray-100 md:flex-row-reverse">
    <div className="h-[38dvh] shrink-0 md:h-full md:flex-1">{map}</div>
    <main className="flex min-h-0 flex-1 flex-col border-t-4 border-gray-300 bg-white md:w-[420px] md:flex-none md:border-r-4 md:border-t-0">
      <header className="flex items-center gap-3 border-b px-5 py-3">
        <img src="/images/hitchhive-logo.png" alt="" className="h-9 w-9 rounded" />
        <span className="text-lg font-bold">HitchHive</span>
        <nav className="ml-auto flex gap-4 text-sm font-medium">
          <Link to={historyTo} className="py-2 hover:underline">My rides</Link>
          <Link to={logoutTo} className="py-2 text-gray-600 hover:underline">Log out</Link>
        </nav>
      </header>
      {!connected && (
        <p role="status" className="bg-amber-100 px-5 py-2 text-sm text-amber-900">
          Connection lost. Reconnecting…
        </p>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
    </main>
  </div>
);

export default RideLayout;
