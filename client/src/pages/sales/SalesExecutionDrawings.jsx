import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api, { getFileUrl } from '../../api/client';
import {
  CheckCircle2,
  ExternalLink,
  ChevronRight,
  Search,
  RefreshCw,
  FileCheck2,
  XCircle,
  Download,
  Package,
  Building2,
  Upload,
  Send,
  Trash2
} from 'lucide-react';

export const SalesExecutionDrawings = ({ viewMode = 'execution' }) => {
  const [drawings, setDrawings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [execTab, setExecTab] = useState('ALL');
  const [qcTab, setQcTab] = useState('ACTIVE');
  const [customerNotes, setCustomerNotes] = useState({});
  const [rejectRemarks, setRejectRemarks] = useState({});
  const [installRemarks, setInstallRemarks] = useState({});
  const [installChecked, setInstallChecked] = useState({});
  const [uploadingInstallId, setUploadingInstallId] = useState(null);
  const [sendingInstallId, setSendingInstallId] = useState(null);
  const [acceptingId, setAcceptingId] = useState(null);
  const [rejectingId, setRejectingId] = useState(null);
  const [toast, setToast] = useState('');

  const fetchDrawings = async () => {
    try {
      setLoading(true);
      const res = await api.get('/dashboard/sales');
      if (res.success) {
        setDrawings(res.approvedDrawingsForSales || []);
      }
    } catch (err) {
      console.error('Failed to load execution-approved drawings:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDrawings();
  }, []);

  const handleCustomerAccepted = async (wfId) => {
    try {
      setAcceptingId(wfId);
      const remarks = (customerNotes[wfId] || '').trim();
      const res = await api.post(`/project-workflows/${wfId}/sales-customer-accepted`, { remarks });
      if (res.success) {
        setToast(res.message || 'Customer acceptance recorded and moved to Execution Dept!');
        setTimeout(() => setToast(''), 4000);
        await fetchDrawings();
      }
    } catch (err) {
      alert(err.response?.data?.message || err.message || 'Failed to confirm customer acceptance.');
    } finally {
      setAcceptingId(null);
    }
  };

  const handleRejectDrawing = async (wfId) => {
    const remarks = (rejectRemarks[wfId] || '').trim();
    if (!remarks) {
      alert('Please enter a reason for rejecting this drawing.');
      return;
    }
    try {
      setRejectingId(wfId);
      const res = await api.post(`/project-workflows/${wfId}/sales-reject-drawing`, { remarks });
      if (res.success) {
        setToast(res.message || 'Drawing rejected and returned for revision.');
        setTimeout(() => setToast(''), 4000);
        await fetchDrawings();
      }
    } catch (err) {
      alert(err.response?.data?.message || err.message || 'Failed to reject drawing.');
    } finally {
      setRejectingId(null);
    }
  };

  const handleUploadInstallationPdf = async (wfId, file) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      alert('Please select a valid PDF file (.pdf).');
      return;
    }
    try {
      setUploadingInstallId(wfId);
      const formData = new FormData();
      formData.append('installationPdf', file);
      const res = await api.post(`/project-workflows/${wfId}/sales-upload-installation-pdf`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      if (res.success) {
        setToast(res.message || 'PDF uploaded! Click "Send PDF to Installation & Service" when ready.');
        setTimeout(() => setToast(''), 4000);
        await fetchDrawings();
      }
    } catch (err) {
      alert(err.response?.data?.message || err.message || 'Failed to upload PDF.');
    } finally {
      setUploadingInstallId(null);
    }
  };

  const handleSendToInstallation = async (wfId) => {
    try {
      setSendingInstallId(wfId);
      const remarks = installRemarks[wfId] || '';
      const res = await api.post(`/project-workflows/${wfId}/sales-send-installation`, { remarks });
      if (res.success) {
        setToast(res.message || 'Handover PDF sent to Installation & Service Module!');
        setTimeout(() => setToast(''), 4000);
        await fetchDrawings();
      }
    } catch (err) {
      alert(err.response?.data?.message || err.message || 'Failed to send to Installation & Service.');
      await fetchDrawings();
    } finally {
      setSendingInstallId(null);
    }
  };

  const handleRemoveInstallationPdf = async (wfId) => {
    try {
      setUploadingInstallId(wfId);
      const res = await api.delete(`/project-workflows/${wfId}/sales-installation-pdf`);
      if (res.success) {
        setInstallChecked((prev) => ({ ...prev, [wfId]: false }));
        setToast('Draft PDF removed. You can upload a new PDF now.');
        setTimeout(() => setToast(''), 4000);
        await fetchDrawings();
      }
    } catch (err) {
      alert(err.response?.data?.message || err.message || 'Failed to remove PDF.');
    } finally {
      setUploadingInstallId(null);
    }
  };

  const modeList = drawings.filter((wf) => {
    if (viewMode === 'qc') return Boolean(wf.qcDetails?.submittedToSalesAt);
    return Boolean(wf.drawingOADetails?.sentToSalesAt);
  });

  const activeModeList = modeList.filter((wf) => wf.overallStatus !== 'Completed');
  const completedModeList = modeList.filter((wf) => wf.overallStatus === 'Completed');

  const pendingCustCount = activeModeList.filter((wf) => !wf.drawingOADetails?.customerAcceptedAt).length;
  const acceptedCustCount = activeModeList.filter((wf) => Boolean(wf.drawingOADetails?.customerAcceptedAt)).length;
  const qcActiveCount = activeModeList.filter((wf) => !wf.salesInstallationHandover?.sentAt).length;
  const qcCompletedCount = modeList.filter((wf) => Boolean(wf.salesInstallationHandover?.sentAt) || wf.overallStatus === 'Completed').length;

  const filtered = modeList
    .filter((wf) => {
      if (viewMode === 'execution') {
        if (execTab === 'COMPLETED') return wf.overallStatus === 'Completed';
        if (wf.overallStatus === 'Completed') return false;
        if (execTab === 'PENDING') return !wf.drawingOADetails?.customerAcceptedAt;
        if (execTab === 'ACCEPTED') return Boolean(wf.drawingOADetails?.customerAcceptedAt);
        return true;
      }
      if (viewMode === 'qc') {
        const isDone = Boolean(wf.salesInstallationHandover?.sentAt) || wf.overallStatus === 'Completed';
        return qcTab === 'COMPLETED' ? isDone : !isDone;
      }
      return true;
    })
    .filter((wf) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    const jobId = (wf.jobId || wf.enquiryId?.jobId || '').toLowerCase();
    const prj = (wf.projectTrackingId || '').toLowerCase();
    const title = (wf.enquiryId?.project?.projectName || '').toLowerCase();
    const file = (wf.drawingOADetails?.drawingPdfName || '').toLowerCase();
    return jobId.includes(q) || prj.includes(q) || title.includes(q) || file.includes(q);
  });

  return (
    <div className="space-y-6 pb-16">
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <span className={`px-2.5 py-0.5 rounded-md text-white text-[11px] font-black uppercase tracking-wider ${
              viewMode === 'qc' ? 'bg-teal-600' : 'bg-indigo-600'
            }`}>
              {viewMode === 'qc' ? 'From: Quality & Testing (QC) Dept' : 'From: Execution Dept'}
            </span>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              {viewMode === 'qc' ? 'QC Passed & Ready Projects' : 'Execution-Approved Drawings'}
            </h1>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {viewMode === 'qc'
              ? 'Projects that completed Quality & Testing and were submitted by QC Department to Sales Team.'
              : 'Final electrical drawings verified & approved by Execution Department and forwarded to Sales Team.'}
          </p>
        </div>

        <button
          type="button"
          onClick={fetchDrawings}
          className="inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      <div className="bg-white p-3 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative w-full sm:max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Job ID (SP-JOB-...), PRJ ID, Project Name, or File..."
            className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        {viewMode === 'execution' ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setExecTab('ALL')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                execTab === 'ALL' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Active ({activeModeList.length})
            </button>
            <button
              type="button"
              onClick={() => setExecTab('PENDING')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                execTab === 'PENDING' ? 'bg-amber-600 text-white' : 'bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-200'
              }`}
            >
              1. Pending Customer ({pendingCustCount})
            </button>
            <button
              type="button"
              onClick={() => setExecTab('ACCEPTED')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                execTab === 'ACCEPTED' ? 'bg-emerald-600 text-white' : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200'
              }`}
            >
              2. Customer Accepted ({acceptedCustCount})
            </button>
            <button
              type="button"
              onClick={() => setExecTab('COMPLETED')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                execTab === 'COMPLETED' ? 'bg-slate-700 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200'
              }`}
            >
              3. Completed ({completedModeList.length})
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setQcTab('ACTIVE')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                qcTab === 'ACTIVE' ? 'bg-teal-600 text-white' : 'bg-teal-50 text-teal-800 hover:bg-teal-100 border border-teal-200'
              }`}
            >
              Pending Handover ({qcActiveCount})
            </button>
            <button
              type="button"
              onClick={() => setQcTab('COMPLETED')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                qcTab === 'COMPLETED' ? 'bg-slate-700 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200'
              }`}
            >
              Completed ({qcCompletedCount})
            </button>
          </div>
        )}
      </div>

      {toast && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold flex items-center space-x-2">
          <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {loading ? (
        <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center text-slate-400 text-xs">
          Loading Execution-approved drawings...
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center space-y-2">
          <FileCheck2 className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-700">No Execution-approved drawings yet.</p>
          <p className="text-xs text-slate-500">
            Drawings verified and forwarded by Execution Department will appear here automatically.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((wf) => {
            const draw = wf.drawingOADetails || {};
            const jobId = wf.jobId || wf.enquiryId?.jobId || '';
            return (
              <div
                key={wf._id}
                className="bg-white p-5 rounded-2xl border border-emerald-200 shadow-xs flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {jobId && (
                      <span className="px-2.5 py-0.5 rounded-md bg-indigo-600 text-white font-mono font-black text-xs">
                        {jobId}
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 font-mono font-bold text-xs text-slate-700">
                      {wf.projectTrackingId}
                    </span>
                    <span className="inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-bold">
                      <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                      <span>Verified &amp; Approved</span>
                    </span>
                    {wf.overallStatus === 'Completed' && (
                      <span className="inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[11px] font-black">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Project Fully Completed (100%)</span>
                      </span>
                    )}
                  </div>

                  <h3 className="text-base font-black text-slate-900">
                    {wf.enquiryId?.project?.projectName || 'Switchgear Project'}
                  </h3>

                  {/* Client, PO & Project Context */}
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1.5">
                    {wf.enquiryId?.clientId?.companyName && (
                      <div className="flex items-center space-x-1.5 font-bold text-slate-800">
                        <Building2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                        <span>{wf.enquiryId.clientId.companyName}</span>
                        {wf.enquiryId.clientId.customerType && (
                          <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-bold">
                            {wf.enquiryId.clientId.customerType}
                          </span>
                        )}
                      </div>
                    )}
                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-600">
                      {wf.enquiryId?.ern && <span>ERN: <strong className="font-mono text-slate-800">{wf.enquiryId.ern}</strong></span>}
                      {wf.orderNumber && <span>Order: <strong className="font-mono text-slate-800">{wf.orderNumber}</strong></span>}
                      {wf.customerPONumber && <span>Customer PO: <strong className="font-mono text-slate-800">{wf.customerPONumber}</strong></span>}
                      {wf.enquiryId?.project?.segment && (
                        <span>Segment: <strong>{wf.enquiryId.project.segment}</strong></span>
                      )}
                    </div>
                  </div>

                  {/* Ordered Switchgear Panels for Purchase & Customer Confirmation */}
                  {(() => {
                    const panels = (wf.salesOrderProducts && wf.salesOrderProducts.length > 0)
                      ? wf.salesOrderProducts
                      : (wf.enquiryId?.products || []);
                    if (panels.length === 0) return null;
                    return (
                      <div className="space-y-1.5">
                        <div className="flex items-center space-x-1.5 text-[11px] font-black text-slate-700 uppercase tracking-wider">
                          <Package className="w-3.5 h-3.5 text-indigo-600" />
                          <span>Project Panels ({panels.length})</span>
                        </div>
                        <div className="space-y-1">
                          {panels.map((p, idx) => (
                            <div key={idx} className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] flex flex-wrap items-center justify-between gap-2">
                              <span className="font-bold text-slate-800">
                                #{idx + 1} {p.productName} • {p.voltageRating || p.kilovolt || '11 kV'} / {p.currentRating || p.ampere || '630 A'} / {p.breakingCapacity || p.kiloampere || '26.3 kA'}
                              </span>
                              <span className="font-mono font-bold text-slate-700">Qty: {p.quantity || 1}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })()}

                  <div className="text-xs text-slate-600 space-y-0.5">
                    <p>
                      Drawing File: <strong>{draw.drawingPdfName || 'Drawing.pdf'}</strong>
                    </p>
                    <p>
                      {draw.adminVerifiedByName && (
                        <span>Approved by: <strong>{draw.adminVerifiedByName}</strong> • </span>
                      )}
                      {draw.sentToSalesByName && (
                        <span>Forwarded by: <strong>{draw.sentToSalesByName}</strong></span>
                      )}
                    </p>
                    {draw.sentToSalesAt && (
                      <p className="text-[11px] text-slate-400">
                        Sent on {new Date(draw.sentToSalesAt).toLocaleString('en-IN')}
                      </p>
                    )}
                  </div>

                  {draw.adminVerificationRemarks && (
                    <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-900 italic">
                      "{draw.adminVerificationRemarks}"
                    </div>
                  )}
                </div>

                <div className="space-y-2.5 pt-2 border-t border-slate-100">
                  <div className="flex flex-wrap items-center gap-2">
                    {draw.drawingPdfUrl && (
                      <>
                        <a
                          href={getFileUrl(draw.drawingPdfUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>View Approved Drawing PDF</span>
                        </a>
                        <a
                          href={getFileUrl(draw.drawingPdfUrl)}
                          download={draw.drawingPdfName || 'Drawing.pdf'}
                          className="inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download PDF</span>
                        </a>
                      </>
                    )}
                    <Link
                      to={`/projects/tracking/${wf.projectTrackingId}`}
                      className="inline-flex items-center space-x-1 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
                    >
                      <span>Track Timeline</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>

                  {viewMode === 'qc' && wf.qcDetails?.submittedToSalesAt && (() => {
                    const inst = wf.salesInstallationHandover || {};
                    const isSentToInst = Boolean(inst.sentAt);
                    return (
                      <div className="space-y-3">
                        <div className="p-3 rounded-xl bg-teal-50 border border-teal-200 text-xs text-teal-900 space-y-1">
                          <div className="font-black text-teal-800 flex items-center space-x-1.5">
                            <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
                            <span>QC Completed &amp; Submitted to Sales ({wf.qcDetails.submittedToSalesByName || 'QC Dept'})</span>
                          </div>
                          {wf.qcDetails.remarks && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span>QC Remarks:</span>
                              <span className="px-2 py-0.5 rounded-md bg-amber-200 text-slate-950 font-black border border-amber-400">
                                {wf.qcDetails.remarks}
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="p-3.5 rounded-xl bg-violet-50/60 border border-violet-200 space-y-2.5 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-black text-violet-900">
                              Send Handover PDF to Installation &amp; Service
                            </span>
                            {inst.pdfName && (
                              <span className="text-[11px] font-semibold text-slate-600 truncate max-w-[220px]">
                                {inst.pdfName}
                              </span>
                            )}
                          </div>

                          {isSentToInst ? (
                            <div className="p-2.5 rounded-lg bg-white border border-violet-300 flex flex-wrap items-center justify-between gap-2">
                              <span className="font-black text-emerald-700 flex items-center space-x-1.5">
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                <span>Sent to Installation &amp; Service ({inst.sentByName || 'Sales'})</span>
                              </span>
                              {inst.pdfUrl && (
                                <a
                                  href={getFileUrl(inst.pdfUrl)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-[11px] font-bold"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                  <span>View Sent PDF</span>
                                </a>
                              )}
                            </div>
                          ) : (
                            <div className="space-y-2">
                              <div className="flex flex-wrap items-center gap-2">
                                {inst.pdfUrl && (
                                  <>
                                    <a
                                      href={getFileUrl(inst.pdfUrl)}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs font-bold"
                                    >
                                      <ExternalLink className="w-3.5 h-3.5" />
                                      <span>View Uploaded PDF</span>
                                    </a>
                                    <button
                                      type="button"
                                      disabled={uploadingInstallId === wf._id}
                                      onClick={() => handleRemoveInstallationPdf(wf._id)}
                                      className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold cursor-pointer disabled:opacity-50"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                      <span>Remove PDF</span>
                                    </button>
                                  </>
                                )}
                                <label className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold cursor-pointer">
                                  <Upload className="w-3.5 h-3.5" />
                                  <span>
                                    {uploadingInstallId === wf._id
                                      ? 'Uploading...'
                                      : inst.pdfUrl
                                      ? 'Re-upload PDF'
                                      : 'Upload PDF'}
                                  </span>
                                  <input
                                    type="file"
                                    accept=".pdf,application/pdf"
                                    className="hidden"
                                    disabled={uploadingInstallId === wf._id}
                                    onChange={(e) => {
                                      const file = e.target.files?.[0];
                                      if (file) handleUploadInstallationPdf(wf._id, file);
                                      e.target.value = '';
                                    }}
                                  />
                                </label>
                              </div>

                              <div className="space-y-2.5 pt-1">
                                <div className="flex flex-col gap-2">
                                  <input
                                    type="text"
                                    value={installRemarks[wf._id] || ''}
                                    onChange={(e) => setInstallRemarks((prev) => ({ ...prev, [wf._id]: e.target.value }))}
                                    placeholder="Notes for Installation & Service (optional)..."
                                    className="w-full px-3 py-1.5 text-xs bg-white border border-violet-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-violet-500"
                                  />
                                  <button
                                    type="button"
                                    disabled={!inst.pdfUrl || sendingInstallId === wf._id}
                                    onClick={() => handleSendToInstallation(wf._id)}
                                    title={!inst.pdfUrl ? 'Please upload a PDF first' : 'Submit PDF to Installation & Service'}
                                    className="w-full inline-flex items-center justify-center space-x-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shadow-xs"
                                  >
                                    <Send className="w-3.5 h-3.5" />
                                    <span>{sendingInstallId === wf._id ? 'Submitting...' : 'Submit to Installation & Service →'}</span>
                                  </button>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })()}

                  {viewMode === 'execution' && (draw.customerAcceptedAt ? (
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 space-y-1">
                      <div className="font-black text-emerald-800 flex items-center space-x-1.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>Customer Accepted &amp; Moved to Execution Dept</span>
                      </div>
                      {draw.customerAcceptanceNotes && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span>Customer Notes:</span>
                          <span className="px-2 py-0.5 rounded-md bg-amber-200 text-slate-950 font-black border border-amber-400">
                            {draw.customerAcceptanceNotes}
                          </span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
                        <input
                          type="text"
                          value={customerNotes[wf._id] || ''}
                          onChange={(e) => setCustomerNotes((prev) => ({ ...prev, [wf._id]: e.target.value }))}
                          placeholder="Customer acceptance notes (e.g., Client approved GA & SLD)..."
                          className="flex-1 min-w-0 px-3 py-2 text-xs bg-emerald-50/40 border border-emerald-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                        />
                        <button
                          type="button"
                          disabled={acceptingId === wf._id}
                          onClick={() => handleCustomerAccepted(wf._id)}
                          className="inline-flex items-center justify-center space-x-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50 shrink-0"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{acceptingId === wf._id ? 'Moving...' : 'Customer Accepted & Move to Execution →'}</span>
                        </button>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
                        <input
                          type="text"
                          value={rejectRemarks[wf._id] || ''}
                          onChange={(e) => setRejectRemarks((prev) => ({ ...prev, [wf._id]: e.target.value }))}
                          placeholder="Reason for rejecting drawing (e.g., client revision notes)..."
                          className="flex-1 min-w-0 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-rose-500"
                        />
                        <button
                          type="button"
                          disabled={rejectingId === wf._id}
                          onClick={() => handleRejectDrawing(wf._id)}
                          className="inline-flex items-center justify-center space-x-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50 shrink-0"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>{rejectingId === wf._id ? 'Rejecting...' : 'Reject Drawing'}</span>
                        </button>
                      </div>
                    </>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
