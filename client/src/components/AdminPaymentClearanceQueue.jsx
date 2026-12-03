import React, { useState, useEffect, useCallback } from 'react';
import api, { getFileUrl } from '../api/client';
import { ENDPOINTS } from '../api/endpoints';
import { CheckCircle2, XCircle, ExternalLink, CreditCard, RefreshCw } from 'lucide-react';

export const AdminPaymentClearanceQueue = ({ onUpdated }) => {
  const [items, setItems] = useState([]);
  const [remarksMap, setRemarksMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [toast, setToast] = useState('');

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const fetchPending = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get(ENDPOINTS.QUALITY.INSPECTIONS);
      const list = (res?.inspections || []).filter(
        (i) => i.finalPaymentProof?.adminStatus && i.finalPaymentProof.adminStatus !== 'Pending Upload'
      );
      setItems(list);
    } catch (err) {
      console.error('Failed to load Admin payment clearance queue:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPending();
  }, [fetchPending]);

  const handleAction = async (inspectionId, action) => {
    try {
      setBusyId(inspectionId);
      const res = await api.post(ENDPOINTS.DELIVERY.ADMIN_PAYMENT_ACTION(inspectionId), {
        action,
        adminRemarks: remarksMap[inspectionId] || ''
      });
      showToast(res?.message || 'Payment clearance updated.');
      fetchPending();
      onUpdated?.();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update payment clearance.');
    } finally {
      setBusyId(null);
    }
  };

  if (loading && items.length === 0) return null;
  if (items.length === 0) return null;

  return (
    <div className="bg-white rounded-2xl border border-blue-200 shadow-xs p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-2.5">
          <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700">
            <CreditCard className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-black text-slate-900">
              Accountant Final Payment Screenshots → Admin Clearance
            </h2>
            <p className="text-xs text-slate-500">
              Verify client payment screenshot uploaded by Accountant before Delivery PDF can be dispatched.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={fetchPending}
          className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {toast && (
        <div className="flex items-center space-x-2 px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      <div className="space-y-3">
        {items.map((ins) => {
          const proof = ins.finalPaymentProof || {};
          const client = ins.enquiryId?.clientId || {};
          const isPending = proof.adminStatus === 'Pending Admin Clearance';

          return (
            <div key={ins._id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3 text-xs">
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md font-black bg-slate-900 text-white">{ins.projectTrackingId}</span>
                    <span className="px-2 py-0.5 rounded-md font-bold bg-purple-50 text-purple-700 border border-purple-200">{ins.qcNumber}</span>
                    <span className={`px-2 py-0.5 rounded-md font-bold border ${
                      proof.adminStatus === 'Approved'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : proof.adminStatus === 'Rejected'
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : 'bg-amber-50 text-amber-700 border-amber-200'
                    }`}>
                      {proof.adminStatus}
                    </span>
                  </div>
                  <p className="font-bold text-slate-900">
                    Client: {client.companyName || '—'} • Amount Collected: ₹{Number(proof.amountCollected || 0).toLocaleString('en-IN')} ({proof.paymentMode} • UTR: {proof.referenceNumber || '—'})
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Submitted by {proof.submittedBy} • Bank: {proof.bankName || '—'} • Storage: {proof.screenshotStorage || 'local'}
                  </p>
                </div>

                {proof.screenshotUrl && (
                  <a
                    href={getFileUrl(proof.screenshotUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-lg font-bold bg-white hover:bg-slate-100 text-blue-700 border border-blue-200 shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>View Payment Screenshot</span>
                  </a>
                )}
              </div>

              {isPending && (
                <div className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center gap-2">
                  <input
                    type="text"
                    value={remarksMap[ins._id] || ''}
                    onChange={(e) => setRemarksMap((prev) => ({ ...prev, [ins._id]: e.target.value }))}
                    placeholder="Admin clearance remarks..."
                    className="flex-1 px-3 py-1.5 bg-white border border-slate-300 rounded-lg"
                  />
                  <button
                    type="button"
                    disabled={busyId === ins._id}
                    onClick={() => handleAction(ins._id, 'APPROVE')}
                    className="inline-flex items-center space-x-1 px-3.5 py-1.5 rounded-lg font-bold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Approve Payment ✓</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyId === ins._id}
                    onClick={() => handleAction(ins._id, 'REJECT')}
                    className="inline-flex items-center space-x-1 px-3.5 py-1.5 rounded-lg font-bold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 cursor-pointer disabled:opacity-50"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Reject</span>
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
