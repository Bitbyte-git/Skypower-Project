import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api/client';
import { StatusBadge } from '../../components/StatusBadge';
import { getPriorityForCustomerType, getPriorityBadgeStyle } from '../../constants/customerPriority';
import {
  Clock,
  CheckCircle2,
  RotateCcw,
  XCircle,
  Building2,
  FileSpreadsheet,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  FileCheck,
  Upload,
  FileText,
  Download,
  Loader2,
  ExternalLink
} from 'lucide-react';

export const PendingApprovals = () => {
  const [enquiries, setEnquiries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState(null);
  const [customerTypeFilter, setCustomerTypeFilter] = useState('ALL'); // 'ALL' | 'Firm' | 'Budgetary' | 'Tender'

  // Modal states for Return / Reject / Approve
  const [activeModal, setActiveModal] = useState(null); // 'approve' | 'return' | 'reject'
  const [selectedEnquiry, setSelectedEnquiry] = useState(null);
  const [remarks, setRemarks] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [uploadingEnquiryId, setUploadingEnquiryId] = useState(null);
  const [poPriceSubmissions, setPoPriceSubmissions] = useState([]);
  const [clientApprovedSubmissions, setClientApprovedSubmissions] = useState([]);
  const [generatingQuotationPoId, setGeneratingQuotationPoId] = useState(null);
  const [forwardingPoId, setForwardingPoId] = useState(null);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const handleFileUpload = async (enquiryId, file) => {
    if (!file) return;
    const formData = new FormData();
    formData.append('file', file);
    formData.append('documentType', 'Technical specifications');

    setUploadingEnquiryId(enquiryId);
    setError('');
    try {
      await api.post(`/enquiries/${enquiryId}/upload`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setSuccessMsg('Engineering document attached successfully.');
      fetchPending();
    } catch (err) {
      setError(err.message || 'File upload failed.');
    } finally {
      setUploadingEnquiryId(null);
    }
  };

  const fetchPending = async () => {
    setLoading(true);
    try {
      const [res, poRes] = await Promise.all([
        api.get('/approvals/pending'),
        api.get('/workflow/po-tracking')
      ]);
      if (res.success) {
        setEnquiries(res.enquiries || []);
      }
      if (poRes.success) {
        setPoPriceSubmissions((poRes.pos || []).filter((p) => p.poPricingStatus === 'Sent to Admin'));
        setClientApprovedSubmissions((poRes.pos || []).filter((p) => p.poPricingStatus === 'Client Approved - Pending Admin'));
      }
    } catch (err) {
      console.error('Failed to load pending approvals:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateAdminQuotation = async (po) => {
    setGeneratingQuotationPoId(po._id);
    setError('');
    try {
      const res = await api.post(`/workflow/po-tracking/${po._id}/generate-admin-quotation`, {
        validityDays: 15
      });
      if (res.success) {
        setSuccessMsg(res.message || 'New Quotation generated and sent to Sales Team!');
        await fetchPending();
      }
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to generate quotation.');
    } finally {
      setGeneratingQuotationPoId(null);
    }
  };

  const handleAdminForwardToPO = async (po) => {
    setForwardingPoId(po._id);
    setError('');
    try {
      const res = await api.post(`/workflow/po-tracking/${po._id}/admin-forward-to-po`, {});
      if (res.success) {
        setSuccessMsg(res.message || 'Approved quotation moved to PO Team!');
        await fetchPending();
      }
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to move to PO Team.');
    } finally {
      setForwardingPoId(null);
    }
  };

  useEffect(() => {
    fetchPending();
  }, []);

  const openDecisionModal = (enquiry, type) => {
    setSelectedEnquiry(enquiry);
    setActiveModal(type);
    if (type === 'return') {
      setRemarks('Administrative review requested: please verify technical ratings, breaking capacity, and bill of quantities.');
    } else if (type === 'reject') {
      setRemarks('Administrative rejection: non-compliant with standard plant manufacturing capabilities.');
    } else {
      setRemarks('Technically and commercially cleared for PO Team execution and quotation generation.');
    }
    setError('');
  };

  const closeModal = () => {
    setActiveModal(null);
    setSelectedEnquiry(null);
    setRemarks('');
    setError('');
  };

  const executeDecision = async () => {
    setError('');

    const defaultRemark =
      activeModal === 'return'
        ? 'Administrative review requested: please verify technical ratings, breaking capacity, and bill of quantities.'
        : activeModal === 'reject'
        ? 'Administrative rejection: non-compliant with standard plant manufacturing capabilities.'
        : 'Technically and commercially cleared for PO Team execution and quotation generation.';

    const finalRemarks = remarks.trim() || defaultRemark;

    setActionLoading(true);
    try {
      let endpoint = `/approvals/${selectedEnquiry._id}/${activeModal}`;
      const res = await api.post(endpoint, { remarks: finalRemarks });
      setSuccessMsg(res.message);
      closeModal();
      fetchPending();
    } catch (err) {
      setError(err.message || 'Operation failed.');
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="flex items-center space-x-2">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
              Administrative Approval Clearance Gateway
            </h1>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
              {enquiries.length} Awaiting Scrutiny
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Strict corporate gate: Quotations cannot be created until Admin grants technical and commercial approval.
          </p>
        </div>
      </div>

      {successMsg && (
        <div className="p-3 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center space-x-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* PO Team Current Inventory Price Monitor -> Admin Generate New Quotation to Sales */}
      {poPriceSubmissions.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 bg-[#0A1E3F] text-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="flex items-center space-x-2.5">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-400" />
              </span>
              <h2 className="text-sm font-extrabold tracking-tight text-white!">
                PO Inventory Price Monitor
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-white/15 text-amber-300 font-mono text-[10px] font-bold">
                {poPriceSubmissions.length} Pending Quotation
              </span>
            </div>
            <span className="text-[11px] font-semibold text-blue-200">
              Live Comparison: Sales Approx vs PO Today&apos;s Inventory Rate
            </span>
          </div>

          <div className="divide-y divide-slate-200">
            {poPriceSubmissions.map((po) => {
              const salesTotal = Number(po.finalApprovedAmount || 0);
              const todayTotal = Number(po.poVerifiedTotalAmount || 0);
              const diff = todayTotal - salesTotal;
              const diffPct = salesTotal > 0 ? ((diff / salesTotal) * 100).toFixed(1) : '0.0';
              const isIncrease = diff > 0;
              const isDecrease = diff < 0;

              return (
                <div key={po._id} className="p-5 space-y-4">
                  {/* Top Monitor Row */}
                  <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {po.jobId && (
                          <span className="px-2 py-0.5 rounded bg-slate-900 text-white font-mono text-[11px] font-bold">
                            {po.jobId}
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 font-mono text-[11px] font-bold">
                          {po.poId}
                        </span>
                        <span className="font-mono text-xs font-bold text-blue-700">{po.ern}</span>
                        <span className="text-sm font-extrabold text-slate-900">{po.projectTitle}</span>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Verified by <strong className="text-slate-700">{po.poPriceSentToAdminByName || 'PO Team'}</strong>
                        {po.poPriceSentToAdminAt
                          ? ` • ${new Date(po.poPriceSentToAdminAt).toLocaleString('en-IN')}`
                          : ''}
                      </p>
                    </div>

                    {/* 3-Box Monitor KPI Strip */}
                    <div className="grid grid-cols-3 gap-2.5 shrink-0">
                      <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-right">
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">Sales Approx</span>
                        <span className="text-xs font-bold font-mono text-slate-600 line-through">
                          ₹ {salesTotal.toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-right">
                        <span className="text-[10px] uppercase font-bold text-emerald-700 block">Today&apos;s Inv. Price</span>
                        <span className="text-sm font-black font-mono text-emerald-800">
                          ₹ {todayTotal.toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div
                        className={`px-3 py-2 rounded-xl border text-right ${
                          isIncrease
                            ? 'bg-rose-50 border-rose-200'
                            : isDecrease
                            ? 'bg-blue-50 border-blue-200'
                            : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <span className="text-[10px] uppercase font-bold text-slate-500 block">Price Variance</span>
                        <span
                          className={`text-xs font-black font-mono ${
                            isIncrease ? 'text-rose-700' : isDecrease ? 'text-blue-700' : 'text-slate-600'
                          }`}
                        >
                          {diff > 0 ? `+₹ ${diff.toLocaleString('en-IN')}` : diff < 0 ? `-₹ ${Math.abs(diff).toLocaleString('en-IN')}` : '₹ 0'}{' '}
                          ({diff > 0 ? `+${diffPct}%` : `${diffPct}%`})
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Product-by-Product Monitor Table */}
                  {po.poVerifiedItems?.length > 0 && (
                    <div className="border border-slate-200 rounded-xl overflow-hidden">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                            <th className="py-2 px-3">Product</th>
                            <th className="py-2 px-3">Inventory Code</th>
                            <th className="py-2 px-3 text-center">Qty</th>
                            <th className="py-2 px-3 text-right">Sales Rate (₹)</th>
                            <th className="py-2 px-3 text-right">Today&apos;s Inv. Rate (₹)</th>
                            <th className="py-2 px-3 text-right">Diff (₹)</th>
                            <th className="py-2 px-3 text-right">Line Total (₹)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {po.poVerifiedItems.map((item, idx) => {
                            const itemDiff = Number(item.currentInventoryPrice || 0) - Number(item.approxUnitPrice || 0);
                            return (
                              <tr key={idx} className="hover:bg-slate-50/70">
                                <td className="py-2 px-3 font-semibold text-slate-800">
                                  {item.productName}
                                  <span className="block text-[10px] text-slate-400 font-normal">
                                    {item.kilovolt} • {item.ampere} • {item.kiloampere}
                                  </span>
                                </td>
                                <td className="py-2 px-3 font-mono text-[11px] font-bold text-blue-700">
                                  {item.inventoryItemCode || '—'}
                                </td>
                                <td className="py-2 px-3 text-center font-bold">{item.quantity}</td>
                                <td className="py-2 px-3 text-right font-mono text-slate-500">
                                  ₹ {Number(item.approxUnitPrice || 0).toLocaleString('en-IN')}
                                </td>
                                <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                                  ₹ {Number(item.currentInventoryPrice || 0).toLocaleString('en-IN')}
                                </td>
                                <td
                                  className={`py-2 px-3 text-right font-mono font-bold ${
                                    itemDiff > 0 ? 'text-rose-600' : itemDiff < 0 ? 'text-emerald-600' : 'text-slate-400'
                                  }`}
                                >
                                  {itemDiff > 0 ? `+₹ ${itemDiff.toLocaleString('en-IN')}` : itemDiff < 0 ? `-₹ ${Math.abs(itemDiff).toLocaleString('en-IN')}` : '—'}
                                </td>
                                <td className="py-2 px-3 text-right font-mono font-black text-slate-900">
                                  ₹ {Number(item.lineTotal || 0).toLocaleString('en-IN')}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {/* Footer Actions */}
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
                    <div className="text-xs text-slate-600">
                      {po.poPriceRemarks && (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 font-medium">
                          PO Note: {po.poPriceRemarks}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center space-x-2 self-end sm:self-auto">
                      <button
                        type="button"
                        disabled={generatingQuotationPoId === po._id}
                        onClick={() => handleGenerateAdminQuotation(po)}
                        className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-lg bg-[#0A4076] hover:bg-[#062B59] text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
                      >
                        <FileCheck className="w-3.5 h-3.5" />
                        <span>
                          {generatingQuotationPoId === po._id
                            ? 'Generating...'
                            : 'Generate New Quotation to Sales'}
                        </span>
                      </button>
                      <Link
                        to={`/quotations/new?enquiryId=${po.enquiryId}&poId=${po._id}`}
                        className="inline-flex items-center space-x-1 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Edit in Builder</span>
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Client-Approved Quotations -> Admin Move to PO Team */}
      {clientApprovedSubmissions.length > 0 && (
        <div className="bg-white rounded-2xl border-2 border-emerald-300 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 bg-emerald-900 text-white flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-300" />
              <h2 className="text-sm font-extrabold text-white!">
                Client-Approved Quotations — Move to PO Team ({clientApprovedSubmissions.length})
              </h2>
            </div>
            <span className="text-[11px] font-semibold text-emerald-200">
              Sales Recorded Client Approval
            </span>
          </div>
          <div className="divide-y divide-slate-100">
            {clientApprovedSubmissions.map((po) => (
              <div key={po._id} className="p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {po.jobId && (
                      <span className="px-2 py-0.5 rounded bg-slate-900 text-white font-mono text-[11px] font-bold">
                        {po.jobId}
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 font-mono text-[11px] font-bold">
                      {po.adminQuotationNumber || po.poId}
                    </span>
                    <span className="text-xs font-bold text-slate-900">{po.projectTitle}</span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Client Approval by <strong>{po.clientApprovedByName || 'Sales Team'}</strong>
                    {po.clientApprovalRemarks ? ` • Note: ${po.clientApprovalRemarks}` : ''}
                  </p>
                </div>
                <div className="flex items-center space-x-4">
                  <div className="text-right">
                    <span className="text-[10px] uppercase font-bold text-emerald-600 block">Approved Value</span>
                    <span className="text-base font-black font-mono text-emerald-700">
                      ₹ {Number(po.adminQuotationAmount || po.poVerifiedTotalAmount || 0).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={forwardingPoId === po._id}
                    onClick={() => handleAdminForwardToPO(po)}
                    className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{forwardingPoId === po._id ? 'Moving...' : 'Approve & Move to PO Team'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Customer Type Filter Tabs (Firm / Budgetary / Tender) */}
      {(() => {
        const getEnqType = (e) => e.customerType || e.clientId?.customerType || 'Firm';
        const getEnqPriority = (e) => getPriorityForCustomerType(getEnqType(e), e.projectPriority ?? e.clientId?.projectPriority);
        const firmCount = enquiries.filter((e) => getEnqType(e) === 'Firm').length;
        const budgetaryCount = enquiries.filter((e) => getEnqType(e) === 'Budgetary').length;
        const tenderCount = enquiries.filter((e) => getEnqType(e) === 'Tender').length;
        const filteredEnquiries = enquiries
          .filter((e) => customerTypeFilter === 'ALL' || getEnqType(e) === customerTypeFilter)
          .slice()
          .sort((a, b) => getEnqPriority(b) - getEnqPriority(a));

        return (
          <>
            <div className="flex flex-wrap items-center gap-2 bg-white p-2 rounded-xl border border-slate-200/80 shadow-2xs">
              {[
                { key: 'ALL', label: 'All Types', count: enquiries.length },
                { key: 'Firm', label: 'Firm (100%)', count: firmCount },
                { key: 'Budgetary', label: 'Budgetary (80%)', count: budgetaryCount },
                { key: 'Tender', label: 'Tender (50%)', count: tenderCount }
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setCustomerTypeFilter(tab.key)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center space-x-1.5 ${
                    customerTypeFilter === tab.key
                      ? 'bg-[#1E3A5F] text-white shadow-xs'
                      : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                    customerTypeFilter === tab.key ? 'bg-white/20 text-white' : 'bg-white text-slate-700'
                  }`}>
                    {tab.count}
                  </span>
                </button>
              ))}
            </div>

      {/* Pending Items List */}
      <div className="space-y-4">
        {loading ? (
          <div className="bg-white p-12 rounded-lg border border-slate-200 text-center text-slate-400">
            <div className="w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
            Loading pending queue...
          </div>
        ) : filteredEnquiries.length === 0 ? (
          <div className="bg-white p-12 rounded-lg border border-slate-200 text-center">
            <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
            <h3 className="text-sm font-bold text-slate-900">
              {customerTypeFilter === 'ALL' ? 'All Submitted Enquiries Cleared' : `No Pending ${customerTypeFilter} Enquiries`}
            </h3>
            <p className="text-xs text-slate-500 mt-1">There are no pending enquiries awaiting administrative review in this category.</p>
          </div>
        ) : (
          filteredEnquiries.map((enq) => {
            const isExpanded = expandedId === enq._id;
            return (
              <div
                key={enq._id}
                className="bg-white border border-slate-200/80 rounded-xl shadow-xs overflow-hidden hover-lift transition-all"
              >
                {/* Header Summary Row */}
                <div className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100">
                  <div className="space-y-1">
                    <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                      <span className="font-mono font-bold text-sm text-[#1E5BB8]">{enq.ern}</span>
                      <StatusBadge status={enq.approvalStatus} />
                      <span className="text-[11px] font-semibold px-2 py-0.5 bg-slate-50 border border-slate-200 rounded text-slate-700">
                        {enq.enquiryType}
                      </span>
                      {(enq.customerType || enq.clientId?.customerType) && (
                        <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${getPriorityBadgeStyle(getPriorityForCustomerType(enq.customerType || enq.clientId?.customerType, enq.projectPriority ?? enq.clientId?.projectPriority))}`}>
                          {enq.customerType || enq.clientId?.customerType} • {getPriorityForCustomerType(enq.customerType || enq.clientId?.customerType, enq.projectPriority ?? enq.clientId?.projectPriority)}%
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm font-bold text-[#1E3A5F]">{enq.project?.projectName}</h3>
                    <p className="text-xs text-slate-500">
                      Client:{' '}
                      <strong>
                        {enq.clientId?.name || enq.clientId?.clientName || enq.clientId?.companyName || 'N/A'}
                      </strong>
                      {(enq.clientId?.name || enq.clientId?.clientName) && enq.clientId?.companyName
                        ? ` (${enq.clientId.companyName})`
                        : ''}{' '}
                      ({enq.customerType}) &bull; Location: {enq.project?.projectLocation}
                    </p>
                  </div>

                  <div className="flex items-center space-x-4 self-end md:self-center">
                    <div className="text-right">
                      <div className="text-[10px] uppercase font-semibold text-slate-400">Est. Value</div>
                      <div className="text-base font-black font-mono text-[#1E3A5F]">
                        ₹ {Number(enq.expectedProjectValue || enq.commercialPricing?.totalAmount || enq.offeringHistory?.[0]?.totalAmount || 0).toLocaleString('en-IN')}
                      </div>
                    </div>

                    {/* Action Decision Buttons */}
                    <div className="flex items-center space-x-2">
                      <button
                        type="button"
                        onClick={() => openDecisionModal(enq, 'approve')}
                        className="inline-flex items-center px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow-xs transition-all hover:-translate-y-0.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Approve &amp; Send to PO
                      </button>

                      <button
                        type="button"
                        onClick={() => openDecisionModal(enq, 'reject')}
                        className="inline-flex items-center px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold shadow-xs transition-all hover:-translate-y-0.5 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5 mr-1" /> Reject
                      </button>

                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : enq._id)}
                        className="p-1.5 text-slate-400 hover:text-slate-700 rounded border border-slate-200"
                        title={isExpanded ? 'Collapse' : 'Expand full details'}
                      >
                        {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Expanded Details Body */}
                {isExpanded && (
                  <div className="p-5 bg-slate-50/50 space-y-4 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <span className="text-[10px] text-slate-400 font-semibold uppercase">Sales Engineer</span>
                        <p className="font-semibold text-slate-800">
                          {enq.assignedSalesEngineer?.name} ({enq.assignedSalesEngineer?.email})
                        </p>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 font-semibold uppercase">Referred By</span>
                        <p className="font-semibold text-slate-800">{enq.referredBy || 'Direct Client'}</p>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 font-semibold uppercase">Enquiry Source</span>
                        <p className="font-semibold text-slate-800">{enq.enquirySource || '-'}</p>
                      </div>
                    </div>

                    {enq.commands && (
                      <div className="p-3 bg-slate-900 text-white rounded font-mono text-[11px]">
                        <span className="text-blue-300 font-bold block mb-0.5">Commands & Directives:</span>
                        {enq.commands}
                      </div>
                    )}

                    {/* Products table */}
                    <div>
                      <h4 className="font-bold text-slate-900 mb-2 uppercase text-[11px]">
                        Equipment Line Items ({enq.products?.length || 0})
                      </h4>
                      <table className="w-full text-left border border-slate-200 rounded bg-white overflow-hidden">
                        <thead>
                          <tr className="bg-slate-100 text-[10px] font-bold text-slate-600 border-b border-slate-200 uppercase">
                            <th className="p-2.5">Item Name</th>
                            <th className="p-2.5">Rating & Specs</th>
                            <th className="p-2.5">Qty</th>
                            <th className="p-2.5">Est. Rate</th>
                            <th className="p-2.5 text-right">Line Total</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {enq.products?.map((p, idx) => (
                            <tr key={idx}>
                              <td className="p-2.5 font-bold text-slate-800">{p.productName}</td>
                              <td className="p-2.5 text-slate-600">
                                {[p.kilovolt || p.voltageRating, p.ampere || p.currentRating, p.kiloampere || p.breakingCapacity].filter(Boolean).join(' | ') || '—'}
                              </td>
                              <td className="p-2.5 font-bold">{p.quantity || 1} {p.unit || 'Nos'}</td>
                              <td className="p-2.5 font-mono">₹ {Number(p.basicPrice || p.estimatedUnitValue || 0).toLocaleString('en-IN')}</td>
                              <td className="p-2.5 font-mono font-bold text-right">
                                ₹ {Number(p.totalBasicPrice || p.totalProductValue || ((p.basicPrice || p.estimatedUnitValue || 0) * (p.quantity || 1))).toLocaleString('en-IN')}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Commercial Summary from Sales */}
                    {enq.commercialPricing && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 rounded-lg bg-white border border-slate-200 text-[11px]">
                        <div>
                          <span className="text-slate-400 block">SubTotal (Excl. Tax)</span>
                          <strong className="font-mono text-slate-800">₹ {Number(enq.commercialPricing.subTotal || 0).toLocaleString('en-IN')}</strong>
                        </div>
                        <div>
                          <span className="text-slate-400 block">Transport / Freight</span>
                          <strong className="font-mono text-slate-800">₹ {Number(enq.commercialPricing.transportPrice || 0).toLocaleString('en-IN')}</strong>
                        </div>
                        <div>
                          <span className="text-slate-400 block">Total GST</span>
                          <strong className="font-mono text-slate-800">₹ {Number(enq.commercialPricing.totalTaxAmount || 0).toLocaleString('en-IN')}</strong>
                        </div>
                        <div>
                          <span className="text-slate-400 block">Grand Total</span>
                          <strong className="font-mono text-emerald-700">₹ {Number(enq.commercialPricing.totalAmount || enq.expectedProjectValue || 0).toLocaleString('en-IN')}</strong>
                        </div>
                      </div>
                    )}

                    {/* Action Bar & Full Dossier Link */}
                    <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
                      <div className="text-xs text-slate-500">
                        <span>Review technical equipment scope above. Click </span>
                        <strong className="text-emerald-700">Approve &amp; Send to PO</strong>
                        <span> to add administrative notes and clear for PO execution.</span>
                      </div>
                      <Link
                        to={`/enquiries/${enq._id}`}
                        className="inline-flex items-center text-xs font-bold text-[#1E5BB8] hover:text-[#174A96] transition-colors"
                      >
                        <span>Open Full Technical Dossier</span>
                        <ExternalLink className="w-3.5 h-3.5 ml-1" />
                      </Link>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
          </>
        );
      })()}

      {/* Decision Modal */}
      {activeModal && selectedEnquiry && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl border border-slate-200 max-w-lg w-full p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center space-x-2">
              {activeModal === 'approve' && <CheckCircle2 className="w-5 h-5 text-emerald-600" />}
              {activeModal === 'return' && <RotateCcw className="w-5 h-5 text-orange-600" />}
              {activeModal === 'reject' && <XCircle className="w-5 h-5 text-rose-600" />}
              <h3 className="text-base font-bold text-slate-900">
                {activeModal === 'approve' && `Approve Enquiry ${selectedEnquiry.ern}`}
                {activeModal === 'return' && `Return Enquiry ${selectedEnquiry.ern} for Correction`}
                {activeModal === 'reject' && `Reject Enquiry ${selectedEnquiry.ern}`}
              </h3>
            </div>

            <p className="text-xs text-slate-600">
              {activeModal === 'approve' &&
                'Approving this enquiry records your Admin clearance and permits quotation generation.'}
              {activeModal === 'return' &&
                'Returning this enquiry unlocks it for editing by Sales. Please specify mandatory corrective remarks below.'}
              {activeModal === 'reject' &&
                'Rejecting this enquiry permanently stops quotation generation. Please enter a mandatory justification.'}
            </p>

            {error && (
              <div className="p-2.5 rounded bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center space-x-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700">
                  {activeModal === 'approve' ? 'Administrative Remarks (Optional)' : 'Mandatory Administrative Remarks *'}
                </label>
                {activeModal === 'return' && (
                  <span className="text-[10px] text-orange-600 font-bold uppercase tracking-wider">
                    Quick Pre-sets Below
                  </span>
                )}
              </div>
              <textarea
                rows={3}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder={
                  activeModal === 'approve'
                    ? 'Technically cleared for offer submission...'
                    : 'Specify required adjustments (e.g. adjust breaking capacity to 31.5kA, verify site coordinates)...'
                }
                className="w-full p-2.5 text-xs border border-slate-300 rounded focus:border-blue-600 outline-none"
              />

              {activeModal === 'return' && (
                <div className="mt-2 space-y-1">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                    1-Click Auto-Fill Return Remarks:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      '⚡ Verify 22kV / 33kV breaking capacity and busbar material.',
                      '⚡ Recalculate bill of quantities & estimated unit valuations.',
                      '⚡ Missing Single Line Diagram (SLD) & client project specs.',
                      '⚡ Confirm outdoor weatherproof canopy rating (IP55).'
                    ].map((preset, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setRemarks(preset.replace('⚡ ', ''))}
                        className="text-[10px] font-semibold px-2 py-1 bg-orange-50 hover:bg-orange-100 text-orange-800 border border-orange-200 rounded-md transition-colors text-left"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end space-x-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={closeModal}
                disabled={actionLoading}
                className="px-3.5 py-1.5 border border-slate-300 rounded text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executeDecision}
                disabled={actionLoading}
                className={`px-4 py-1.5 rounded text-xs font-bold text-white shadow-xs ${
                  activeModal === 'approve'
                    ? 'bg-emerald-700 hover:bg-emerald-800'
                    : activeModal === 'return'
                    ? 'bg-orange-600 hover:bg-orange-700'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {actionLoading ? 'Processing...' : `Confirm ${activeModal.toUpperCase()}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

