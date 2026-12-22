import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api, { getFileUrl } from '../../api/client';
import { StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { downloadEnquiryPDF } from '../../utils/pdfMakerService';
import { FileText, Search, Download, ArrowRight, ShoppingCart, CheckCircle2 } from 'lucide-react';
import { ConvertOrderModal } from '../orders/ConvertOrderModal';

export const QuotationsList = () => {
  const [quotations, setQuotations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedQuotationForOrder, setSelectedQuotationForOrder] = useState(null);
  const [movingPoId, setMovingPoId] = useState(null);
  const [approvalModalQuotation, setApprovalModalQuotation] = useState(null);
  const [clientApprovalRemarks, setClientApprovalRemarks] = useState('');
  const [downloadingId, setDownloadingId] = useState(null);
  const [updatingStatusId, setUpdatingStatusId] = useState(null);
  const { isAdmin } = useAuth();

  const handleStatusDropdownChange = async (q, newStatus) => {
    if (newStatus === 'Accepted' && q.poPricingInfo?.poObjectId) {
      setApprovalModalQuotation(q);
      setClientApprovalRemarks('');
      return;
    }
    try {
      setUpdatingStatusId(q._id);
      const res = await api.patch(`/quotations/${q._id}/status`, { status: newStatus });
      if (res.success) {
        await fetchQuotations();
      }
    } catch (err) {
      console.error('Failed to update quotation status:', err);
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const handleDownloadQuotationPDF = async (q) => {
    const existingUrl = q.pdfFileUrl || q.pdfDocumentPath;
    if (existingUrl) {
      window.open(getFileUrl(existingUrl), '_blank', 'noreferrer');
      return;
    }
    try {
      setDownloadingId(q._id);
      const res = await api.get(`/quotations/${q._id}`);
      const fullQ = res.quotation || q;
      const enq = fullQ.enquiryId || {};
      const clientObj = fullQ.clientId || q.clientId || {};
      await downloadEnquiryPDF({
        ern: fullQ.ern || enq.ern || q.ern,
        clientCustomId: clientObj.clientId || 'SP-CL-2026-0001',
        clientId: clientObj,
        offerDate: fullQ.quotationDate || new Date(),
        versionId: fullQ.formattedQuotationNumber || `v${fullQ.version || 1}`,
        project: enq.project || { projectName: 'HT Switchgear Project' },
        products: (fullQ.productPricing || []).map((p) => ({
          productName: p.productName,
          kilovolt: p.voltageRating,
          ampere: p.currentRating,
          kiloampere: p.breakingCapacity,
          usage: p.equipmentConfiguration,
          quantity: p.quantity,
          basicPrice: p.unitPrice,
          productDescription: p.productDescription
        })),
        commercialPricing: {
          subTotal: fullQ.subTotal,
          cgstAmount: (fullQ.taxTotal || 0) / 2,
          sgstAmount: (fullQ.taxTotal || 0) / 2,
          totalTaxAmount: fullQ.taxTotal || 0,
          totalAmount: fullQ.finalQuotationValue || 0
        }
      });
    } catch (err) {
      console.error('PDF download failed:', err);
    } finally {
      setDownloadingId(null);
    }
  };

  const handleClientApprovedToAdmin = async () => {
    const poObjectId = approvalModalQuotation?.poPricingInfo?.poObjectId;
    if (!poObjectId) return;
    setMovingPoId(poObjectId);
    try {
      const res = await api.post(`/workflow/po-tracking/${poObjectId}/move-quotation`, {
        remarks: clientApprovalRemarks.trim() || `Client approved ${approvalModalQuotation.formattedQuotationNumber}; forwarded to Admin.`
      });
      if (res.success) {
        setApprovalModalQuotation(null);
        setClientApprovalRemarks('');
        await fetchQuotations();
      }
    } catch (err) {
      console.error('Failed to submit client approval:', err);
    } finally {
      setMovingPoId(null);
    }
  };

  const fetchQuotations = async () => {
    setLoading(true);
    try {
      const res = await api.get('/quotations', { params: { search } });
      if (res.success) {
        setQuotations(res.quotations || []);
      }
    } catch (err) {
      console.error('Failed to load quotations:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timeout = setTimeout(() => {
      fetchQuotations();
    }, 250);
    return () => clearTimeout(timeout);
  }, [search]);

  const visibleQuotations = quotations.filter(
    (q) =>
      Boolean(q.poPricingInfo?.adminQuotationId) ||
      ['Quotation Generated', 'Client Approved - Pending Admin', 'Moved to PO Team', 'Moved by Sales'].includes(
        q.poPricingInfo?.poPricingStatus
      )
  );

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Minimal Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <h1 className="text-xl font-bold text-[#1E3A5F] tracking-tight">Quotations Registry</h1>
            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-[#F0F5FD] text-[#1E5BB8] border border-[#D0E1F9]">
              {visibleQuotations.length} Offers
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">Admin-approved commercial proposals and PDF contracts</p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200/80 shadow-xs flex items-center">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search quotations by ref (e.g. QT-2026-0001) or ERN..."
            className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:ring-2 focus:ring-[#1E5BB8]/15 focus:border-[#1E5BB8] outline-none transition-all"
          />
        </div>
      </div>

      {/* Table with Sleek Row Hover */}
      <div className="bg-white border border-slate-200/80 rounded-xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50/90 border-b border-slate-200 text-slate-600 font-bold uppercase text-[11px] tracking-wider">
                <th className="py-3 px-3">Quotation Ref</th>
                <th className="py-3 px-2">Ver</th>
                <th className="py-3 px-3">Linked ERN</th>
                <th className="py-3 px-3">Client</th>
                <th className="py-3 px-3">Date</th>
                <th className="py-3 px-3">Valid Until</th>
                <th className="py-3 px-3">Final Value</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3 text-right">Offer &amp; PDF</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400">
                    <div className="w-6 h-6 border-2 border-[#1E5BB8] border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                    Fetching quotation records...
                  </td>
                </tr>
              ) : visibleQuotations.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400">
                    No quotations generated yet.
                  </td>
                </tr>
              ) : (
                visibleQuotations.map((q) => (
                  <tr
                    key={q._id}
                    className="hover:bg-[#F0F5FD]/60 transition-colors duration-150 group"
                  >
                    <td className="py-3 px-3 font-mono font-bold text-xs text-[#1E5BB8] whitespace-nowrap">
                      <Link to={`/quotations/${q._id}`} className="hover:underline">
                        {q.formattedQuotationNumber}
                      </Link>
                    </td>
                    <td className="py-3 px-2 font-mono text-xs text-slate-600">v{q.version}</td>
                    <td className="py-3 px-3 font-mono font-bold text-xs text-slate-700 whitespace-nowrap">
                      <Link to={`/enquiries/${q.enquiryId?._id || q.enquiryId}`} className="hover:underline text-[#1E5BB8]">
                        {q.ern}
                      </Link>
                    </td>
                    <td className="py-3 px-3 font-medium text-xs text-slate-800 max-w-[140px] truncate" title={q.clientId?.companyName || '-'}>
                      {q.clientId?.companyName || '-'}
                    </td>
                    <td className="py-3 px-3 text-slate-500 font-mono text-[11px] whitespace-nowrap">
                      {new Date(q.quotationDate).toLocaleDateString('en-IN')}
                    </td>
                    <td className="py-3 px-3 text-slate-500 font-mono text-[11px] whitespace-nowrap">
                      {new Date(q.validityDate).toLocaleDateString('en-IN')}
                    </td>
                    <td className="py-3 px-3 font-mono font-bold text-xs text-[#1E3A5F] whitespace-nowrap">
                      ₹ {Number(q.finalQuotationValue || 0).toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex flex-col gap-1 items-start">
                        {q.poPricingInfo?.poPricingStatus === 'Client Approved - Pending Admin' ||
                        q.poPricingInfo?.poPricingStatus === 'Moved to PO Team' ? (
                          <StatusBadge status={q.status} />
                        ) : (
                          <select
                            value={q.status || 'Issued'}
                            disabled={updatingStatusId === q._id}
                            onChange={(e) => handleStatusDropdownChange(q, e.target.value)}
                            className="px-2.5 py-1 rounded-lg text-xs font-bold border border-slate-200 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer disabled:opacity-50"
                          >
                            <option value="Issued">Issued</option>
                            <option value="Sent to Client">Sent to Client</option>
                            <option value="Accepted">Client Accepted</option>
                            <option value="Rejected">Client Rejected</option>
                          </select>
                        )}
                        {q.poPricingInfo?.poPricingStatus === 'Client Approved - Pending Admin' && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
                            Client Approved • Pending Admin
                          </span>
                        )}
                        {q.poPricingInfo?.poPricingStatus === 'Moved to PO Team' && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
                            Admin Cleared • Moved to PO
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right space-x-1 whitespace-nowrap">
                      <button
                        type="button"
                        disabled={downloadingId === q._id}
                        onClick={() => handleDownloadQuotationPDF(q)}
                        className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-bold text-[#EE6F2D] bg-[#FFF5EE] hover:bg-orange-100 border border-orange-200 transition-colors cursor-pointer disabled:opacity-50"
                        title="Download Quotation PDF to send to client personally"
                      >
                        <Download className="w-3.5 h-3.5 mr-1" />
                        {downloadingId === q._id ? 'PDF...' : 'Download PDF'}
                      </button>
                      {(q.poPricingInfo?.poPricingStatus === 'Quotation Generated' || q.poPricingInfo?.poPricingStatus === 'Moved by Sales') && q.poPricingInfo?.poObjectId && (
                        <button
                          type="button"
                          disabled={movingPoId === q.poPricingInfo.poObjectId}
                          onClick={() => {
                            setApprovalModalQuotation(q);
                            setClientApprovalRemarks('');
                          }}
                          className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 transition-colors cursor-pointer disabled:opacity-50"
                          title="After client approves, record approval and send to Admin"
                        >
                          <CheckCircle2 className="w-3 h-3 mr-1" />
                          Client Approved → Admin
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setSelectedQuotationForOrder(q)}
                        className="inline-flex items-center px-2 py-1 rounded-lg text-xs font-bold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 transition-colors"
                        title="Convert Accepted Quotation to Customer Sales Order"
                      >
                        <ShoppingCart className="w-3 h-3 mr-1" />
                        Order
                      </button>
                      <Link
                        to={`/quotations/${q._id}`}
                        className="inline-flex items-center px-2 py-1 rounded text-xs font-semibold text-[#1E5BB8] hover:bg-[#F0F5FD] transition-colors"
                      >
                        Inspect
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Convert to Customer Order Modal */}
      {selectedQuotationForOrder && (
        <ConvertOrderModal
          quotation={selectedQuotationForOrder}
          onClose={() => setSelectedQuotationForOrder(null)}
        />
      )}

      {/* Client Approved -> Send to Admin Modal */}
      {approvalModalQuotation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-2xl p-6 space-y-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Client Approved: {approvalModalQuotation.formattedQuotationNumber}
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Confirm client approval after sending the PDF personally. This will forward the quotation to <strong>Admin</strong> for PO Team release.
              </p>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Client Approval Notes / Reference
              </label>
              <textarea
                rows={3}
                value={clientApprovalRemarks}
                onChange={(e) => setClientApprovalRemarks(e.target.value)}
                placeholder="e.g. Client confirmed price over email / PO received..."
                className="w-full p-2.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setApprovalModalQuotation(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={movingPoId === approvalModalQuotation.poPricingInfo?.poObjectId}
                onClick={handleClientApprovedToAdmin}
                className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>
                  {movingPoId === approvalModalQuotation.poPricingInfo?.poObjectId
                    ? 'Sending to Admin...'
                    : 'Confirm & Send to Admin'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
