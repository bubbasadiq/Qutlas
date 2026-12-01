export const ENQUIRY_STATUSES = ['new', 'reviewing', 'quoted', 'approved', 'in_production', 'completed', 'cancelled'] as const;

export type EnquiryStatus = (typeof ENQUIRY_STATUSES)[number];

export function isEnquiryStatus(value: unknown): value is EnquiryStatus {
  return typeof value === 'string' && ENQUIRY_STATUSES.some((status) => status === value);
}
