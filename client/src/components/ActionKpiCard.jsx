import React from 'react';
import { Link } from 'react-router-dom';

const TONE_MAP = {
  amber: {
    border: 'border-amber-300',
    softBg: 'bg-gradient-to-br from-amber-200/80 via-amber-100 to-orange-50',
    ring: 'ring-2 ring-amber-500/70 bg-gradient-to-br from-amber-200 via-amber-100 to-orange-50',
    text: 'text-amber-900',
    count: 'text-amber-950',
    dot: 'bg-amber-600',
    badge: 'bg-amber-200 text-amber-950 border-amber-400',
    hover: 'hover:border-amber-400 hover:shadow-amber-200/70'
  },
  rose: {
    border: 'border-rose-300',
    softBg: 'bg-gradient-to-br from-rose-200/80 via-rose-100 to-red-50',
    ring: 'ring-2 ring-rose-500/70 bg-gradient-to-br from-rose-200 via-rose-100 to-red-50',
    text: 'text-rose-900',
    count: 'text-rose-950',
    dot: 'bg-rose-600',
    badge: 'bg-rose-200 text-rose-950 border-rose-400',
    hover: 'hover:border-rose-400 hover:shadow-rose-200/70'
  },
  emerald: {
    border: 'border-emerald-300',
    softBg: 'bg-gradient-to-br from-emerald-200/80 via-emerald-100 to-teal-50',
    ring: 'ring-2 ring-emerald-500/70 bg-gradient-to-br from-emerald-200 via-emerald-100 to-teal-50',
    text: 'text-emerald-900',
    count: 'text-emerald-950',
    dot: 'bg-emerald-600',
    badge: 'bg-emerald-200 text-emerald-950 border-emerald-400',
    hover: 'hover:border-emerald-400 hover:shadow-emerald-200/70'
  },
  blue: {
    border: 'border-sky-300',
    softBg: 'bg-gradient-to-br from-sky-200/80 via-sky-100 to-blue-50',
    ring: 'ring-2 ring-sky-500/70 bg-gradient-to-br from-sky-200 via-sky-100 to-blue-50',
    text: 'text-sky-900',
    count: 'text-sky-950',
    dot: 'bg-sky-600',
    badge: 'bg-sky-200 text-sky-950 border-sky-400',
    hover: 'hover:border-sky-400 hover:shadow-sky-200/70'
  },
  indigo: {
    border: 'border-indigo-300',
    softBg: 'bg-gradient-to-br from-indigo-200/80 via-indigo-100 to-blue-50',
    ring: 'ring-2 ring-indigo-500/70 bg-gradient-to-br from-indigo-200 via-indigo-100 to-blue-50',
    text: 'text-indigo-900',
    count: 'text-indigo-950',
    dot: 'bg-indigo-600',
    badge: 'bg-indigo-200 text-indigo-950 border-indigo-400',
    hover: 'hover:border-indigo-400 hover:shadow-indigo-200/70'
  },
  violet: {
    border: 'border-violet-300',
    softBg: 'bg-gradient-to-br from-violet-200/80 via-purple-100 to-fuchsia-50',
    ring: 'ring-2 ring-violet-500/70 bg-gradient-to-br from-violet-200 via-purple-100 to-fuchsia-50',
    text: 'text-violet-900',
    count: 'text-violet-950',
    dot: 'bg-violet-600',
    badge: 'bg-violet-200 text-violet-950 border-violet-400',
    hover: 'hover:border-violet-400 hover:shadow-violet-200/70'
  },
  slate: {
    border: 'border-slate-300',
    softBg: 'bg-gradient-to-br from-slate-200/80 via-slate-100 to-white',
    ring: 'ring-1 ring-slate-400 bg-slate-100',
    text: 'text-slate-800',
    count: 'text-slate-950',
    dot: 'bg-slate-600',
    badge: 'bg-slate-200 text-slate-800 border-slate-300',
    hover: 'hover:border-slate-400 hover:shadow-slate-200/70'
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
      ? `${t.border} ${t.softBg} ring-2 ring-slate-900/20 shadow-sm`
      : isEmpty
      ? `${t.border} ${t.softBg} ${t.hover} shadow-2xs`
      : `${t.border} ${t.softBg} ${t.hover} shadow-xs`
  ].join(' ');

  const content = (
    <>
      <div className="flex items-center justify-between gap-2 min-w-0">
        <span className={`text-[11px] font-black uppercase tracking-wider leading-tight truncate ${t.text}`}>
          {title}
        </span>
        <div className="flex items-center space-x-1.5 shrink-0">
          {isUrgent && (
            <span className="relative flex h-2.5 w-2.5" title="Work pending now">
              <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${t.dot}`} />
              <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${t.dot}`} />
            </span>
          )}
          {Icon && <Icon className={`w-4 h-4 ${t.text} group-hover:scale-110 transition-transform`} />}
        </div>
      </div>

      <div className={`text-2xl font-black mt-1.5 font-mono ${t.count}`}>
        {count}
      </div>

      <div className="mt-2 flex items-center justify-between gap-1.5 min-h-[20px]">
        <span className={`text-[11px] font-semibold truncate ${t.text} opacity-80`}>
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
