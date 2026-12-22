import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import api, { getFileUrl } from '../api/client';
import { ENDPOINTS } from '../api/endpoints';
import {
  Activity,
  ExternalLink,
  RefreshCw,
  Factory,
  Cpu,
  Boxes,
  CreditCard,
  Package,
  ShieldCheck,
  Compass,
  ArrowRight,
  Truck,
  Wrench
} from 'lucide-react';

export const AdminAllTeamsMonitor = () => {
  const [projects, setProjects] = useState([]);
  const [jobsMap, setJobsMap] = useState({});
  const [qcMap, setQcMap] = useState({});
  const [delMap, setDelMap] = useState({});
  const [instMap, setInstMap] = useState({});
  const [amcMap, setAmcMap] = useState({});
  const [selectedContract, setSelectedContract] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchMonitorData = useCallback(async () => {
    try {
      setLoading(true);
      const [wfRes, jobsRes, qcRes, delRes, instRes, amcRes] = await Promise.all([
        api.get(ENDPOINTS.MANUFACTURING.STOCK_AUDIT_PROJECTS),
        api.get(ENDPOINTS.MANUFACTURING.JOBS),
        api.get(ENDPOINTS.QUALITY.INSPECTIONS),
        api.get(ENDPOINTS.DELIVERY.DISPATCHES),
        api.get(ENDPOINTS.INSTALLATION.JOBS),
        api.get(ENDPOINTS.INSTALLATION.AFTER_SALES).catch(() => ({ contracts: [] }))
      ]);
      setProjects(wfRes?.projects || []);
      const map = {};
      (jobsRes?.jobs || []).forEach((j) => {
        map[String(j.projectWorkflowId?._id || j.projectWorkflowId)] = j;
      });
      setJobsMap(map);
      const qMap = {};
      (qcRes?.inspections || []).forEach((q) => {
        qMap[String(q.projectWorkflowId?._id || q.projectWorkflowId)] = q;
      });
      setQcMap(qMap);
      const dMap = {};
      (delRes?.dispatches || []).forEach((d) => {
        dMap[String(d.projectWorkflowId?._id || d.projectWorkflowId)] = d;
      });
      setDelMap(dMap);
      const iMap = {};
      (instRes?.jobs || []).forEach((i) => {
        iMap[String(i.projectWorkflowId?._id || i.projectWorkflowId)] = i;
      });
      setInstMap(iMap);
      const aMap = {};
      (amcRes?.contracts || []).forEach((c) => {
        aMap[String(c.projectWorkflowId?._id || c.projectWorkflowId)] = c;
      });
      setAmcMap(aMap);
    } catch (err) {
      console.error('Failed to load Admin All-Teams Monitor:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMonitorData();
    const timer = setInterval(fetchMonitorData, 15000);
    window.addEventListener('focus', fetchMonitorData);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', fetchMonitorData);
    };
  }, [fetchMonitorData]);

  const teamShortcuts = [
    { label: 'Sales & Enquiries', to: '/enquiries', icon: ShieldCheck, color: 'bg-blue-50 text-blue-700 border-blue-200' },
    { label: 'PO Team', to: '/po/tracking', icon: Package, color: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    { label: 'Execution Dept', to: '/execution/dashboard', icon: Compass, color: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
    { label: 'Assembly Dept', to: '/assembly/dashboard', icon: Wrench, color: 'bg-orange-50 text-orange-700 border-orange-200' },
    { label: 'Accountant & Payments', to: '/payments/dashboard', icon: CreditCard, color: 'bg-green-50 text-green-700 border-green-200' },
    { label: 'Engineering & Drawing', to: '/engineering/dashboard', icon: Cpu, color: 'bg-sky-50 text-sky-700 border-sky-200' },
    { label: 'Stock Admin & Stores', to: '/inventory', icon: Boxes, color: 'bg-teal-50 text-teal-700 border-teal-200' },
    { label: 'Manufacturing & Prod', to: '/manufacturing/dashboard', icon: Factory, color: 'bg-orange-50 text-orange-700 border-orange-200' },
    { label: '07. Quality & Testing', to: '/quality/dashboard', icon: ShieldCheck, color: 'bg-teal-50 text-teal-700 border-teal-200' },
    { label: '08. Dispatch & Delivery', to: '/delivery/dashboard', icon: Truck, color: 'bg-blue-50 text-blue-700 border-blue-200' },
    { label: '09. Installation & Services', to: '/installation/dashboard', icon: Wrench, color: 'bg-violet-50 text-violet-700 border-violet-200' },
    { label: '10-Dept Workflow', to: '/departments/workflow', icon: Compass, color: 'bg-indigo-50 text-indigo-700 border-indigo-200' }
  ];

  return (
    <div
      className="bg-white rounded-2xl overflow-hidden shadow-xs"
      style={{ border: '1px solid #DCE7F3', boxShadow: '0 3px 8px rgba(15, 55, 100, 0.05)' }}
    >
      {/* Header + Quick Team Consoles */}
      <div className="px-6 py-5 border-b space-y-4" style={{ borderColor: '#EAF0F7' }}>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center space-x-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-700">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold" style={{ color: '#102B50' }}>
                All Teams Live Work &amp; PDF Monitor
              </h2>
              <p className="text-xs font-medium" style={{ color: '#526783' }}>
                Real-time visibility across Engineering, Stock Admin, Accountant, and Manufacturing &amp; Production
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={fetchMonitorData}
            className="inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer self-start sm:self-auto"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Live Status</span>
          </button>
        </div>

        {/* Team Console Shortcuts */}
        <div className="flex flex-wrap gap-2">
          {teamShortcuts.map((t) => {
            const Icon = t.icon;
            return (
              <Link
                key={t.to}
                to={t.to}
                className={`inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border hover:opacity-90 transition-opacity ${t.color}`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </Link>
            );
          })}
        </div>
      </div>

      {/* Live Cross-Team Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b font-bold uppercase text-[11px] tracking-wider" style={{ background: '#EDF4FC', color: '#17365D', borderColor: '#DCE7F3' }}>
              <th className="py-3.5 px-4">Project &amp; Client</th>
              <th className="py-3.5 px-4">Current Stage</th>
              <th className="py-3.5 px-4">Engineering Drawing</th>
              <th className="py-3.5 px-4">Stock Admin &amp; Accountant</th>
              <th className="py-3.5 px-4">Manufacturing &amp; Production</th>
              <th className="py-3.5 px-4">07. Quality &amp; Testing</th>
              <th className="py-3.5 px-4">08. Dispatch &amp; Delivery</th>
              <th className="py-3.5 px-4">09. Installation &amp; Services</th>
              <th className="py-3.5 px-4 text-right">Monitor</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {projects.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-slate-400 font-semibold">
                  {loading ? 'Loading team progress...' : 'No active project workflows found.'}
                </td>
              </tr>
            ) : (
              projects.map((wf) => {
                const draw = wf.drawingOADetails || {};
                const audit = wf.stockAuditDetails || {};
                const job = jobsMap[String(wf._id)];
                const qc = qcMap[String(wf._id)];
                const del = delMap[String(wf._id)];
                const inst = instMap[String(wf._id)];
                const amc = amcMap[String(wf._id)];
                const supportCount = amc ? (amc.totalSupportCount || amc.supportLogs?.length || 0) : 0;
                const clientName = wf.enquiryId?.clientId?.companyName || wf.enquiryId?.clientSnapshot?.companyName || '—';
                const projectTitle = wf.enquiryId?.project?.projectName || wf.enquiryId?.project?.title || 'Switchgear Project';
                const openNotes = (job?.notes || []).filter((n) => !n.isResolved).length;

                return (
                  <tr key={wf._id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 px-4">
                      {(wf.jobId || wf.enquiryId?.jobId) && (
                        <span className="inline-block mb-1 px-2 py-0.5 rounded bg-indigo-600 text-white font-mono font-black text-[11px]">
                          {wf.jobId || wf.enquiryId?.jobId}
                        </span>
                      )}
                      <div className="font-mono font-bold text-slate-600 text-[11px]">{wf.projectTrackingId}</div>
                      <div className="font-bold text-slate-800 mt-0.5">{projectTitle}</div>
                      <div className="text-[11px] text-slate-500">Client: {clientName}</div>
                    </td>

                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-block whitespace-nowrap px-2.5 py-0.5 rounded-md font-bold border ${
                          (wf.overallStatus || '').includes('Returned') || (wf.overallStatus || '').includes('Rejected')
                            ? 'bg-rose-50 text-rose-800 border-rose-200'
                            : 'bg-blue-50 text-blue-800 border-blue-200'
                        }`}
                      >
                        Stage {wf.currentDepartmentSequence}/10 • {wf.currentDepartmentCode}
                      </span>
                      <div
                        className={`text-[11px] mt-1 font-semibold ${
                          (wf.overallStatus || '').includes('Returned') || (wf.overallStatus || '').includes('Rejected')
                            ? 'text-rose-700'
                            : 'text-slate-500'
                        }`}
                      >
                        {wf.overallStatus}
                      </div>
                      {wf.rejectionRemarks && (
                        <div className="text-[10px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded px-2 py-0.5 mt-1 max-w-[190px] truncate" title={wf.rejectionRemarks}>
                          Note: {wf.rejectionRemarks}
                        </div>
                      )}
                    </td>

                    <td className="py-3.5 px-4 space-y-1">
                      <div className="font-bold text-slate-800">{draw.adminVerificationStatus || 'Pending Upload'}</div>
                      {draw.drawingPdfUrl && (
                        <a
                          href={getFileUrl(draw.drawingPdfUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center space-x-1 text-[11px] font-bold text-blue-600 hover:underline"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>Drawing PDF</span>
                        </a>
                      )}
                    </td>

                    <td className="py-3.5 px-4 space-y-1">
                      <div className="font-bold text-slate-800">{audit.stockAuditStatus || 'Pending Upload'}</div>
                      {audit.stockAuditPdfUrl && (
                        <a
                          href={getFileUrl(audit.stockAuditPdfUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center space-x-1 text-[11px] font-bold text-emerald-700 hover:underline"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>Stock PDF</span>
                        </a>
                      )}
                    </td>

                    <td className="py-3.5 px-4">
                      {wf.assemblyDetails?.sentAt && (
                        <div className="mb-2 p-2 rounded-lg bg-orange-50 border border-orange-200 space-y-0.5">
                          <div className="font-black text-orange-800 text-[11px]">
                            Assembly: {wf.assemblyDetails.status || 'Pending Assembly'}
                          </div>
                          {wf.assemblyDetails.updatedByName && (
                            <div className="text-[10px] text-slate-500">
                              By: {wf.assemblyDetails.updatedByName}
                            </div>
                          )}
                          {wf.assemblyDetails.remarks && (
                            <div className="text-[11px] font-bold text-slate-800">
                              "{wf.assemblyDetails.remarks}"
                            </div>
                          )}
                        </div>
                      )}
                      {job ? (
                        <div className="space-y-1.5 min-w-[170px]">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-black text-orange-700">{job.jobNumber}</span>
                            <span className="font-bold text-slate-700">{job.overallProgressPercent || 0}%</span>
                          </div>
                          <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-blue-600 to-emerald-500"
                              style={{ width: `${job.overallProgressPercent || 0}%` }}
                            />
                          </div>
                          <div className="text-[11px] text-slate-600 flex flex-wrap gap-x-2">
                            <span>Status: <strong>{job.status}</strong></span>
                            <span>• Mat: <strong>{job.materialsReceived}</strong></span>
                            {openNotes > 0 && (
                              <span className="text-rose-600 font-bold">• {openNotes} Note{openNotes > 1 ? 's' : ''}</span>
                            )}
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-400 font-semibold">Not Yet Dispatched</span>
                      )}
                    </td>

                    <td className="py-3.5 px-4">
                      {wf.qcDetails?.updatedAt ? (
                        <div className="space-y-1 min-w-[140px]">
                          <div className="font-black text-teal-800 text-[11px]">
                            QC: {wf.qcDetails.status}
                          </div>
                          {wf.qcDetails.updatedByName && (
                            <div className="text-[10px] text-slate-500">By: {wf.qcDetails.updatedByName}</div>
                          )}
                          {wf.qcDetails.remarks && (
                            <div className="text-[11px] font-bold text-slate-800">"{wf.qcDetails.remarks}"</div>
                          )}
                        </div>
                      ) : qc ? (
                        <div className="space-y-1 min-w-[140px]">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-black text-teal-700">{qc.qcNumber}</span>
                            <span className="font-bold text-slate-700">{qc.overallPassPercent || 0}%</span>
                          </div>
                          <div className="text-[11px] font-semibold text-slate-700">{qc.status}</div>
                        </div>
                      ) : (
                        <span className="text-slate-400 font-semibold">Pending Mfg</span>
                      )}
                    </td>

                    <td className="py-3.5 px-4">
                      {del ? (
                        <div className="space-y-1 min-w-[180px]">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-black text-blue-700">{del.dispatchNumber}</span>
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-800 border border-blue-200">
                              {del.status}
                            </span>
                          </div>
                          {(del.transporterName || del.vehicleNumber || del.lrDocketNumber) && (
                            <div className="text-[11px] text-slate-600 space-y-0.5">
                              {del.transporterName && <div>Transporter: <strong>{del.transporterName}</strong></div>}
                              {del.vehicleNumber && <div>Vehicle: <strong className="font-mono">{del.vehicleNumber}</strong></div>}
                              {del.lrDocketNumber && <div>LR/Docket: <strong className="font-mono">{del.lrDocketNumber}</strong></div>}
                            </div>
                          )}
                          {del.deliveryRemarks && (
                            <div className="text-[11px] text-slate-500 italic">Note: {del.deliveryRemarks}</div>
                          )}
                          {del.deliveryPdfUrl && (
                            <a
                              href={getFileUrl(del.deliveryPdfUrl)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center space-x-1 text-[11px] font-bold text-blue-600 hover:underline"
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span>Delivery PDF</span>
                            </a>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400 font-semibold">Pending QC</span>
                      )}
                    </td>

                    <td className="py-3.5 px-4">
                      {inst ? (
                        <div className="space-y-1 min-w-[165px]">
                          <div className="font-mono font-black text-violet-700">{inst.serviceJobNumber}</div>
                          {['Handover Completed', 'Under AMC', 'Closed'].includes(inst.status) ? (
                            <>
                              <div className="text-[11px] font-bold text-emerald-700">Handover Completed (Project Ended)</div>
                              {amc ? (
                                <div className="space-y-1 pt-0.5">
                                  <div className="text-[10px] font-bold text-purple-700">
                                    {amc.serviceContractNumber} &bull;{' '}
                                    {amc.serviceStatus === 'Expired / Closed' ? 'Warranty Completed / Closed' : amc.serviceStatus}
                                  </div>
                                  <div className="text-[10px] text-slate-500">
                                    Warranty:{' '}
                                    {amc.warrantyStartDate ? new Date(amc.warrantyStartDate).toLocaleDateString() : '—'}
                                    {' → '}
                                    {amc.warrantyEndDate ? new Date(amc.warrantyEndDate).toLocaleDateString() : '—'}
                                  </div>
                                  {amc.amcSchedule?.nextVisitDate && (
                                    <div className="text-[10px] text-slate-500">
                                      Next Visit: {new Date(amc.amcSchedule.nextVisitDate).toLocaleDateString()} ({amc.amcSchedule.visitStatus || 'Scheduled'})
                                    </div>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => setSelectedContract(amc)}
                                    className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-black bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 cursor-pointer"
                                  >
                                    Support Done: {supportCount}x (View All)
                                  </button>
                                </div>
                              ) : (
                                <div className="text-[10px] font-bold text-purple-700">
                                  {inst.amcSchedule?.isAmcActive ? 'Under AMC (Separate)' : 'Active Warranty (1+ Yr)'}
                                </div>
                              )}
                            </>
                          ) : (
                            <div className="text-[11px] font-semibold text-slate-700">{inst.status}</div>
                          )}
                          {(wf.installationDetails?.remarks || inst.remarks) && (
                            <div className="mt-1 px-2 py-0.5 rounded-md bg-amber-200 text-slate-950 font-black text-[10px] border border-amber-400 inline-block">
                              {wf.installationDetails?.remarks || inst.remarks}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400 font-semibold">Pending Delivery</span>
                      )}
                    </td>

                    <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-2">
                      <Link
                        to={`/projects/tracking/${wf.projectTrackingId}`}
                        className="inline-flex items-center px-2.5 py-1.5 rounded-lg font-bold bg-slate-100 hover:bg-slate-200 text-slate-700"
                      >
                        <span>Timeline</span>
                      </Link>
                      {del && (
                        <Link
                          to="/delivery/dashboard"
                          className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg font-bold bg-blue-600 hover:bg-blue-700 text-white"
                        >
                          <span>Delivery</span>
                          <ArrowRight className="w-3 h-3" />
                        </Link>
                      )}
                      {job && !del && (
                        <Link
                          to="/manufacturing/dashboard"
                          className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg font-bold bg-orange-600 hover:bg-orange-700 text-white"
                        >
                          <span>Production</span>
                          <ArrowRight className="w-3 h-3" />
                        </Link>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Admin After-Sales Support Activity & History Modal */}
      {selectedContract && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-3xl w-full max-h-[85vh] flex flex-col overflow-hidden">
            <div className="p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <div className="flex items-center space-x-2">
                  <span className="px-2.5 py-1 rounded-lg text-xs font-black bg-emerald-700 text-white">
                    {selectedContract.serviceContractNumber}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200">
                    {selectedContract.projectTrackingId}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg text-xs font-black bg-indigo-50 text-indigo-700 border border-indigo-200">
                    Total Support Done: {selectedContract.totalSupportCount || selectedContract.supportLogs?.length || 0} times
                  </span>
                </div>
                <p className="text-xs font-semibold text-slate-500 mt-1.5">
                  Site: {selectedContract.siteLocation || '—'} &bull; Status:{' '}
                  {selectedContract.serviceStatus === 'Expired / Closed'
                    ? 'Warranty Completed / Closed'
                    : selectedContract.serviceStatus}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedContract(null)}
                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-200 hover:bg-slate-300 text-slate-800 cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Contract Status</span>
                  <span className="font-bold text-slate-800">
                    {selectedContract.serviceStatus === 'Expired / Closed'
                      ? 'Warranty Completed / Closed'
                      : selectedContract.serviceStatus}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Warranty Period</span>
                  <span className="font-bold text-slate-800">
                    {selectedContract.warrantyStartDate ? new Date(selectedContract.warrantyStartDate).toLocaleDateString() : '—'}
                    {' → '}
                    {selectedContract.warrantyEndDate ? new Date(selectedContract.warrantyEndDate).toLocaleDateString() : '—'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Next Visit</span>
                  <span className="font-bold text-slate-800">
                    {selectedContract.amcSchedule?.nextVisitDate
                      ? new Date(selectedContract.amcSchedule.nextVisitDate).toLocaleDateString()
                      : 'Not Scheduled'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Visit Type &amp; Status</span>
                  <span className="font-bold text-slate-800">
                    {selectedContract.amcSchedule?.visitType || 'PM'} &bull; {selectedContract.amcSchedule?.visitStatus || 'Scheduled'}
                  </span>
                </div>
              </div>
              <div>
                <h4 className="text-[11px] font-black uppercase text-slate-500 mb-2">
                  Complete Support Activity History (What Was Done)
                </h4>
                {(selectedContract.supportLogs || []).length === 0 ? (
                  <p className="text-slate-400 font-semibold py-2">No support activities logged yet.</p>
                ) : (
                  <div className="space-y-2">
                    {selectedContract.supportLogs.map((log, idx) => (
                      <div key={log._id || idx} className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded-md font-black bg-indigo-700 text-white text-[11px]">
                              #{log.visitNumber}
                            </span>
                            <span className="font-bold text-slate-900">{log.supportType}</span>
                            <span className="text-slate-500">
                              {log.supportDate ? new Date(log.supportDate).toLocaleDateString() : ''}
                            </span>
                          </div>
                          <span className="text-[11px] font-semibold text-slate-500">
                            Updated by: {log.loggedBy || log.technicianName || 'Service Team'}
                          </span>
                        </div>
                        <p className="text-slate-800 font-semibold">{log.workDone}</p>
                        {log.outcome && (
                          <p className="text-[11px] text-emerald-700 font-bold">Outcome: {log.outcome}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
