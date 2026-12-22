export const CUSTOMER_TYPES = ['Firm', 'Tender', 'Budgetary'];

export const CUSTOMER_TYPE_PRIORITY_MAP = {
  Firm: 100,
  Tender: 50,
  Budgetary: 80
};

/**
 * Authoritative backend mapping from Customer Type -> Project Priority (%).
 * Never trusts client-supplied priority values for mapped customer types.
 */
export const resolveProjectPriority = (customerType, fallbackPriority = 100) => {
  if (!customerType) return fallbackPriority;
  const trimmed = String(customerType).trim();
  if (Object.prototype.hasOwnProperty.call(CUSTOMER_TYPE_PRIORITY_MAP, trimmed)) {
    return CUSTOMER_TYPE_PRIORITY_MAP[trimmed];
  }
  const num = Number(fallbackPriority);
  if (Number.isFinite(num) && num >= 0 && num <= 100) {
    return num;
  }
  return 100;
};
