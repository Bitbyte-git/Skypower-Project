import React, { useState, useEffect, useCallback } from 'react';
import api from '../api/client';
import { ENDPOINTS } from '../api/endpoints';
import { MessageSquareWarning, CheckCircle2, RefreshCw } from 'lucide-react';

const TEAM_LABELS = {
  MANUFACTURING: 'Manufacturing & Production',
  STOCK_ADMIN: 'Stock Admin / Stores',
  ACCOUNTANT: 'Accountant / Finance',
  ENGINEERING: 'Engineering & Drawing',
  ADMIN: 'Executive Admin',
  GENERAL: 'General / All Teams'
};

export const ManufacturingTeamNotesBanner = () => {
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchNotes = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get(ENDPOINTS.MANUFACTURING.TEAM_NOTES);
      setNotes((res?.notes || []).filter((n) => !n.isResolved));
    } catch (err) {
      // ignore if role doesn't have notes
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchNotes();
    const timer = setInterval(fetchNotes, 15000);
    return () => clearInterval(timer);
  }, [fetchNotes]);

  const handleResolve = async (note) => {
    try {
      if (note.sourceType === 'QUALITY' && note.inspectionId) {
        await api.put(ENDPOINTS.QUALITY.RESOLVE_NOTE(note.inspectionId, note._id));
      } else {
        await api.put(ENDPOINTS.MANUFACTURING.RESOLVE_NOTE(note.jobId, note._id));
      }
      fetchNotes();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to resolve note.');
    }
  };

  if (loading && notes.length === 0) return null;
  if (notes.length === 0) return null;

  return (
    <div className="bg-rose-50/70 border border-rose-200 rounded-2xl p-4 space-y-3 shadow-xs">
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-2 text-rose-900">
          <MessageSquareWarning className="w-5 h-5 text-rose-600 shrink-0" />
          <h3 className="text-xs font-black uppercase tracking-wider">
            Manufacturing &amp; Production Notes ({notes.length} Open)
          </h3>
        </div>
        <button
          type="button"
          onClick={fetchNotes}
          className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white hover:bg-rose-100 text-rose-700 border border-rose-200 cursor-pointer"
        >
          <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      <div className="space-y-2">
        {notes.map((n) => (
          <div
            key={n._id}
            className="bg-white rounded-xl border border-rose-200/80 p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
          >
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2 py-0.5 rounded-md font-black bg-slate-900 text-white text-[11px]">
                  {n.jobNumber}
                </span>
                <span className="px-2 py-0.5 rounded-md font-bold bg-blue-50 text-blue-700 border border-blue-200 text-[11px]">
                  {n.projectTrackingId}
                </span>
                <span className="px-2 py-0.5 rounded-md font-bold bg-rose-100 text-rose-800 text-[11px]">
                  To: {TEAM_LABELS[n.targetTeam] || n.targetTeam}
                </span>
                {n.isReassignment && (
                  <span className="px-2 py-0.5 rounded-md font-bold bg-rose-600 text-white text-[11px]">
                    Work Reassigned
                  </span>
                )}
                <span className="text-[11px] text-slate-500">
                  by <strong>{n.addedByName}</strong> • {new Date(n.addedAt).toLocaleString()}
                </span>
              </div>
              <p className="text-slate-900 font-semibold">{n.content}</p>
            </div>
            <button
              type="button"
              onClick={() => handleResolve(n)}
              className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white shrink-0 cursor-pointer self-start sm:self-center"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Mark Resolved</span>
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
