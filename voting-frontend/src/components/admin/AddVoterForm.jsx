import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../services/api';
import LoadingSpinner from '../shared/LoadingSpinner';

export default function AddVoterForm({ onClose, onSuccess, booths = [] }) {
  const [form, setForm] = useState({
    voterId: '',
    fullName: '',
    epicNumber: '',
    email: '',
    aadhaarLast4: '',
    boothId: ''
  });
  const [availableBooths, setAvailableBooths] = useState(booths);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (booths && booths.length > 0) {
      setAvailableBooths(booths);
      return;
    }
    api.get('/admin/booths')
      .then(res => setAvailableBooths(res.data?.booths || res.data || []))
      .catch(() => {});
  }, [booths]);

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.voterId || !form.fullName || !form.email || !form.aadhaarLast4 || !form.boothId) {
      toast.error('Please fill all required fields'); return;
    }
    if (!/^\d{4}$/.test(form.aadhaarLast4.trim())) {
      toast.error('Last 4 digits of Aadhaar must be exactly 4 digits'); return;
    }
    setLoading(true);
    try {
      const payload = { ...form };
      if (!payload.epicNumber.trim()) delete payload.epicNumber;
      await api.post('/admin/voters', payload);
      toast.success('Voter added successfully');
      onSuccess?.();
      onClose();
    } catch (err) {
      const msg = err.response?.data?.message || err.response?.data?.errors?.[0]?.msg;
      toast.error(msg || 'Failed to add voter');
    } finally {
      setLoading(false);
    }
  };

  const inputClass = "w-full bg-slate-900 border border-slate-600 rounded-lg px-3 py-2.5 text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent placeholder-slate-500 transition-all";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-end p-4"
      style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)' }}>
      <div className="bg-slate-800 border border-slate-700 rounded-2xl w-full max-w-sm h-full max-h-[90vh] overflow-y-auto animate-slide-in-right shadow-2xl">
        <div className="sticky top-0 bg-slate-800 border-b border-slate-700/50 px-5 py-4 flex items-center justify-between">
          <h3 className="font-bold text-white" style={{ fontFamily: 'Syne, sans-serif' }}>Add New Voter</h3>
          <button onClick={onClose} className="text-slate-500 hover:text-white transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {[
            { label: 'Voter ID *',                 key: 'voterId',      type: 'text',  placeholder: 'VOTER-016' },
            { label: 'Full Name *',                key: 'fullName',     type: 'text',  placeholder: 'Aarav Sharma' },
            { label: 'EPIC Number (Optional)',     key: 'epicNumber',   type: 'text',  placeholder: 'KA/01/172/100016' },
            { label: 'Email *',                    key: 'email',        type: 'email', placeholder: 'voter@example.com' },
            { label: 'Aadhaar Last 4 Digits *',    key: 'aadhaarLast4', type: 'text',  placeholder: '3941', maxLength: 4 },
          ].map(({ label, key, type, placeholder, maxLength }) => (
            <div key={key}>
              <label className="block text-sm font-semibold text-slate-300 mb-1.5">{label}</label>
              <input
                type={type}
                maxLength={maxLength}
                inputMode={key === 'aadhaarLast4' ? 'numeric' : undefined}
                value={form[key]}
                onChange={e => set(key, key === 'aadhaarLast4' ? e.target.value.replace(/\D/g, '').slice(0, 4) : e.target.value)}
                placeholder={placeholder}
                className={inputClass}
              />
            </div>
          ))}

          <div>
            <label className="block text-sm font-semibold text-slate-300 mb-1.5">Booth *</label>
            <select
              value={form.boothId}
              onChange={e => set('boothId', e.target.value)}
              className={inputClass}
            >
              <option value="">Select booth…</option>
              {availableBooths.map(b => (
                <option key={b._id || b.id} value={b._id || b.id}>
                  {b.boothId || b.id} — {b.location}
                </option>
              ))}
            </select>
          </div>

          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose}
              className="flex-1 border border-slate-600 text-slate-300 hover:bg-slate-700 py-2.5 rounded-xl text-sm font-semibold transition-colors">
              Cancel
            </button>
            <button type="submit" disabled={loading}
              className="flex-1 bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white py-2.5 rounded-xl text-sm font-bold transition-colors flex items-center justify-center gap-2">
              {loading ? <><LoadingSpinner size={15} /> Saving…</> : 'Add Voter'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
