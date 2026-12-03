import React, { useState, useEffect, useCallback } from 'react';
import api, { getFileUrl } from '../api/client';
import { ENDPOINTS } from '../api/endpoints';
import {
  ShieldCheck,
  Send,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  Truck,
  Upload,
  Clock,
  AlertTriangle,
  FileText
} from 'lucide-react';

export const AccountantDispatchClearance = () => {
  const [inspections, setInspections] = useState([]);
  const [dispatchesMap, setDispatchesMap] = useState({});
  const [paymentForms, setPaymentForms] = useState({});
  const [screenshotFiles, setScreenshotFiles] = useState({});
  const [deliveryPdfs, setDeliveryPdfs] = useState({});
  const [messages, setMessages] = useState({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [toast, setToast] = useState('');

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4500);
  };

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const [qcRes, delRes] = await Promise.all([
        api.get(ENDPOINTS.QUALITY.INSPECTIONS),
        api.get(ENDPOINTS.DELIVERY.DISPATCHES)
      ]);
      const qcList = (qcRes?.inspections || []).filter(
        (i) => i.status === 'Sent to Accountant' || i.status === 'QC Passed & Released'
      );
      setInspections(qcList);

      const pf = {};
      qcList.forEach((ins) => {
        const existing = ins.finalPaymentProof || {};
        pf[ins._id] = {
          amountCollected: existing.amountCollected || '',
          paymentMode: existing.paymentMode || 'RTGS',
          referenceNumber: existing.referenceNumber || '',
          bankName: existing.bankName || '',
          remarks: existing.remarks || ''
        };
      });
      setPaymentForms(pf);

      const map = {};
      (delRes?.dispatches || []).forEach((d) => {
        map[String(d.qualityInspectionId?._id || d.qualityInspectionId)] = d;
      });
      setDispatchesMap(map);
    } catch (err) {
      console.error('Failed to load QC clearances:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleSubmitPaymentToAdmin = async (e, inspectionId) => {
    e.preventDefault();
    const file = screenshotFiles[inspectionId];
    if (!file) {
      alert('Please attach the client payment screenshot image before sending to Admin.');
      return;
    }
    const form = paymentForms[inspectionId] || {};
    try {
      setBusyId(`pay-${inspectionId}`);
      const formData = new FormData();
      formData.append('screenshot', file);
      formData.append('amountCollected', form.amountCollected || 0);
      formData.append('paymentMode', form.paymentMode || 'RTGS');
      formData.append('referenceNumber', form.referenceNumber || '');
      formData.append('bankName', form.bankName || '');
      formData.append('remarks', form.remarks || '');

      const res = await api.post(ENDPOINTS.DELIVERY.ACCOUNTANT_PAYMENT_SUBMIT(inspectionId), formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      showToast(res?.message || 'Payment screenshot sent to Admin for clearance.');
      setScreenshotFiles((prev) => ({ ...prev, [inspectionId]: null }));
      fetchData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to upload payment screenshot.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDispatch = async (inspectionId) => {
    if (!deliveryPdfs[inspectionId]) {
      alert('Please upload the Client Address & Product PDF before sending to Delivery.');
      return;
    }
    try {
      setBusyId(`del-${inspectionId}`);
      const formData = new FormData();
      formData.append('accountantMessage', messages[inspectionId] || '');
      formData.append('deliveryPdf', deliveryPdfs[inspectionId]);

      const res = await api.post(ENDPOINTS.DELIVERY.ACCOUNTANT_DISPATCH(inspectionId), formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      showToast(res?.message || 'Client Address & Product PDF sent to 08. Dispatch & Delivery!');
      fetchData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to dispatch to Delivery.');
    } finally {
      setBusyId(null);
    }
  };

  if (loading && inspections.length === 0) return null;
  if (inspections.length === 0) return null;

  return (
    <div className="bg-white rounded-2xl border border-purple-200 shadow-xs p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-purple-50 border border-purple-200 flex items-center justify-center text-purple-600 shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-black text-slate-900">
              QC Completed → Client Payment Verification, Admin Clearance &amp; Delivery PDF
            </h2>
            <p className="text-xs text-slate-500">
              Step 1: Verify client payment &amp; upload payment screenshot to Admin. Step 2: After Admin approves, prepare &amp; send Client Address + Product PDF to Dispatch &amp; Delivery.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={fetchData}
          className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {toast && (
        <div className="flex items-center space-x-2 px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      <div className="space-y-4">
        {inspections.map((ins) => {
          const dispatch = dispatchesMap[String(ins._id)];
          const proof = ins.finalPaymentProof || {};
          const adminStatus = proof.adminStatus || 'Pending Upload';
          const pf = paymentForms[ins._id] || {};
          const projectTitle = ins.enquiryId?.project?.projectName || ins.enquiryId?.project?.title || 'Switchgear Project';
          const client = ins.enquiryId?.clientId || {};

          return (
            <div key={ins._id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-3">
              {/* Top Info */}
              <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-lg text-xs font-black bg-slate-900 text-white">
                      {ins.qcNumber}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-lg text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200">
                      {ins.projectTrackingId}
                    </span>
                    <span className={`px-2.5 py-0.5 rounded-lg text-xs font-bold border ${
                      dispatch
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : adminStatus === 'Approved'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : adminStatus === 'Pending Admin Clearance'
                        ? 'bg-amber-50 text-amber-700 border-amber-200'
                        : adminStatus === 'Rejected'
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : 'bg-purple-50 text-purple-700 border-purple-200'
                    }`}>
                      {dispatch ? `Dispatched (${dispatch.dispatchNumber})` : `Admin Payment: ${adminStatus}`}
                    </span>
                  </div>
                  <p className="text-xs font-bold text-slate-900">
                    {projectTitle} • Client: <span className="text-blue-700">{client.companyName || '—'}</span>
                    {client.mobile && ` (${client.mobile})`}
                  </p>
                  {client.siteAddress && (
                    <p className="text-[11px] text-slate-600">
                      Delivery Address: <strong>{typeof client.siteAddress === 'string' ? client.siteAddress : [client.siteAddress.street, client.siteAddress.city, client.siteAddress.state].filter(Boolean).join(', ')}</strong>
                    </p>
                  )}
                  <p className="text-[11px] text-slate-600">
                    QC Completed Message: <strong>&ldquo;{ins.releaseRemarks}&rdquo;</strong> • by {ins.releasedBy}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2 shrink-0">
                  {proof.screenshotUrl && (
                    <a
                      href={getFileUrl(proof.screenshotUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-white hover:bg-slate-100 text-slate-700 border border-slate-300"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Payment Screenshot</span>
                    </a>
                  )}
                  {dispatch?.deliveryPdfUrl && (
                    <a
                      href={getFileUrl(dispatch.deliveryPdfUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-white hover:bg-slate-100 text-blue-700 border border-blue-200"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>View Delivery PDF</span>
                    </a>
                  )}
                </div>
              </div>

              {/* STEP 1: Upload Payment Screenshot & Details to Admin */}
              {!dispatch && (adminStatus === 'Pending Upload' || adminStatus === 'Rejected') && (
                <form
                  onSubmit={(e) => handleSubmitPaymentToAdmin(e, ins._id)}
                  className="pt-3 border-t border-slate-200 space-y-2.5"
                >
                  {adminStatus === 'Rejected' && proof.adminRemarks && (
                    <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700 flex items-center space-x-1.5">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>Admin Rejected: {proof.adminRemarks}</span>
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 text-xs">
                    <input
                      type="number"
                      required
                      min="1"
                      value={pf.amountCollected || ''}
                      onChange={(e) =>
                        setPaymentForms((prev) => ({
                          ...prev,
                          [ins._id]: { ...pf, amountCollected: e.target.value }
                        }))
                      }
                      placeholder="Amount (₹) *"
                      className="px-3 py-2 bg-white border border-slate-300 rounded-lg font-bold"
                    />
                    <select
                      value={pf.paymentMode || 'RTGS'}
                      onChange={(e) =>
                        setPaymentForms((prev) => ({
                          ...prev,
                          [ins._id]: { ...pf, paymentMode: e.target.value }
                        }))
                      }
                      className="px-3 py-2 bg-white border border-slate-300 rounded-lg font-bold"
                    >
                      <option value="RTGS">RTGS</option>
                      <option value="NEFT">NEFT</option>
                      <option value="IMPS">IMPS</option>
                      <option value="UPI">UPI</option>
                      <option value="Cheque">Cheque</option>
                    </select>
                    <input
                      type="text"
                      required
                      value={pf.referenceNumber || ''}
                      onChange={(e) =>
                        setPaymentForms((prev) => ({
                          ...prev,
                          [ins._id]: { ...pf, referenceNumber: e.target.value }
                        }))
                      }
                      placeholder="UTR / Reference No *"
                      className="px-3 py-2 bg-white border border-slate-300 rounded-lg"
                    />
                    <input
                      type="text"
                      value={pf.bankName || ''}
                      onChange={(e) =>
                        setPaymentForms((prev) => ({
                          ...prev,
                          [ins._id]: { ...pf, bankName: e.target.value }
                        }))
                      }
                      placeholder="Bank Name..."
                      className="px-3 py-2 bg-white border border-slate-300 rounded-lg"
                    />
                    <input
                      type="text"
                      value={pf.remarks || ''}
                      onChange={(e) =>
                        setPaymentForms((prev) => ({
                          ...prev,
                          [ins._id]: { ...pf, remarks: e.target.value }
                        }))
                      }
                      placeholder="Payment remarks..."
                      className="px-3 py-2 bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <label className="inline-flex items-center space-x-2 px-3 py-2 rounded-lg text-xs font-bold bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 cursor-pointer">
                      <Upload className="w-3.5 h-3.5 text-blue-600" />
                      <span>
                        {screenshotFiles[ins._id]
                          ? `Screenshot: ${screenshotFiles[ins._id].name}`
                          : 'Attach Payment Screenshot (Image) *'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) setScreenshotFiles((prev) => ({ ...prev, [ins._id]: f }));
                        }}
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={busyId === `pay-${ins._id}`}
                      className="inline-flex items-center justify-center space-x-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{busyId === `pay-${ins._id}` ? 'Uploading to Cloudinary...' : 'Send Payment Screenshot to Admin →'}</span>
                    </button>
                  </div>
                </form>
              )}

              {/* Waiting for Admin Clearance */}
              {!dispatch && adminStatus === 'Pending Admin Clearance' && (
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs font-bold text-amber-800 flex items-center space-x-2">
                  <Clock className="w-4 h-4 shrink-0" />
                  <span>
                    Payment screenshot (₹{Number(proof.amountCollected || 0).toLocaleString('en-IN')} • {proof.paymentMode} • {proof.referenceNumber}) sent to Admin. Waiting for Admin approval before Dispatch PDF can be sent.
                  </span>
                </div>
              )}

              {/* STEP 2: Upload Client Address + Product PDF & Confirm Delivery */}
              {!dispatch && (
                <div className={`pt-3 border-t p-3 rounded-xl space-y-2.5 ${adminStatus === 'Approved' ? 'border-emerald-200 bg-emerald-50/50' : 'border-slate-200 bg-white/70'}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className={`text-xs font-bold ${adminStatus === 'Approved' ? 'text-emerald-800' : 'text-slate-700'}`}>
                      {adminStatus === 'Approved'
                        ? `✓ Payment Approved by Admin (${proof.adminReviewedBy}) — Upload Client Address PDF & Confirm to Delivery:`
                        : 'Step 2: Upload Client Address & Product PDF & Confirm to Delivery (Unlocks after Admin approves payment)'}
                    </div>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <label className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-lg text-xs font-bold bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 cursor-pointer shrink-0">
                      <FileText className="w-3.5 h-3.5 text-purple-600" />
                      <span>
                        {deliveryPdfs[ins._id]
                          ? `PDF: ${deliveryPdfs[ins._id].name}`
                          : 'Upload Client Address PDF (.pdf) *'}
                      </span>
                      <input
                        type="file"
                        accept=".pdf,application/pdf"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) setDeliveryPdfs((prev) => ({ ...prev, [ins._id]: f }));
                        }}
                      />
                    </label>
                    <input
                      type="text"
                      value={messages[ins._id] || ''}
                      onChange={(e) => setMessages((prev) => ({ ...prev, [ins._id]: e.target.value }))}
                      placeholder="Approval message to Delivery team..."
                      className="flex-1 px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-500"
                    />
                    <button
                      type="button"
                      disabled={busyId === `del-${ins._id}` || adminStatus !== 'Approved'}
                      onClick={() => handleDispatch(ins._id)}
                      className="inline-flex items-center justify-center space-x-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      title={adminStatus !== 'Approved' ? 'Admin must approve the payment screenshot first' : 'Confirm & Send to Delivery'}
                    >
                      <Truck className="w-3.5 h-3.5" />
                      <span>{busyId === `del-${ins._id}` ? 'Sending...' : 'Confirm & Send to Delivery →'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
