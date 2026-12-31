import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FileText, Clock3, CircleCheck, CircleX, Copy, ArrowRight, CreditCard } from 'lucide-react';
import api from '../services/api';

function StatCard({ label, value, icon: Icon, tone, to }) {
  return (
    <Link to={to || '/invoices'} className="card flex items-center justify-between p-5 transition hover:-translate-y-0.5 hover:shadow-card">
      <div><p className="text-sm font-medium text-slate-500">{label}</p><p className="mt-2 text-3xl font-semibold text-navy">{value ?? '-'}</p></div>
      <div className={`grid h-11 w-11 place-items-center rounded-xl ${tone}`}><Icon size={21} /></div>
    </Link>
  );
}

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api.get('/dashboard/stats').then((r) => setData(r.data.data)).catch((e) => setError(e.response?.data?.message || 'Backend unavailable.'));
  }, []);
  return (
    <div>
      <div className="mb-7 flex items-end justify-between">
        <div><p className="text-sm font-medium text-blue-600">Overview</p><h1 className="mt-1 text-2xl font-semibold text-navy">Invoice dashboard</h1></div>
        <div className="flex gap-2">
          <Link to="/payments" className="btn-secondary"><CreditCard size={17} /> Payment tracking</Link>
          <Link to="/upload" className="btn-primary"><FileText size={17} /> Upload invoice</Link>
        </div>
      </div>
      {error && <div className="error-banner mb-5">{error}</div>}
      {!data && !error && <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">{[1,2,3,4,5].map((n)=><div key={n} className="h-28 animate-pulse rounded-2xl bg-slate-200"/>)}</div>}
      {data && <>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <StatCard label="Total invoices" value={data.totalInvoices} icon={FileText} tone="bg-blue-50 text-blue-600" />
          <StatCard label="Pending review" value={data.pendingReview} icon={Clock3} tone="bg-amber-50 text-amber-600" to="/invoices?status=pending_review" />
          <StatCard label="Approved" value={data.approvedInvoices} icon={CircleCheck} tone="bg-emerald-50 text-emerald-600" to="/invoices?status=approved" />
          <StatCard label="Rejected" value={data.rejectedInvoices} icon={CircleX} tone="bg-rose-50 text-rose-600" to="/invoices?status=rejected" />
          <StatCard label="Duplicates" value={data.duplicateWarnings} icon={Copy} tone="bg-violet-50 text-violet-600" />
        </div>
        <section className="card mt-6 overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4"><h2 className="text-base font-semibold text-navy">Recent activity</h2><Link to="/invoices" className="text-sm font-medium text-blue-600">View all <ArrowRight className="inline" size={14}/></Link></div>
          {data.recentActivity.length === 0 ? <div className="p-10 text-center text-sm text-slate-500">No invoices processed yet.</div> :
            <div className="divide-y divide-slate-100">{data.recentActivity.map((item)=><Link key={item.id} to={`/invoices/${item.id}`} className="flex items-center justify-between px-5 py-4 hover:bg-slate-50">
              <div><p className="font-medium">{item.supplier || 'Missing supplier'}</p><p className="mt-1 text-xs text-slate-500">{item.invoiceNumber || 'No invoice number'} · {new Date(item.createdAt).toLocaleString()}</p></div>
              <span className={`status ${item.status === 'approved' ? 'status-green' : item.status === 'rejected' ? 'status-red' : item.isDuplicate ? 'status-amber' : 'status-blue'}`}>{item.isDuplicate ? 'Duplicate' : item.status.replaceAll('_',' ')}</span>
            </Link>)}</div>}
        </section>
      </>}
    </div>
  );
}
