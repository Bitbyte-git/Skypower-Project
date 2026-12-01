import React from 'react';
import { Link } from 'react-router-dom';

const TONE_MAP = {
  amber: {
    border: 'border-amber-300',
    ring: 'ring-2 ring-amber-400/60 bg-amber-50/40',
    text: 'text-amber-700',
    count: 'text-amber-800',
    dot: 'bg-amber-500',
    badge: 'bg-amber-100 text-amber-800 border-amber-300',
    hover: 'hover:border-amber-400 hover:shadow-amber-100/80'
  },
  rose: {
    border: 'border-rose-300',
    ring: 'ring-2 ring-rose-400/60 bg-rose-50/40',
    text: 'text-rose-700',
    count: 'text-rose-800',
    dot: 'bg-rose-500',
    badge: 'bg-rose-100 text-rose-800 border-rose-300',
    hover: 'hover:border-rose-400 hover:shadow-rose-100/80'
  },
  emerald: {
    border: 'border-emerald-300',
    ring: 'ring-2 ring-emerald-400/60 bg-emerald-50/40',
    text: 'text-emerald-700',
    count: 'text-emerald-800',
    dot: 'bg-emerald-500',
    badge: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    hover: 'hover:border-emerald-400 hover:shadow-emerald-100/80'
  },
  blue: {
    border: 'border-sky-300',
    ring: 'ring-2 ring-sky-400/60 bg-sky-50/40',
    text: 'text-sky-700',
    count: 'text-sky-800',
    dot: 'bg-sky-500',
    badge: 'bg-sky-100 text-sky-800 border-sky-300',
    hover: 'hover:border-sky-400 hover:shadow-sky-100/80'
  },
  indigo: {
    border: 'border-indigo-300',
    ring: 'ring-2 ring-indigo-400/60 bg-indigo-50/40',
    text: 'text-indigo-700',
    count: 'text-indigo-800',
    dot: 'bg-indigo-500',
    badge: 'bg-indigo-100 text-indigo-800 border-indigo-300',
    hover: 'hover:border-indigo-400 hover:shadow-indigo-100/80'
  },
  violet: {
    border: 'border-violet-300',
    ring: 'ring-2 ring-violet-400/60 bg-violet-50/40',
    text: 'text-violet-700',
    count: 'text-violet-800',
    dot: 'bg-violet-500',
    badge: 'bg-violet-100 text-violet-800 border-violet-300',
    hover: 'hover:border-violet-400 hover:shadow-violet-100/80'
  },
  slate: {
    border: 'border-slate-200',
    ring: 'ring-1 ring-slate-300 bg-white',
    text: 'text-slate-600',
    count: 'text-slate-900',
    dot: 'bg-slate-500',
    badge: 'bg-slate-100 text-slate-700 border-slate-200',
    hover: 'hover:border-slate-300 hover:shadow-slate-100/80'
  }
};

/**
 * Reusable KPI card that highlights pending work (`needsAction && count > 0`)
 * with a pulsing indicator, ring highlight, and hover guidance tooltip/hint.
 */
export const ActionKpiCard = ({
  title,
  count = 0,
  subtitle = '',
  actionHint = '',
  needsAction = false,
  tone = 'slate',
  icon: Icon,
  active = false,
  onClick,
  to
}) => {
  const t = TONE_MAP[tone] || TONE_MAP.slate;
  const isUrgent = Boolean(needsAction && Number(count) > 0);
  const isEmpty = Number(count) === 0;

  const baseClass = [
    'group relative rounded-2xl border p-4 text-left transition-all duration-200 flex flex-col justify-between',
    onClick || to ? 'cursor-pointer hover:-translate-y-1 hover:shadow-lg' : '',
    isUrgent
      ? `${t.border} ${t.ring} ${t.hover} shadow-sm`
      : active
      ? `${t.border} ring-2 ring-slate-900/20 bg-white shadow-sm`
      : isEmpty
      ? 'border-slate-200 bg-white/80 opacity-75 hover:opacity-100 hover:border-slate-300'
      : `border-slate-200 bg-white ${t.hover} shadow-xs`
  ].join(' ');

  const content = (
    <>
      <div className="flex items-center justify-between gap-2 min-w-0">
        <span className={`text-[11px] font-black uppercase tracking-wider leading-tight truncate ${isUrgent ? t.text : 'text-slate-500'}`}>
          {title}
        </span>
        <div className="flex items-center space-x-1.5 shrink-0">
          {isUrgent && (
            <span className="relative flex h-2.5 w-2.5" title="Work pending now">
              <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${t.dot}`} />
              <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${t.dot}`} />
            </span>
          )}
          {Icon && <Icon className={`w-4 h-4 ${isUrgent ? t.text : 'text-slate-400 group-hover:scale-110 transition-transform'}`} />}
        </div>
      </div>

      <div className={`text-2xl font-black mt-1.5 font-mono ${isUrgent ? t.count : isEmpty ? 'text-slate-400' : 'text-slate-900'}`}>
        {count}
      </div>

      <div className="mt-2 flex items-center justify-between gap-1.5 min-h-[20px]">
        <span className={`text-[11px] font-semibold truncate ${isUrgent ? t.text : 'text-slate-500'}`}>
          {subtitle}
        </span>
        {isUrgent ? (
          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border shrink-0 ${t.badge}`}>
            Do Now
          </span>
        ) : active ? (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-900 text-white shrink-0">
            Active
          </span>
        ) : null}
      </div>

      {actionHint && (
        <div className="mt-1.5 text-[10px] font-bold text-slate-500 truncate opacity-0 max-h-0 overflow-hidden group-hover:opacity-100 group-hover:max-h-6 transition-all duration-200">
          {actionHint} &rarr;
        </div>
      )}
    </>
  );

  if (to) {
    return (
      <Link to={to} title={actionHint || title} className={baseClass}>
        {content}
      </Link>
    );
  }

  if (onClick) {
    return (
      <button type="button" onClick={onClick} title={actionHint || title} className={baseClass}>
        {content}
      </button>
    );
  }

  return (
    <div title={actionHint || title} className={baseClass}>
      {content}
    </div>
  );
};
