export interface CommissionRule {
  service_name: string | null;
  config_type: 'percentage' | 'fixed';
  rate: number;
  fixed_fee: number;
}

const MESSAGES: Record<string, string> = {
  JOB_TAKEN: 'Another technician accepted this job first.',
  TOO_MANY_JOBS: 'You already have 3 open jobs. Finish one before you accept another.',
  OFF_DUTY: 'Switch on duty before you accept a job.',
  NOT_APPROVED: 'Your account cannot accept jobs right now.',
  NOT_YOUR_JOB: 'This job is no longer yours. Refresh to see your current jobs.',
  BAD_AMOUNT: 'Enter the full bill in rupees.',
  BAD_METHOD: 'Choose cash or UPI.',
  BILL_CHANGED: 'This bill has changed. Refresh to see the latest amount.',
  ALREADY_PAID: 'The money for this job is already recorded.',
  BAD_REASON: 'Tell us in a few words what is wrong with the bill.',
};

export function jobError(message = ''): string {
  const code = Object.keys(MESSAGES).find((c) => message.includes(c));
  return code ? MESSAGES[code] : 'That was not saved. Check your internet and try again.';
}

/** What Nivaro takes from one bill. The database works out the saved amount with the same rule. */
export function commissionFor(bill: number, service: string, rules: CommissionRule[]): number | null {
  const rule = rules.find((r) => r.service_name === service) ?? rules.find((r) => r.service_name === null);
  if (!rule) return null;
  return rule.config_type === 'percentage'
    ? Math.round((bill * Number(rule.rate)) / 100)
    : Math.min(Number(rule.fixed_fee), bill);
}
