import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';

export default function Login() {
  const { login, user, loading, restoreError } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (loading) return <div className="grid min-h-screen place-items-center text-sm text-slate-500">Checking session...</div>;
  if (user) return <Navigate to="/" replace />;

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login({ email, password });
      navigate('/', { replace: true });
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not sign in. Check that the backend is available.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="grid min-h-screen place-items-center bg-slate-50 p-5 text-slate-900">
      <section className="card w-full max-w-md p-7">
        <div className="mb-7 flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-lg bg-blue-500 text-white"><ShieldCheck size={22} /></div>
          <div><div className="font-semibold text-navy">InvoiceGuard</div><div className="text-xs text-slate-500">AI accounts workspace</div></div>
        </div>
        {(location.state?.message || restoreError) && <div className="error-banner mb-4">{location.state?.message || restoreError}</div>}
        <h1 className="text-xl font-semibold text-navy">Sign in</h1>
        <p className="mt-1 text-sm text-slate-500">Use your provisioned InvoiceGuard account.</p>
        {error && <div className="error-banner mt-4" role="alert">{error}</div>}
        <form className="mt-6 space-y-4" onSubmit={submit}>
          <label className="field-label">Email
            <input className="input mt-1.5" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} />
          </label>
          <label className="field-label">Password
            <input className="input mt-1.5" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} />
          </label>
          <button className="btn-primary w-full justify-center" type="submit" disabled={submitting}>
            {submitting ? 'Signing in...' : 'Sign in'}
          </button>
        </form>
      </section>
    </main>
  );
}
