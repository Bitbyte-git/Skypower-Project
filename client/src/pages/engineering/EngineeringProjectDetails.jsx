import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import api, { getFileUrl } from '../../api/client';
import { ENDPOINTS } from '../../api/endpoints';
import {
  ArrowLeft,
  RefreshCw,
  FileText,
  Upload,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Compass,
  Clock,
  Send,
  Cpu,
  MapPin,
  Package,
  Trash2
} from 'lucide-react';

export const EngineeringProjectDetails = () => {
  const { id } = useParams();

  const [project, setProject] = useState(null);
  const [workflow, setWorkflow] = useState(null);
  const [enquiry, setEnquiry] = useState(null);
  const [purchaseOrder, setPurchaseOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [submittingToExecution, setSubmittingToExecution] = useState(false);
  const [toast, setToast] = useState('');

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const fetchProjectDetails = async () => {
    try {
      setLoading(true);
      setError('');
      const res = await api.get(`/engineering/projects/${id}`);
      if (res.success) {
        setProject(res.project);
        setEnquiry(res.enquiry || res.workflow?.enquiryId || null);
        setPurchaseOrder(res.purchaseOrder || null);
        if (res.workflow) {
          setWorkflow(res.workflow);
        } else {
          const targetEnquiryId = res.project.enquiryId?._id || res.project.enquiryId || res.project.salesOrderId?.enquiryId;
          const wfRes = await api.get('/project-workflows');
          const list = wfRes?.workflows || wfRes?.data?.workflows || [];
          const matched = list.find(
            (w) => String(w.enquiryId?._id || w.enquiryId) === String(targetEnquiryId)
          );
          setWorkflow(matched || null);
        }
      } else {
        setError(res.message || 'Failed to load project.');
      }
    } catch (err) {
      setError(err.message || 'Error fetching engineering project details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProjectDetails();
  }, [id]);

  const handleUploadDrawingPdf = async (file) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      alert('Please select a valid PDF file (.pdf).');
      return;
    }
    if (!workflow?._id) {
      alert('Linked project workflow not found.');
      return;
    }
    try {
      setUploading(true);
      const formData = new FormData();
      formData.append('drawingPdf', file);
      await api.post(`/project-workflows/${workflow._id}/upload-drawing`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      showToast('Drawing PDF uploaded as draft! Click "Submit to Execution Dept" when ready.');
      await fetchProjectDetails();
    } catch (err) {
      alert(err.response?.data?.message || err.message || 'Failed to upload Drawing PDF.');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmitToExecution = async () => {
    if (!workflow?._id || !workflow?.drawingOADetails?.drawingPdfUrl) {
      alert('Please upload a Drawing PDF first.');
      return;
    }
    try {
      setSubmittingToExecution(true);
      await api.post(`/project-workflows/${workflow._id}/submit-drawing-execution`);
      showToast('Drawing PDF submitted to Execution Department for verification & approval!');
      await fetchProjectDetails();
    } catch (err) {
      alert(err.response?.data?.message || err.message || 'Failed to submit Drawing PDF.');
    } finally {
      setSubmittingToExecution(false);
    }
  };

  const handleRemoveDrawingPdf = async () => {
    if (!workflow?._id) return;
    try {
      setUploading(true);
      await api.delete(`/project-workflows/${workflow._id}/drawing-pdf`);
      showToast('Drawing PDF removed. You can upload a new PDF now.');
      await fetchProjectDetails();
    } catch (err) {
      alert(err.response?.data?.message || err.message || 'Failed to remove Drawing PDF.');
    } finally {
      setUploading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs font-semibold text-slate-500">Loading Project...</p>
        </div>
      </div>
    );
  }

  if (error || !project) {
    return (
      <div className="text-center py-16 bg-white rounded-2xl border border-slate-200">
        <AlertTriangle className="w-10 h-10 text-rose-500 mx-auto mb-3" />
        <p className="text-sm font-bold text-slate-800">{error || 'Project not found.'}</p>
        <Link to="/engineering/projects" className="text-xs text-blue-600 underline mt-2 inline-block">
          Back to Projects
        </Link>
      </div>
    );
  }

  const drawDetails = workflow?.drawingOADetails || {};
  const quotationPdfUrl =
    enquiry?.quotationPdfUrl ||
    workflow?.enquiryId?.quotationPdfUrl ||
    enquiry?.attachments?.[0]?.url ||
    workflow?.enquiryId?.attachments?.[0]?.url ||
    purchaseOrder?.poDocumentUrl ||
    '';
  const specs = project.technicalSpecs || {};
  const orderedProducts =
    (project.salesOrderId?.products?.length ? project.salesOrderId.products : null) ||
    (enquiry?.products?.length ? enquiry.products : null) ||
    (purchaseOrder?.products?.length ? purchaseOrder.products : []);
  const ernNumber = enquiry?.ern || workflow?.enquiryId?.ern || '—';
  const customerPoNumber = project.customerPO || purchaseOrder?.poId || enquiry?.poDetails?.poId || '—';

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-16">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-start space-x-3.5">
          <Link
            to="/engineering/projects"
            className="p-2 border border-slate-200 rounded-xl hover:bg-slate-50 text-slate-500 mt-0.5"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              {(workflow?.jobId || enquiry?.jobId) && (
                <span className="px-2.5 py-0.5 rounded-lg text-xs font-mono font-black bg-indigo-600 text-white">
                  {workflow?.jobId || enquiry?.jobId}
                </span>
              )}
              <span className="font-mono text-xl font-black text-slate-900">{project.projectNumber}</span>
              {workflow?.projectTrackingId && (
                <span className="px-2.5 py-0.5 rounded-lg text-xs font-bold bg-slate-900 text-white">
                  {workflow.projectTrackingId}
                </span>
              )}
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-50 text-blue-800 border border-blue-200">
                {workflow ? `Stage ${workflow.currentDepartmentSequence}/10 • ${workflow.currentDepartmentCode}` : project.status}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Project: <strong className="text-slate-800">{project.projectName}</strong>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={fetchProjectDetails}
          className="inline-flex items-center space-x-1.5 px-3 py-2 border border-slate-200 hover:bg-slate-50 rounded-xl text-xs font-bold text-slate-600 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className="w-4 h-4" />
          <span>Refresh</span>
        </button>
      </div>

      {toast && (
        <div className="flex items-center space-x-2 px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* 1. Receive Project Data (PDF) & 2. Upload Drawing PDF */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Step 1: Job Reference */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center space-x-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-black text-slate-900">1. Job Reference</h2>
              <p className="text-xs text-slate-500">Assigned Job ID &amp; current workflow status</p>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
            <div className="flex justify-between items-center gap-2">
              <span className="text-slate-500">Job ID</span>
              <span className="px-2.5 py-0.5 rounded-md bg-indigo-600 text-white font-mono font-black">
                {workflow?.jobId || enquiry?.jobId || 'Pending Assignment'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Overall Status</span>
              <span className="font-bold text-blue-700">{workflow?.overallStatus || project.status}</span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link
              to="/departments/workflow?dept=4"
              className="inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>View in Drawing &amp; OA Queue</span>
            </Link>
          </div>
        </div>

        {/* Step 2: Upload Drawing PDF to Next Team */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center space-x-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
              <Upload className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-black text-slate-900">2. Upload Drawing PDF to Execution Dept</h2>
              <p className="text-xs text-slate-500">Upload final electrical drawing PDF for Execution Dept verification &amp; approval</p>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
            <div className="flex justify-between items-center">
              <span className="text-slate-500">Drawing PDF Status</span>
              <span className="px-2 py-0.5 rounded-md font-bold bg-white border border-slate-200 text-slate-800">
                {drawDetails.adminVerificationStatus || 'Pending Upload'}
              </span>
            </div>
            {drawDetails.drawingPdfName && (
              <div className="text-[11px] text-slate-600 truncate">
                Uploaded: <strong>{drawDetails.drawingPdfName}</strong>
              </div>
            )}
            {['Verified & Approved', 'Sent to Stock Admin'].includes(drawDetails.adminVerificationStatus) && (
              <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-800 space-y-0.5">
                <div className="font-bold">
                  Approved by Execution Dept{drawDetails.adminVerifiedByName ? ` (${drawDetails.adminVerifiedByName})` : ''}
                </div>
                {drawDetails.adminVerificationRemarks && (
                  <div className="text-emerald-700">{drawDetails.adminVerificationRemarks}</div>
                )}
                {drawDetails.sentToSalesAt && (
                  <div className="text-blue-700 font-semibold">
                    ✓ Sent to Sales Module on {new Date(drawDetails.sentToSalesAt).toLocaleDateString('en-IN')}
                  </div>
                )}
              </div>
            )}
            {drawDetails.adminVerificationStatus === 'Revision Required' && drawDetails.adminVerificationRemarks && (() => {
              const rem = drawDetails.adminVerificationRemarks;
              const match = rem.match(/^(Rejected by Sales\s*\(.+\)):\s*(.+)$/i);
              return (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-[11px] text-rose-800 font-semibold space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span>Revision Note:</span>
                    {match ? (
                      <>
                        <span>{match[1]}:</span>
                        <span className="px-2 py-0.5 rounded-md bg-amber-200 text-slate-950 font-black border border-amber-400">
                          {match[2]}
                        </span>
                      </>
                    ) : (
                      <span className="px-2 py-0.5 rounded-md bg-amber-200 text-slate-950 font-black border border-amber-400">
                        {rem}
                      </span>
                    )}
                  </div>
                  {drawDetails.reassignedAt && (
                    <div className="text-indigo-800 font-bold flex flex-wrap items-center gap-1.5">
                      <span>Reassigned by Execution Dept ({drawDetails.reassignedByName || 'Execution'}):</span>
                      {drawDetails.reassignedNote && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-200 text-slate-950 font-black border border-amber-400">
                          {drawDetails.reassignedNote}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {drawDetails.drawingPdfUrl && (
              <a
                href={getFileUrl(drawDetails.drawingPdfUrl)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-white hover:bg-slate-100 text-slate-700 border border-slate-300"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>View Uploaded Drawing PDF</span>
              </a>
            )}
            {!['Pending Execution Verification', 'Pending Admin Verification', 'Verified & Approved', 'Sent to Stock Admin'].includes(drawDetails.adminVerificationStatus) && (
              <label className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploading ? 'Uploading...' : drawDetails.drawingPdfUrl ? 'Re-upload Drawing PDF' : 'Upload Drawing PDF'}</span>
                <input
                  type="file"
                  accept=".pdf,application/pdf"
                  className="hidden"
                  disabled={uploading}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleUploadDrawingPdf(file);
                    e.target.value = '';
                  }}
                />
              </label>
            )}

            {drawDetails.drawingPdfUrl && ['Pending Upload', 'Uploaded (Draft)', 'Revision Required'].includes(drawDetails.adminVerificationStatus || 'Uploaded (Draft)') && (
              <>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={handleRemoveDrawingPdf}
                  className="inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove PDF</span>
                </button>
                <button
                  type="button"
                  disabled={submittingToExecution}
                  onClick={handleSubmitToExecution}
                  className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-xs cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{submittingToExecution ? 'Submitting...' : 'Submit to Execution Dept →'}</span>
                </button>
              </>
            )}

            {drawDetails.drawingPdfUrl && ['Pending Execution Verification', 'Pending Admin Verification'].includes(drawDetails.adminVerificationStatus) && (
              <span className="inline-flex items-center space-x-1 px-3 py-2 rounded-xl text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
                <Clock className="w-3.5 h-3.5" />
                <span>Submitted to Execution Dept • Awaiting Verification</span>
              </span>
            )}

            {['Verified & Approved', 'Sent to Stock Admin'].includes(drawDetails.adminVerificationStatus) && (
              <span className="inline-flex items-center space-x-1 px-3 py-2 rounded-xl text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Verified &amp; Approved by Execution Dept</span>
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Ordered Panels & Technical Specifications */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-100 pb-3.5">
          <div className="flex items-center space-x-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-black text-slate-900">Project Scope &amp; Technical Specifications</h2>
              <p className="text-xs text-slate-500">Ordered switchgear panels, electrical ratings, CT/PT/Relay &amp; site requirements</p>
            </div>
          </div>
          {specs.applicableStandards && (
            <span className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200 self-start sm:self-auto">
              Standards: {specs.applicableStandards}
            </span>
          )}
        </div>

        {/* Ordered Switchgear Panels */}
        <div className="space-y-2.5">
          <div className="flex items-center space-x-1.5 text-xs font-black text-slate-700 uppercase tracking-wider">
            <Package className="w-3.5 h-3.5 text-blue-600" />
            <span>Ordered Switchgear Panels ({orderedProducts.length})</span>
          </div>
          {orderedProducts.length > 0 ? (
            <div className="grid grid-cols-1 gap-3">
              {orderedProducts.map((item, idx) => (
                <div key={item._id || idx} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center space-x-2">
                      <span className="px-2 py-0.5 rounded-md text-[11px] font-black bg-blue-600 text-white">
                        #{idx + 1}
                      </span>
                      <span className="text-sm font-black text-slate-900">{item.productName || project.projectName}</span>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-white border border-slate-200 text-slate-800">
                      Qty: {item.quantity || 1} {item.unit || 'Nos'}
                    </span>
                  </div>
                  {item.productDescription && (
                    <p className="text-xs text-slate-700 font-medium">{item.productDescription}</p>
                  )}
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2 pt-1 text-[11px]">
                    <div className="bg-white px-2.5 py-1.5 rounded-lg border border-slate-200">
                      <span className="text-slate-400 block">Voltage</span>
                      <strong className="text-slate-800">{item.voltageRating || item.kilovolt || specs.voltageRating || '—'}</strong>
                    </div>
                    <div className="bg-white px-2.5 py-1.5 rounded-lg border border-slate-200">
                      <span className="text-slate-400 block">Current</span>
                      <strong className="text-slate-800">{item.currentRating || item.ampere || specs.currentRating || '—'}</strong>
                    </div>
                    <div className="bg-white px-2.5 py-1.5 rounded-lg border border-slate-200">
                      <span className="text-slate-400 block">Breaking Cap.</span>
                      <strong className="text-slate-800">{item.breakingCapacity || item.kiloampere || specs.shortCircuitRating || '—'}</strong>
                    </div>
                    <div className="bg-white px-2.5 py-1.5 rounded-lg border border-slate-200">
                      <span className="text-slate-400 block">Duration</span>
                      <strong className="text-slate-800">{item.durationSec || specs.shortCircuitDuration || '—'}</strong>
                    </div>
                    <div className="bg-white px-2.5 py-1.5 rounded-lg border border-slate-200">
                      <span className="text-slate-400 block">Usage</span>
                      <strong className="text-slate-800">{item.usage || specs.indoorOutdoor || '—'}</strong>
                    </div>
                    <div className="bg-white px-2.5 py-1.5 rounded-lg border border-slate-200">
                      <span className="text-slate-400 block">EB Metering</span>
                      <strong className="text-slate-800">{item.ebMetering || '—'}</strong>
                    </div>
                  </div>
                  {(item.technicalSpecifications || item.ctSpecification || item.ptSpecification || item.relaySpecification) && (
                    <div className="text-[11px] text-slate-600 pt-1 flex flex-wrap gap-x-4 gap-y-1">
                      {item.panelType && <span><strong>Panel:</strong> {item.panelType}</span>}
                      {item.ctSpecification && <span><strong>CT:</strong> {item.ctSpecification}</span>}
                      {item.ptSpecification && <span><strong>PT:</strong> {item.ptSpecification}</span>}
                      {item.relaySpecification && <span><strong>Relay:</strong> {item.relaySpecification}</span>}
                      {item.technicalSpecifications && <span><strong>Notes:</strong> {item.technicalSpecifications}</span>}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500 italic">No line items recorded on Sales Order.</p>
          )}
        </div>

        {/* Real Technical Remarks (only if entered; no client address) */}
        {(enquiry?.technicalNotes || enquiry?.enquiryRemarks || purchaseOrder?.notes) && (
          <div className="p-3.5 rounded-xl bg-blue-50/60 border border-blue-200/80 space-y-1.5 text-xs">
            <div className="flex items-center space-x-1.5 font-bold text-blue-900">
              <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <span>Technical &amp; PO Remarks</span>
            </div>
            <p className="text-slate-700">
              {[enquiry?.technicalNotes, enquiry?.enquiryRemarks, purchaseOrder?.notes]
                .filter(Boolean)
                .join(' • ')}
            </p>
          </div>
        )}
      </div>

      {/* 3. Track Project */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center space-x-3">
          <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600">
            <Compass className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-black text-slate-900">3. Track Project</h2>
            <p className="text-xs text-slate-500 flex items-center space-x-1.5 mt-0.5">
              <Clock className="w-3.5 h-3.5" />
              <span>
                Current Stage: <strong>{workflow ? `Stage ${workflow.currentDepartmentSequence}/10 (${workflow.currentDepartmentCode})` : project.status}</strong>
              </span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {workflow?.projectTrackingId && (
            <Link
              to={`/projects/tracking/${workflow.projectTrackingId}`}
              className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white"
            >
              <Compass className="w-3.5 h-3.5" />
              <span>Open Project Tracking</span>
            </Link>
          )}
          <Link
            to="/departments/workflow?dept=4"
            className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700"
          >
            <span>Open Drawing &amp; OA Queue</span>
          </Link>
        </div>
      </div>
    </div>
  );
};
