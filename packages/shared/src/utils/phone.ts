/**
 * Canonical form for phone numbers, so the same person is found whether they typed
 * "0712 345 678", "+40 712-345-678" or "0040712345678". Romanian numbers become E.164
 * (+40…); anything else keeps its digits and a leading "+".
 */
export const normalizePhoneNumber = (phone: string) => {
  const compact = phone.trim().replace(/[^\d+]/g, '');
  const international = compact.startsWith('00') ? `+${compact.slice(2)}` : compact;

  if (/^0\d{9}$/.test(international)) {
    return `+40${international.slice(1)}`;
  }

  if (/^40\d{9}$/.test(international)) {
    return `+${international}`;
  }

  return international;
};
