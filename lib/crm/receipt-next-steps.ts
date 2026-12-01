/**
 * "What happens next" on a customer's payment receipt. What a customer wants to know after paying
 * depends on where the job stands:
 * - this invoice still has a balance: how to pay the rest;
 * - a deposit or progress payment on a job with more to bill: when the work starts or continues;
 * - the whole job is paid: that they are done, where their records are, and how to say thanks.
 */
export interface ReceiptJobState {
  businessName: string;
  /** Left on this invoice after the payment. */
  invoiceBalanceCents: number;
  /** The approved estimate this invoice bills, when there is one. */
  estimateTotalCents: number | null;
  /** Every invoice made from that estimate, this one included. */
  estimateBilledCents: number;
  /** True when this invoice is the first one made from the estimate (the deposit). */
  firstInvoiceOfJob: boolean;
  /** A project was made for the estimate. */
  hasProject: boolean;
}

const money = (cents: number) => (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });

export function receiptNextSteps(job: ReceiptJobState): string[] {
  const pro = job.businessName;
  if (job.invoiceBalanceCents > 0) {
    return [
      `${money(job.invoiceBalanceCents)} is left on this invoice. Pay it anytime with the button below.`,
      `Questions about the balance? Reply to this email and ${pro} will get back to you.`,
    ];
  }
  const leftToBill = job.estimateTotalCents != null ? Math.max(0, job.estimateTotalCents - job.estimateBilledCents) : 0;
  if (job.estimateTotalCents != null && leftToBill > 0) {
    if (job.firstInvoiceOfJob) {
      return [
        `Your deposit is in, and your spot on ${pro}'s schedule is held.`,
        job.hasProject
          ? `${pro} will confirm the start date and anything they need from you (access, gate code, parking).`
          : `${pro} will contact you to set the start date and confirm access to the property.`,
        `The rest (${money(leftToBill)}) is billed as the work is done. You will get each invoice by email.`,
      ];
    }
    return [
      'Thank you, the work keeps going as planned.',
      `${money(leftToBill)} is left on the job. ${pro} will send the next invoice when the next part is done.`,
    ];
  }
  return [
    'Your job is paid in full. Thank you!',
    'Keep this receipt. Your invoices, photos and warranty stay in your records with House Pros Hub.',
    `Happy with the work? A review or a referral to a neighbor helps ${pro} the most.`,
  ];
}
