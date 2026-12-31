import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Save, CheckCircle2, XCircle, AlertTriangle, RefreshCw } from 'lucide-react';
import api from '../services/api';

const dateValue = (value) => value ? new Date(value).toISOString().slice(0,10) : '';

export default function InvoiceDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [invoice, setInvoice] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [rejecting, setRejecting] = useState(false);
  const [approving, setApproving] = useState(false);
  const [pdfUrl, setPdfUrl] = useState('');
  const [pdfError, setPdfError] = useState('');
  const load = async()=>{try{const r=await api.get(`/invoices/${id}`);setInvoice(r.data.data)}catch(e){setError(e.response?.data?.message||'Could not load invoice.')}};
  useEffect(()=>{load()},[id]);
  useEffect(() => {
    if (!invoice?.file?.storedName) {
      setPdfUrl('');
      return undefined;
    }

    let active = true;
    let objectUrl;
    setPdfUrl('');
    setPdfError('');
    api.get(`/invoices/${id}/pdf`, { responseType: 'blob' })
      .then((response) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(response.data);
        setPdfUrl(objectUrl);
      })
      .catch(() => {
        if (active) setPdfError('Could not load the PDF preview. Please try again.');
      });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [id, invoice?.file?.storedName]);
  if (!invoice) return error ? <div className="error-banner">{error}</div> : <div className="h-64 animate-pulse rounded-2xl bg-slate-200"/>;

  const patch = (group, key, value) => setInvoice({...invoice,[group]:{...invoice[group],[key]:value}});
  const save = async()=>{try{const r=await api.put(`/invoices/${id}`,invoice);setInvoice(r.data.data);setNotice(r.data.message)}catch(e){setError(e.response?.data?.message||'Could not save corrections.')}};
  const validate = async()=>{try{const r=await api.post(`/invoices/${id}/validate`);setInvoice({...invoice,validation:r.data.data.validation,duplicate:r.data.data.duplicate});setNotice('Validation completed.')}catch(e){setError(e.response?.data?.message||'Validation failed.')}};
  const approve = async()=>{
    setApproving(true);
    setError('');
    setNotice('');
    try {
      const saved = await api.put(`/invoices/${id}`, invoice);
      setInvoice(saved.data.data);
      const r = await api.post(`/invoices/${id}/approve`);
      setInvoice(r.data.data);
      setNotice(r.data.message);
    } catch (e) {
      setError(e.response?.data?.message || 'Approval failed.');
    } finally {
      setApproving(false);
    }
  };
  const reject = async()=>{try{const r=await api.post(`/invoices/${id}/reject`,{reason:rejectReason});setInvoice(r.data.data);setRejecting(false);setNotice(r.data.message)}catch(e){setError(e.response?.data?.message||'Rejection failed.')}};
  const field = (label, value, onChange, type='text') => <label className="field-label">{label}<input className="input mt-1.5" type={type} value={value ?? ''} onChange={(e)=>onChange(type==='number'&&e.target.value!==''?Number(e.target.value):e.target.value)}/></label>;

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><p className="text-sm font-medium text-blue-600">Invoice review</p><h1 className="mt-1 text-2xl font-semibold text-navy">{invoice.invoice?.number || 'Missing invoice number'}</h1></div><span className={`status ${invoice.reviewStatus==='approved'?'status-green':invoice.reviewStatus==='rejected'?'status-red':'status-blue'}`}>{invoice.reviewStatus.replaceAll('_',' ')}</span></div>
      {notice&&<div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{notice}</div>}
      {error&&<div className="error-banner mb-4">{error}</div>}
      {invoice.duplicate?.isDuplicate&&<div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800"><AlertTriangle className="mr-2 inline" size={18}/><b>Duplicate warning.</b> Matching supplier and invoice number found in an existing record.</div>}
      {invoice.duplicate?.requiresManualReview&&<div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800"><AlertTriangle className="mr-2 inline" size={18}/>Missing supplier or invoice number requires manual review.</div>}
      <div className="grid gap-6 xl:grid-cols-[.88fr_1.12fr]">
        <section className="card min-h-[650px] overflow-hidden"><div className="border-b border-slate-100 px-5 py-4 font-semibold text-navy">Document preview</div>{invoice.file?.storedName ? (pdfUrl ? <iframe title="Invoice PDF" src={pdfUrl} className="h-[600px] w-full" /> : <div className="grid h-[600px] place-items-center px-5 text-center text-sm text-slate-500">{pdfError || 'Loading PDF preview...'}</div>) : <div className="grid h-[600px] place-items-center text-sm text-slate-500">PDF preview unavailable</div>}</section>
        <section className="space-y-5">
          <div className="card p-5"><h2 className="mb-4 font-semibold text-navy">Supplier information</h2><div className="grid gap-4 sm:grid-cols-2">{field('Supplier name',invoice.supplier?.name,(v)=>patch('supplier','name',v))}{field('Tax identification',invoice.supplier?.taxId,(v)=>patch('supplier','taxId',v))}<div className="sm:col-span-2">{field('Address',invoice.supplier?.address,(v)=>patch('supplier','address',v))}</div></div></div>
          <div className="card p-5"><h2 className="mb-4 font-semibold text-navy">Invoice information</h2><div className="grid gap-4 sm:grid-cols-2">{field('Invoice number',invoice.invoice?.number,(v)=>patch('invoice','number',v))}{field('Purchase order',invoice.invoice?.purchaseOrderNumber,(v)=>patch('invoice','purchaseOrderNumber',v))}{field('Invoice date',dateValue(invoice.invoice?.date),(v)=>patch('invoice','date',v),'date')}{field('Due date',dateValue(invoice.invoice?.dueDate),(v)=>patch('invoice','dueDate',v),'date')}</div></div>
          <div className="card p-5"><h2 className="mb-4 font-semibold text-navy">Amounts</h2><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{field('Subtotal',invoice.amounts?.subtotal,(v)=>patch('amounts','subtotal',v),'number')}{field('Tax',invoice.amounts?.tax,(v)=>patch('amounts','tax',v),'number')}{field('Additional charges',invoice.amounts?.additionalCharges,(v)=>patch('amounts','additionalCharges',v),'number')}{field('Discounts',invoice.amounts?.discounts,(v)=>patch('amounts','discounts',v),'number')}{field('Total',invoice.amounts?.total,(v)=>patch('amounts','total',v),'number')}{field('Currency',invoice.amounts?.currency,(v)=>patch('amounts','currency',typeof v === 'string'?v.toUpperCase():v))}</div></div>
          {invoice.validation&&<div className="card p-5"><h2 className="mb-3 font-semibold text-navy">Validation</h2>{invoice.validation.messages?.length?<div className="space-y-2">{invoice.validation.messages.map((m,i)=><div key={i} className={`rounded-lg px-3 py-2 text-sm ${m.severity==='critical'?'bg-rose-50 text-rose-700':'bg-amber-50 text-amber-700'}`}>{m.message}</div>)}</div>:<p className="text-sm text-emerald-700">No validation issues found.</p>}</div>}
          <div className="flex flex-wrap gap-3"><button className="btn-secondary" onClick={save}><Save size={16}/>Save corrections</button><button className="btn-secondary" onClick={validate}><RefreshCw size={16}/>Run validation</button><button className="btn-danger" onClick={()=>setRejecting(true)}><XCircle size={16}/>Reject</button><button className="btn-primary" onClick={approve} disabled={approving || invoice.reviewStatus==='approved'}><CheckCircle2 size={16}/>{approving ? 'Approving...' : 'Approve'}</button></div>
          {rejecting&&<div className="card p-5"><label className="field-label">Rejection reason<textarea className="input mt-1.5 min-h-24" value={rejectReason} onChange={(e)=>setRejectReason(e.target.value)}/></label><div className="mt-3 flex gap-2"><button className="btn-danger" onClick={reject}>Confirm rejection</button><button className="btn-secondary" onClick={()=>setRejecting(false)}>Cancel</button></div></div>}
        </section>
      </div>
    </div>
  );
}
