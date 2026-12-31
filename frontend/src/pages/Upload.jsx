import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { UploadCloud, FileText, CheckCircle2, Loader2, X } from 'lucide-react';
import api from '../services/api';

export default function Upload() {
  const inputRef = useRef();
  const navigate = useNavigate();
  const [file, setFile] = useState(null);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [drag, setDrag] = useState(false);

  const selectFile = (selected) => {
    setError('');
    if (!selected) return;
    if (selected.type !== 'application/pdf' && !selected.name.toLowerCase().endsWith('.pdf')) return setError('Only PDF files are accepted.');
    if (selected.size > 10 * 1024 * 1024) return setError('File exceeds the 10 MB size limit.');
    setFile(selected);
  };
  const submit = async () => {
    if (!file) return;
    setError(''); setProgress(0); setStatus('Uploading');
    try {
      const form = new FormData();
      form.append('pdf', file);
      const upload = await api.post('/invoices/upload', form, { onUploadProgress: (e) => setProgress(Math.round((e.loaded / e.total) * 100)) });
      setStatus('Processing PDF and extracting with AI');
      const extracted = await api.post(`/invoices/${upload.data.data._id}/extract`);
      setStatus('Complete');
      setTimeout(() => navigate(`/invoices/${extracted.data.data._id}`), 500);
    } catch (e) {
      setStatus('');
      setError(e.response?.data?.message || 'Upload or extraction failed. Check that the backend is running.');
    }
  };
  return (
    <div>
      <h1 className="mb-7 text-2xl font-semibold text-navy">Upload invoice</h1>
      <div className="grid gap-6 xl:grid-cols-[1.15fr_.85fr]">
        <section className="card p-5">
          <div className={`grid min-h-72 place-items-center rounded-xl border-2 border-dashed p-8 text-center transition ${drag ? 'border-blue-500 bg-blue-50' : 'border-slate-200 bg-slate-50/50'}`}
            onDragOver={(e)=>{e.preventDefault();setDrag(true)}} onDragLeave={()=>setDrag(false)}
            onDrop={(e)=>{e.preventDefault();setDrag(false);selectFile(e.dataTransfer.files[0])}}>
            {file ? <div className="w-full max-w-md">
              <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-blue-100 text-blue-600"><FileText size={28}/></div>
              <p className="mt-4 truncate font-semibold">{file.name}</p><p className="mt-1 text-sm text-slate-500">{(file.size/1024/1024).toFixed(2)} MB</p>
              <button className="mt-4 text-sm text-slate-500" onClick={()=>setFile(null)}><X className="mr-1 inline" size={14}/>Remove</button>
            </div> : <div>
              <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-white text-blue-600 shadow"><UploadCloud size={28}/></div>
              <p className="mt-5 font-semibold text-navy">Drag and drop your invoice PDF</p><p className="mt-1 text-sm text-slate-500">PDF only, maximum 10 MB</p>
              <button className="btn-primary mt-5" onClick={()=>inputRef.current.click()}><FileText size={16}/> Browse PDF</button>
              <input ref={inputRef} type="file" accept="application/pdf,.pdf" className="hidden" onChange={(e)=>selectFile(e.target.files[0])}/>
            </div>}
          </div>
          {error && <div className="error-banner mt-4">{error}</div>}
          {status && <div className="mt-4 rounded-xl bg-blue-50 p-4 text-sm text-blue-700"><Loader2 className="mr-2 inline animate-spin" size={16}/>{status}</div>}
          {progress > 0 && <div className="mt-4"><div className="mb-2 flex justify-between text-xs text-slate-500"><span>Upload progress</span><span>{progress}%</span></div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full bg-blue-600 transition-all" style={{width:`${progress}%`}}/></div></div>}
          <button disabled={!file || status==='Uploading' || status?.startsWith('Processing')} className="btn-primary mt-5 w-full" onClick={submit}>{status==='Complete' ? <CheckCircle2 size={17}/> : <UploadCloud size={17}/>} Process invoice</button>
        </section>
        <section className="card p-5"><h2 className="font-semibold text-navy">What happens next</h2><ol className="mt-5 space-y-5">{[
          ['1','PDF text extraction','We extract text while preserving the original document.'],
          ['2','AI structured data','Configured AI provider identifies invoice fields.'],
          ['3','Validation and duplicate checks','Required fields and duplicate records are checked.'],
          ['4','Human review','Review, correct, validate, approve or reject.']
        ].map(([n,title,copy])=><li key={n} className="flex gap-3"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-slate-100 text-xs font-bold text-slate-600">{n}</span><div><p className="text-sm font-medium">{title}</p><p className="mt-1 text-xs leading-5 text-slate-500">{copy}</p></div></li>)}</ol></section>
      </div>
    </div>
  );
}
