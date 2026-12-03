import React, { useState, useEffect, useCallback } from 'react';
import api, { getFileUrl } from '../api/client';
import { ENDPOINTS } from '../api/endpoints';
import {
  FileText,
  Upload,
  CheckCircle2,
  XCircle,
  Send,
  ExternalLink,
  AlertTriangle,
  Factory,
  RefreshCw
} from 'lucide-react';

const AUDIT_STATUS_BADGE = {
  'Pending Upload': 'bg-slate-100 text-slate-700 border-slate-200',
  'Sent to Accountant': 'bg-amber-50 text-amber-700 border-amber-200',
  'Accepted by Accountant': 'bg-blue-50 text-blue-700 border-blue-200',
  'Rejected by Accountant': 'bg-rose-50 text-rose-700 border-rose-200',
  'Dispatched to Manufacturing': 'bg-emerald-50 text-emerald-700 border-emerald-200'
};

export const StockAuditPdfQueue = ({ mode = 'STOCK_ADMIN' }) => {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploadingId, setUploadingId] = useState(null);
  const [actionId, setActionId] = useState(null);
  const [remarksMap, setRemarksMap] = useState({});
  const [toast, setToast] = useState('');

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const fetchProjects = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get(ENDPOINTS.MANUFACTURING.STOCK_AUDIT_PROJECTS);
      setProjects(res?.projects || res?.data?.projects || []);
    } catch (err) {
      console.error('Failed to load stock audit projects:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProjects();
  }, [fetchProjects]);

  const handleUploadPdf = async (workflowId, file) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      alert('Please select a valid PDF file (.pdf).');
      return;
    }
    try {
      setUploadingId(workflowId);
      const formData = new FormData();
      formData.append('stockAuditPdf', file);
      await api.post(ENDPOINTS.MANUFACTURING.UPLOAD_STOCK_PDF(workflowId), formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      showToast('Stock Audit PDF uploaded and sent to Accountant.');
      fetchProjects();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to upload Stock Audit PDF.');
    } finally {
      setUploadingId(null);
    }
  };

  const handleAccountantAction = async (workflowId, action) => {
    try {
      setActionId(workflowId);
      const remarks = remarksMap[workflowId] || '';
      const res = await api.post(ENDPOINTS.MANUFACTURING.ACCOUNTANT_PDF_ACTION(workflowId), {
        action,
        remarks
      });
      showToast(res?.message || res?.data?.message || 'Action completed.');
      fetchProjects();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to process Accountant action.');
    } finally {
      setActionId(null);
    }
  };

  // For Accountant mode, prioritize projects that have an uploaded PDF
  const visibleProjects =
    mode === 'ACCOUNTANT'
      ? projects.filter((p) => p.stockAuditDetails?.stockAuditPdfUrl)
      : projects;

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600 shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-black text-slate-900">
              {mode === 'STOCK_ADMIN'
                ? 'Stock Audit PDF Desk (Send to Accountant)'
                : 'Stock Admin PDFs → Accept & Dispatch to Manufacturing'}
            </h2>
            <p className="text-xs text-slate-500">
              {mode === 'STOCK_ADMIN'
                ? 'Upload what stock we have & what to buy as final PDF before moving to Accountant (customer details hidden).'
                : 'Review Stock Admin PDFs, accept them, and dispatch directly to the Manufacturing & Production team.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={fetchProjects}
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

      {loading && visibleProjects.length === 0 ? (
        <div className="py-6 text-center text-xs font-semibold text-slate-500">
          Loading projects...
        </div>
      ) : visibleProjects.length === 0 ? (
        <div className="py-6 text-center text-xs font-semibold text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">
          {mode === 'ACCOUNTANT'
            ? 'No Stock Audit PDFs have been submitted by Stock Admin yet.'
            : 'No active project workflows found.'}
        </div>
      ) : (
        <div className="space-y-3">
          {visibleProjects.map((wf) => {
            const audit = wf.stockAuditDetails || {};
            const status = audit.stockAuditStatus || 'Pending Upload';
            const projectTitle = wf.enquiryId?.project?.projectName || wf.enquiryId?.project?.title || 'Switchgear Project';
            const panelInfo = wf.enquiryId?.products?.[0]?.productName || '';
            const mfgJob = audit.manufacturingJobId;

            return (
              <div
                key={wf._id}
                className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-3"
              >
                <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-lg text-xs font-black bg-slate-900 text-white">
                      {wf.projectTrackingId}
                    </span>
                    <span className={`px-2.5 py-0.5 rounded-lg text-xs font-bold border ${AUDIT_STATUS_BADGE[status] || 'bg-slate-100 text-slate-700'}`}>
                      {status}
                    </span>
                    {mfgJob?.jobNumber && (
                      <span className="inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-lg text-xs font-bold bg-orange-50 text-orange-700 border border-orange-200">
                        <Factory className="w-3 h-3" />
                        <span>{mfgJob.jobNumber} ({mfgJob.status})</span>
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-bold text-slate-900">
                    {projectTitle} {panelInfo ? `• ${panelInfo}` : ''}
                  </p>
                  {audit.stockAuditPdfName ? (
                    <p className="text-[11px] text-slate-600">
                      PDF: <strong>{audit.stockAuditPdfName}</strong>
                      {audit.stockAuditUploadedByName && ` • Uploaded by ${audit.stockAuditUploadedByName}`}
                    </p>
                  ) : (
                    <p className="text-[11px] text-amber-700 font-semibold flex items-center space-x-1">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>PDF required before moving next to Accountant</span>
                    </p>
                  )}
                  {audit.accountantRemarks && (
                    <p className="text-[11px] text-slate-500">
                      Accountant Note: <em>{audit.accountantRemarks}</em>
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {wf.drawingOADetails?.drawingPdfUrl && (
                    <a
                      href={getFileUrl(wf.drawingOADetails.drawingPdfUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Drawing PDF</span>
                    </a>
                  )}
                  {audit.stockAuditPdfUrl && (
                    <a
                      href={getFileUrl(audit.stockAuditPdfUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-white hover:bg-slate-100 text-slate-700 border border-slate-300"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>View Stock PDF</span>
                    </a>
                  )}

                  {mode === 'STOCK_ADMIN' && (status === 'Pending Upload' || status === 'Rejected by Accountant') && (
                    <label className="inline-flex items-center space-x-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>
                        {uploadingId === wf._id
                          ? 'Uploading...'
                          : status === 'Rejected by Accountant'
                          ? 'Re-upload PDF & Send'
                          : 'Upload PDF & Send to Accountant'}
                      </span>
                      <input
                        type="file"
                        accept=".pdf,application/pdf"
                        className="hidden"
                        disabled={uploadingId === wf._id}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleUploadPdf(wf._id, file);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  )}

                  {mode === 'STOCK_ADMIN' && status !== 'Pending Upload' && status !== 'Rejected by Accountant' && (
                    <span className="inline-flex items-center space-x-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-not-allowed">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{status === 'Dispatched to Manufacturing' ? 'Dispatched to Manufacturing' : 'Submitted to Accountant'}</span>
                    </span>
                  )}
                </div>
                </div>

                  {mode === 'ACCOUNTANT' && status !== 'Dispatched to Manufacturing' && (
                    <div className="pt-3 border-t border-slate-200/80 flex flex-col sm:flex-row sm:items-center gap-2">
                      <input
                        type="text"
                        value={remarksMap[wf._id] || ''}
                        onChange={(e) =>
                          setRemarksMap((prev) => ({ ...prev, [wf._id]: e.target.value }))
                        }
                        placeholder="Remarks (optional)..."
                        className="flex-1 px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500"
                      />
                      <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={actionId === wf._id}
                        onClick={() => handleAccountantAction(wf._id, 'ACCEPT')}
                        className="inline-flex items-center space-x-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer disabled:opacity-50"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Accept & Send to Manufacturing</span>
                      </button>
                      <button
                        type="button"
                        disabled={actionId === wf._id}
                        onClick={() => handleAccountantAction(wf._id, 'REJECT')}
                        className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-lg text-xs font-bold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 cursor-pointer disabled:opacity-50"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Reject</span>
                      </button>
                      </div>
                    </div>
                  )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
