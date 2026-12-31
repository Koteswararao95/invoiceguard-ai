import { useEffect, useState } from 'react';
import { CreditCard, History, RefreshCw } from 'lucide-react';
import api from '../services/api';

const statusLabels = {
  approved: 'Approved',
  payment_pending: 'Payment Pending',
  paid: 'Paid',
  rejected: 'Rejected'
};

const statusStyles = {
  approved: 'status-blue',
  payment_pending: 'status-amber',
  paid: 'status-green',
  rejected: 'status-red'
};

const dateLabel = (value) => value ? new Date(value).toLocaleDateString() : '—';

function amountLabel(amount, currency) {
  if (amount === null || amount === undefined) return '—';
  if (!currency) return new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(amount);
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: currency || 'USD'
    }).format(amount);
  } catch {
    return `${currency || ''} ${amount}`;
  }
}

export default function PaymentTracking() {
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyId, setBusyId] = useState('');
  const [selected, setSelected] = useState(null);
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [transactionReference, setTransactionReference] = useState('');
  const [expandedHistory, setExpandedHistory] = useState('');

  const loadPayments = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/payments');
      setPayments(response.data.data);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not load payment tracking.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPayments();
  }, []);

  const updatePayment = async (payment, status, details = {}) => {
    setBusyId(payment.id);
    setError('');
    setNotice('');
    try {
      const response = await api.patch(`/payments/${payment.id}`, { status, ...details });
      setPayments((current) => current.map((item) => item.id === payment.id ? response.data.data : item));
      setNotice(response.data.message);
      return true;
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not update payment status.');
      return false;
    } finally {
      setBusyId('');
    }
  };

  const submitPaid = async (event) => {
    event.preventDefault();
    if (!selected) return;
    const updated = await updatePayment(selected, 'paid', { paymentDate, transactionReference });
    if (updated) {
      setSelected(null);
      setTransactionReference('');
    }
  };

  const counts = {
    approved: payments.filter((payment) => payment.paymentStatus === 'approved').length,
    paymentPending: payments.filter((payment) => payment.paymentStatus === 'payment_pending').length,
    paid: payments.filter((payment) => payment.paymentStatus === 'paid').length,
    rejected: payments.filter((payment) => payment.paymentStatus === 'rejected').length,
    overdue: payments.filter((payment) => payment.isOverdue).length
  };

  return (
    <div>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-blue-600">Accounts payable</p>
          <h1 className="mt-1 text-2xl font-semibold text-navy">Payment tracking</h1>
        </div>
        <button className="btn-secondary" type="button" onClick={loadPayments} disabled={loading}>
          <RefreshCw size={16} />Refresh
        </button>
      </div>
      {notice && <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{notice}</div>}
      {error && <div className="error-banner mb-4">{error}</div>}

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {[
          ['Approved', counts.approved, 'text-blue-600'],
          ['Payment pending', counts.paymentPending, 'text-amber-600'],
          ['Paid', counts.paid, 'text-emerald-600'],
          ['Rejected', counts.rejected, 'text-rose-600'],
          ['Overdue', counts.overdue, 'text-red-600']
        ].map(([label, count, tone]) => (
          <section className="card p-4" key={label}>
            <p className="text-sm font-medium text-slate-500">{label}</p>
            <p className={`mt-2 text-2xl font-semibold ${tone}`}>{count}</p>
          </section>
        ))}
      </div>

      {selected && (
        <form className="card mb-6 grid gap-4 p-5 sm:grid-cols-2" onSubmit={submitPaid}>
          <div className="sm:col-span-2">
            <h2 className="font-semibold text-navy">Record payment for {selected.invoiceNumber}</h2>
            <p className="mt-1 text-sm text-slate-500">{selected.supplier} · {amountLabel(selected.amount, selected.currency)}</p>
          </div>
          <label className="field-label">Payment date
            <input className="input mt-1.5" type="date" required value={paymentDate} onChange={(event) => setPaymentDate(event.target.value)} />
          </label>
          <label className="field-label">Transaction reference
            <input className="input mt-1.5" type="text" maxLength={120} required value={transactionReference} onChange={(event) => setTransactionReference(event.target.value)} />
          </label>
          <div className="flex gap-2 sm:col-span-2">
            <button className="btn-primary" type="submit" disabled={busyId === selected.id}><CreditCard size={16} />{busyId === selected.id ? 'Saving...' : 'Confirm paid'}</button>
            <button className="btn-secondary" type="button" onClick={() => setSelected(null)}>Cancel</button>
          </div>
        </form>
      )}

      <section className="card overflow-hidden">
        {loading ? <div className="p-8 text-center text-sm text-slate-500">Loading payments...</div> : payments.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">No approved or rejected invoices to track yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">Invoice</th>
                  <th className="px-5 py-3">Supplier</th>
                  <th className="px-5 py-3">Amount</th>
                  <th className="px-5 py-3">Due date</th>
                  <th className="px-5 py-3">Payment status</th>
                  <th className="px-5 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.map((payment) => (
                  <PaymentRows
                    key={payment.id}
                    payment={payment}
                    busy={busyId === payment.id}
                    historyExpanded={expandedHistory === payment.id}
                    onPending={() => updatePayment(payment, 'payment_pending')}
                    onMarkPaid={() => {
                      setSelected(payment);
                      setPaymentDate(new Date().toISOString().slice(0, 10));
                      setTransactionReference('');
                    }}
                    onToggleHistory={() => setExpandedHistory((current) => current === payment.id ? '' : payment.id)}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function PaymentRows({ payment, busy, historyExpanded, onPending, onMarkPaid, onToggleHistory }) {
  return (
    <>
      <tr className={payment.isOverdue ? 'bg-rose-50/50' : ''}>
        <td className="px-5 py-4 font-medium text-navy">{payment.invoiceNumber}</td>
        <td className="px-5 py-4">{payment.supplier}</td>
        <td className="px-5 py-4">{amountLabel(payment.amount, payment.currency)}</td>
        <td className="px-5 py-4">
          {dateLabel(payment.dueDate)}
          {payment.isOverdue && <span className="ml-2 rounded-full bg-rose-100 px-2 py-1 text-xs font-medium text-rose-700">Overdue</span>}
        </td>
        <td className="px-5 py-4"><span className={`status ${statusStyles[payment.paymentStatus] || 'status-blue'}`}>{statusLabels[payment.paymentStatus] || payment.paymentStatus}</span></td>
        <td className="px-5 py-4">
          <div className="flex items-center gap-2">
            {payment.paymentStatus === 'approved' && <button className="btn-secondary whitespace-nowrap" type="button" onClick={onPending} disabled={busy}>Payment pending</button>}
            {['approved', 'payment_pending'].includes(payment.paymentStatus) && <button className="btn-primary whitespace-nowrap" type="button" onClick={onMarkPaid} disabled={busy}>Mark paid</button>}
            <button className="btn-secondary" type="button" onClick={onToggleHistory} aria-label={`Payment history for ${payment.invoiceNumber}`} title="Payment history"><History size={16} /></button>
          </div>
        </td>
      </tr>
      {historyExpanded && (
        <tr>
          <td className="bg-slate-50 px-5 py-4" colSpan="6">
            <h3 className="mb-3 font-semibold text-navy">Payment history</h3>
            {payment.history.length === 0 ? <p className="text-sm text-slate-500">No payment history recorded.</p> : (
              <ul className="space-y-2">
                {payment.history.map((entry, index) => (
                  <li className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600" key={`${entry.status}-${entry.updatedAt}-${index}`}>
                    <span className={`status ${statusStyles[entry.status] || 'status-blue'}`}>{statusLabels[entry.status] || entry.status}</span>
                    <span>{entry.updatedBy?.displayName || 'Unknown clerk'}</span>
                    <span>{dateLabel(entry.updatedAt)}</span>
                    {entry.paymentDate && <span>Paid {dateLabel(entry.paymentDate)}</span>}
                    {entry.transactionReference && <span>Ref: {entry.transactionReference}</span>}
                  </li>
                ))}
              </ul>
            )}
          </td>
        </tr>
      )}
    </>
  );
}
