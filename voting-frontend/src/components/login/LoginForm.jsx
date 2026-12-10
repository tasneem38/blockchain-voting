import { useState } from 'react';
import { Eye, EyeOff, ShieldCheck, ShieldAlert, X, UserCheck, Lock, Fingerprint } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import LoadingSpinner from '../shared/LoadingSpinner';

export default function LoginForm() {
  const [loginMode, setLoginMode] = useState('VOTER'); // 'VOTER' | 'ADMIN'
  const [voterId, setVoterId] = useState('');
  const [aadhaarLast4, setAadhaarLast4] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});
  const [alreadyVotedModal, setAlreadyVotedModal] = useState({ open: false, message: '' });

  const { setPendingVoterId } = useAuth();
  const navigate = useNavigate();

  const switchMode = (mode) => {
    setLoginMode(mode);
    setVoterId('');
    setAadhaarLast4('');
    setPassword('');
    setErrors({});
  };

  const validate = () => {
    const errs = {};
    if (!voterId.trim()) {
      errs.voterId = loginMode === 'VOTER' ? 'Voter ID is required' : 'Admin ID is required';
    } else if (voterId.trim().length < 5) {
      errs.voterId = 'ID must be at least 5 characters';
    }

    if (loginMode === 'VOTER') {
      if (!aadhaarLast4.trim()) {
        errs.aadhaarLast4 = 'Last 4 digits of Aadhaar are required';
      } else if (!/^\d{4}$/.test(aadhaarLast4.trim())) {
        errs.aadhaarLast4 = 'Enter exactly 4 numeric digits';
      }
    } else {
      if (!password) errs.password = 'Password is required';
    }
    return errs;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length) { setErrors(errs); return; }
    setErrors({});
    setLoading(true);
    try {
      const cleanId = voterId.trim().toUpperCase();
      const payload = loginMode === 'VOTER'
        ? { voterId: cleanId, aadhaarLast4: aadhaarLast4.trim(), loginType: 'VOTER' }
        : { voterId: cleanId, password, loginType: 'ADMIN' };

      await api.post('/auth/login', payload);
      setPendingVoterId(cleanId);
      navigate('/verify-otp');
    } catch (err) {
      const status = err.response?.status;
      const serverMsg = err.response?.data?.message;
      const alreadyVoted = err.response?.data?.alreadyVoted;
      if (status === 403 && (alreadyVoted || serverMsg?.toLowerCase().includes('already voted'))) {
        setAlreadyVotedModal({
          open: true,
          message: serverMsg || 'Voter has already voted. Cannot vote again.'
        });
      }
      else if (status === 400 || status === 401) toast.error(serverMsg || 'Invalid credentials');
      else if (status === 423) toast.error(serverMsg || 'Account locked. Try after 30 minutes');
      else if (status === 429) toast.error(serverMsg || 'Too many login attempts. Please wait a moment.');
      else toast.error(serverMsg || 'Login failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-900 flex items-center justify-center px-4 page-fade">
      {/* Background decoration */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-32 -right-32 w-96 h-96 bg-blue-600/5 rounded-full blur-3xl" />
        <div className="absolute -bottom-32 -left-32 w-96 h-96 bg-indigo-600/5 rounded-full blur-3xl" />
        <div className="absolute inset-0"
          style={{
            backgroundImage: `radial-gradient(circle at 1px 1px, rgba(148,163,184,0.04) 1px, transparent 0)`,
            backgroundSize: '32px 32px',
          }}
        />
      </div>

      <div className="relative w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-blue-600/10 border border-blue-500/20 rounded-2xl mb-4">
            <ShieldCheck className="w-8 h-8 text-blue-400" />
          </div>
          <h1 className="text-3xl font-extrabold text-white tracking-tight" style={{ fontFamily: 'Syne, sans-serif' }}>
            BlockVote
          </h1>
          <p className="text-slate-400 text-sm mt-1 font-mono">Blockchain-secured voting system</p>
        </div>

        {/* Card */}
        <div className="bg-slate-800/80 backdrop-blur-sm border border-slate-700/50 rounded-2xl p-8 shadow-2xl">
          {/* Role Switch Tabs */}
          <div className="grid grid-cols-2 gap-2 p-1 bg-slate-900/80 rounded-xl border border-slate-700/50 mb-6">
            <button
              type="button"
              onClick={() => switchMode('VOTER')}
              className={`flex items-center justify-center gap-2 py-2.5 rounded-lg text-xs font-bold transition-all ${
                loginMode === 'VOTER'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Fingerprint className="w-4 h-4" />
              Voter (Aadhaar)
            </button>
            <button
              type="button"
              onClick={() => switchMode('ADMIN')}
              className={`flex items-center justify-center gap-2 py-2.5 rounded-lg text-xs font-bold transition-all ${
                loginMode === 'ADMIN'
                  ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Lock className="w-4 h-4" />
              Admin / Officer
            </button>
          </div>

          <div className="mb-5">
            <h2 className="text-lg font-bold text-white">
              {loginMode === 'VOTER' ? 'Passwordless Voter Verification' : 'Administrator Sign In'}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {loginMode === 'VOTER'
                ? 'Verify with your Voter ID & last 4 Aadhaar digits (UIDAI Sandbox e-KYC)'
                : 'Sign in with your Election Officer ID and password'}
            </p>
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-5">
            {/* Voter / Admin ID */}
            <div>
              <label className="block text-sm font-semibold text-slate-300 mb-1.5">
                {loginMode === 'VOTER' ? 'Voter ID' : 'Admin / Officer ID'}
              </label>
              <input
                type="text"
                value={voterId}
                onChange={e => setVoterId(e.target.value)}
                placeholder={loginMode === 'VOTER' ? 'e.g. VOTER-006' : 'e.g. ADMIN-001'}
                className={`w-full bg-slate-900 border rounded-lg px-4 py-3 text-white placeholder-slate-500 text-sm
                  focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all font-mono
                  ${errors.voterId ? 'border-red-500/60' : 'border-slate-600/50 hover:border-slate-500'}`}
                autoComplete="username"
              />
              {errors.voterId && (
                <p className="text-red-400 text-xs mt-1">{errors.voterId}</p>
              )}
            </div>

            {loginMode === 'VOTER' ? (
              /* Last 4 Digits of Aadhaar */
              <div>
                <label className="block text-sm font-semibold text-slate-300 mb-1.5">
                  Last 4 Digits of Aadhaar
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 font-mono text-sm select-none">
                    XXXX-XXXX-
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    value={aadhaarLast4}
                    onChange={e => setAadhaarLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="3941"
                    className={`w-full bg-slate-900 border rounded-lg pl-28 pr-4 py-3 text-white placeholder-slate-500 text-sm tracking-widest
                      focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all font-mono
                      ${errors.aadhaarLast4 ? 'border-red-500/60' : 'border-slate-600/50 hover:border-slate-500'}`}
                    autoComplete="off"
                  />
                </div>
                {errors.aadhaarLast4 && (
                  <p className="text-red-400 text-xs mt-1">{errors.aadhaarLast4}</p>
                )}
              </div>
            ) : (
              /* Admin Password */
              <div>
                <label className="block text-sm font-semibold text-slate-300 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className={`w-full bg-slate-900 border rounded-lg px-4 py-3 pr-12 text-white placeholder-slate-500 text-sm
                      focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all
                      ${errors.password ? 'border-red-500/60' : 'border-slate-600/50 hover:border-slate-500'}`}
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(v => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition-colors"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {errors.password && (
                  <p className="text-red-400 text-xs mt-1">{errors.password}</p>
                )}
              </div>
            )}

            {/* Submit */}
            <button
              type="submit"
              disabled={loading}
              className={`w-full disabled:opacity-60 disabled:cursor-not-allowed
                font-bold py-3 rounded-lg transition-all duration-200 flex items-center justify-center gap-2
                shadow-lg mt-2 ${
                  loginMode === 'VOTER'
                    ? 'bg-blue-600 hover:bg-blue-500 text-white shadow-blue-600/20 hover:shadow-blue-500/30'
                    : 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-amber-500/20'
                }`}
            >
              {loading ? (
                <>
                  <LoadingSpinner size={18} />
                  <span>Verifying…</span>
                </>
              ) : loginMode === 'VOTER' ? (
                <>
                  <UserCheck className="w-4 h-4" />
                  <span>Verify & Send OTP</span>
                </>
              ) : 'Admin Login'}
            </button>
          </form>
        </div>

        <p className="text-center text-slate-600 text-xs mt-6 font-mono">
          SECURED BY BLOCKCHAIN TECHNOLOGY
        </p>
      </div>

      {/* Already Voted Popup Modal */}
      {alreadyVotedModal.open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm px-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="already-voted-title"
        >
          <div className="relative w-full max-w-md bg-slate-800 border border-amber-500/40 rounded-2xl p-6 shadow-2xl">
            <button
              type="button"
              onClick={() => {
                setAlreadyVotedModal({ open: false, message: '' });
                setPassword('');
              }}
              className="absolute right-4 top-4 text-slate-400 hover:text-white transition-colors"
              aria-label="Close popup"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex flex-col items-center text-center">
              <div className="w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center mb-4">
                <ShieldAlert className="w-8 h-8 text-amber-400" />
              </div>
              <h3 id="already-voted-title" className="text-xl font-extrabold text-white mb-2" style={{ fontFamily: 'Syne, sans-serif' }}>
                Vote Already Cast
              </h3>
              <p className="text-amber-300 font-semibold text-sm mb-2">
                {alreadyVotedModal.message}
              </p>
              <p className="text-slate-400 text-xs leading-relaxed mb-6">
                Our records and blockchain ledger confirm that Voter ID <span className="font-mono text-white font-semibold">{voterId.trim().toUpperCase()}</span> has already submitted a ballot. Duplicate voting is strictly prohibited.
              </p>
              <button
                type="button"
                onClick={() => {
                  setAlreadyVotedModal({ open: false, message: '' });
                  setPassword('');
                }}
                className="w-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold py-2.5 rounded-xl transition-colors"
              >
                OK, Got It
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
