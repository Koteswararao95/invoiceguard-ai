import { NavLink, Outlet } from 'react-router-dom';
import { LayoutDashboard, Upload, ReceiptText, ShieldCheck, Menu, LogOut, CreditCard } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';

export default function Layout() {
  const [open, setOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const links = [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/upload', label: 'Upload invoice', icon: Upload },
    { to: '/invoices', label: 'Invoice history', icon: ReceiptText },
    { to: '/payments', label: 'Payment tracking', icon: CreditCard }
  ];
  const initials = user.displayName.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
  const signOut = async () => {
    setProfileOpen(false);
    try {
      await logout();
      navigate('/login', { replace: true });
    } catch {
      navigate('/login', {
        replace: true,
        state: { message: 'Signed out in this browser, but the server could not revoke the session. Reconnect to invalidate it.' }
      });
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <aside className={`sidebar ${open ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0`}>
        <div className="flex h-16 items-center gap-3 border-b border-white/10 px-6">
          <div className="grid h-9 w-9 place-items-center rounded-lg bg-blue-500"><ShieldCheck size={20} /></div>
          <div><div className="font-semibold">InvoiceGuard</div><div className="text-xs text-slate-400">AI</div></div>
        </div>
        <nav className="mt-5 space-y-1 px-3">
          {links.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === '/'} onClick={() => setOpen(false)}
              className={({ isActive }) => `nav-link ${isActive ? 'nav-link-active' : ''}`}>
              <Icon size={18} /><span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="absolute bottom-5 left-5 right-5 rounded-xl border border-white/10 p-4 text-xs text-slate-400">
          <div className="mb-1 font-medium text-slate-200">Accounts Payable</div>
          Secure document workspace
        </div>
      </aside>
      {open && <button className="fixed inset-0 z-30 bg-slate-950/40 lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu" />}
      <div className="lg:pl-[248px]">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-5 backdrop-blur">
          <button className="rounded-lg border border-slate-200 p-2 lg:hidden" onClick={() => setOpen(true)}><Menu size={20} /></button>
          <div className="text-sm font-medium text-slate-500">SmartDocs Accounts</div>
          <div className="flex items-center gap-3">
            <div className="relative">
              <button
                type="button"
                className="flex items-center gap-3 rounded-full text-left focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
                aria-haspopup="menu"
                aria-expanded={profileOpen}
                onClick={() => setProfileOpen((value) => !value)}
              >
                <span className="hidden text-xs text-slate-500 sm:block">{user.displayName}</span>
                <span className="grid h-9 w-9 place-items-center rounded-full bg-navy text-xs font-bold text-white">{initials}</span>
              </button>
              {profileOpen && (
                <div className="absolute right-0 z-50 mt-2 w-64 rounded-xl border border-slate-200 bg-white p-2 shadow-lg" role="menu">
                  <div className="border-b border-slate-100 px-3 py-2">
                    <p className="truncate text-sm font-semibold text-slate-900">{user.displayName}</p>
                    <p className="truncate text-xs text-slate-500">{user.email}</p>
                    <p className="mt-1 text-xs capitalize text-slate-500">{user.role}</p>
                  </div>
                  <button type="button" className="mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-rose-600 hover:bg-rose-50" role="menuitem" onClick={signOut}>
                    <LogOut size={16} />Logout
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-[1440px] p-5 md:p-8"><Outlet /></main>
      </div>
    </div>
  );
}
