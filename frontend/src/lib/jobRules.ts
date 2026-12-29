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
  BAD_AMOUNT: 'Enter the amount the customer paid, in rupees.',
  BAD_PRICE: 'Enter the price in rupees.',
  NOT_HIGHER: 'The customer already approved this much. You can finish for less without asking again.',
  NO_CUSTOMER: 'This booking has no customer account. Call Nivaro before you start.',
  NO_PRICE: 'Send the price and wait for the customer to agree first.',
  PRICE_WAITING: 'The customer has not answered the new price yet.',
  ABOVE_PRICE: 'The bill cannot be more than the price the customer approved.',
  PRICE_CHANGED: 'The price has changed. Check the new one and answer again.',
  BAD_MINUTES: 'Choose how long you will take.',
  NOT_ON_THE_WAY: 'Tap "I am on the way" first.',
  BAD_METHOD: 'Choose cash or UPI.',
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
