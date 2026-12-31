import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal, ChevronRight } from 'lucide-react';
import api from '../services/api';

export default function InvoiceHistory() {
  const [params, setParams] = useSearchParams();
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState(params.get('search') || '');
  const status = params.get('status') || '';
  const load = async () => {
    try {
      const r = await api.get('/invoices', { params: { search, status, sort: '-createdAt' } });
      setItems(r.data.data); setPagination(r.data.pagination); setError('');
    } catch (e) { setError(e.response?.data?.message || 'Could not load invoices.'); }
  };
  useEffect(()=>{ load(); }, [status]);
  return (
    <div>
      <div className="mb-6"><p className="text-sm font-medium text-blue-600">Records</p><h1 className="mt-1 text-2xl font-semibold text-navy">Invoice history</h1></div>
      <div className="card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row">
          <div className="relative flex-1"><Search className="absolute left-3 top-2.5 text-slate-400" size={17}/><input className="input pl-9" placeholder="Search supplier or invoice number" value={search} onChange={(e)=>setSearch(e.target.value)} onKeyDown={(e)=>e.key==='Enter'&&load()}/></div>
          <div className="relative"><SlidersHorizontal className="absolute left-3 top-2.5 text-slate-400" size={17}/><select className="input pl-9 sm:w-48" value={status} onChange={(e)=>setParams(e.target.value ? {status:e.target.value} : {})}>
            <option value="">All statuses</option><option value="pending_review">Pending review</option><option value="approved">Approved</option><option value="rejected">Rejected</option>
          </select></div>
        </div>
        {error && <div className="error-banner m-4">{error}</div>}
        {items.length === 0 && !error ? <div className="p-14 text-center text-sm text-slate-500">No invoices match this view.</div> :
          <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left"><thead><tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400"><th className="px-5 py-3">Invoice</th><th>Supplier</th><th>Date</th><th>Amount</th><th>Status</th><th></th></tr></thead>
          <tbody className="divide-y divide-slate-100">{items.map((i)=><tr key={i._id} className="text-sm hover:bg-slate-50"><td className="px-5 py-4 font-medium text-navy">{i.invoice?.number || 'Missing'}</td><td>{i.supplier?.name || 'Missing supplier'}</td><td>{i.invoice?.date ? new Date(i.invoice.date).toLocaleDateString() : '-'}</td><td>{i.amounts?.total != null ? `${i.amounts.currency || ''} ${Number(i.amounts.total).toLocaleString()}` : '-'}</td><td><span className={`status ${i.reviewStatus==='approved'?'status-green':i.reviewStatus==='rejected'?'status-red':i.duplicate?.isDuplicate?'status-amber':'status-blue'}`}>{i.duplicate?.isDuplicate?'Duplicate':i.reviewStatus.replaceAll('_',' ')}</span></td><td className="pr-4"><Link to={`/invoices/${i._id}`} className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-blue-600"><ChevronRight size={17}/></Link></td></tr>)}</tbody></table></div>}
        {pagination && <div className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500">{pagination.total} invoices</div>}
      </div>
    </div>
  );
}
