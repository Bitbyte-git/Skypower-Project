export const CUSTOMER_TYPES = ['Firm', 'Tender', 'Budgetary'];

export const CUSTOMER_TYPE_PRIORITY_MAP = {
  Firm: 100,
  Tender: 50,
  Budgetary: 80
};

export const getPriorityForCustomerType = (customerType, fallback = 100) => {
  if (!customerType) return fallback;
  const trimmed = String(customerType).trim();
  if (Object.prototype.hasOwnProperty.call(CUSTOMER_TYPE_PRIORITY_MAP, trimmed)) {
    return CUSTOMER_TYPE_PRIORITY_MAP[trimmed];
  }
  const num = Number(fallback);
  return Number.isFinite(num) && num >= 0 && num <= 100 ? num : 100;
};

export const getPriorityBadgeStyle = (priority) => {
  const p = Number(priority ?? 100);
  if (p >= 90) return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  if (p >= 70) return 'bg-amber-50 text-amber-700 border-amber-200';
  return 'bg-sky-50 text-sky-700 border-sky-200';
};
