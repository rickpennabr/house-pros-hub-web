/**
 * Every event type the Hub keeps, who does it and where it shows. Shared by the admin Hub timeline
 * (server loader) and its page (client), so it has no server imports.
 */
export type HubActor = 'customer' | 'pro' | 'admin' | 'system';
export type HubAudience = 'customer' | 'pro' | 'adminBell' | 'hub';

export type HubEventGroup =
  | 'accounts'
  | 'requests'
  | 'appointments'
  | 'estimates'
  | 'invoices'
  | 'projects'
  | 'places'
  | 'email';

export const HUB_GROUP_LABEL: Record<HubEventGroup, string> = {
  accounts: 'Accounts',
  requests: 'Job requests & leads',
  appointments: 'Appointments',
  estimates: 'Estimates',
  invoices: 'Invoices & payments',
  projects: 'Projects & maintenance',
  places: 'Homeowner places',
  email: 'Email',
};

export interface HubEventType {
  key: string;
  group: HubEventGroup;
  label: string;
  /** Who makes it happen. */
  actor: HubActor;
  /** Where it shows today: customer timeline, pro timeline (CRM portal), admin bell, Hub timeline. */
  seenBy: HubAudience[];
  /** Where it is stored. */
  source: string;
  /** A notable event: highlighted on the Hub timeline. */
  important?: boolean;
}

export const HUB_EVENT_TYPES: HubEventType[] = [
  // Accounts
  { key: 'signup_customer', group: 'accounts', label: 'Customer signed up', actor: 'customer', seenBy: ['adminBell', 'hub'], source: 'admin_notification_events', important: true },
  { key: 'signup_pro', group: 'accounts', label: 'Pro signed up (contractor, handyman, installer, realtor)', actor: 'pro', seenBy: ['adminBell', 'hub'], source: 'admin_notification_events', important: true },
  { key: 'business_created', group: 'accounts', label: 'Business profile created', actor: 'pro', seenBy: ['adminBell', 'hub'], source: 'admin_notification_events', important: true },
  { key: 'account_deleted', group: 'accounts', label: 'Account deleted', actor: 'customer', seenBy: ['adminBell', 'hub'], source: 'admin_notification_events', important: true },

  // Job requests & leads
  { key: 'estimate_request', group: 'requests', label: 'Estimate request sent to the Hub', actor: 'customer', seenBy: ['adminBell', 'hub'], source: 'estimates', important: true },
  { key: 'quick_fix', group: 'requests', label: 'Quick FIX repair sent to the Hub', actor: 'customer', seenBy: ['customer', 'adminBell', 'hub'], source: 'estimates', important: true },
  { key: 'lead_sent', group: 'requests', label: 'Job request sent to a pro', actor: 'admin', seenBy: ['pro', 'hub'], source: 'lead_referrals' },
  { key: 'lead_accepted', group: 'requests', label: 'Pro accepted a job request', actor: 'pro', seenBy: ['adminBell', 'hub'], source: 'lead_referrals', important: true },
  { key: 'lead_declined', group: 'requests', label: 'Pro declined a job request', actor: 'pro', seenBy: ['adminBell', 'hub'], source: 'lead_referrals' },
  { key: 'lead_expired', group: 'requests', label: 'Job request expired (pro never answered)', actor: 'system', seenBy: ['adminBell', 'hub'], source: 'lead_referrals' },

  // Appointments
  { key: 'appointment_booked', group: 'appointments', label: 'Appointment booked', actor: 'customer', seenBy: ['customer', 'pro', 'adminBell', 'hub'], source: 'pro_estimate_bookings', important: true },
  { key: 'appointment_cancelled', group: 'appointments', label: 'Appointment cancelled', actor: 'customer', seenBy: ['customer', 'pro', 'hub'], source: 'pro_estimate_bookings' },
  { key: 'appointment_done', group: 'appointments', label: 'Appointment done', actor: 'pro', seenBy: ['customer', 'pro', 'hub'], source: 'pro_estimate_bookings' },

  // Estimates (pro CRM)
  { key: 'estimate_created', group: 'estimates', label: 'Pro created an estimate', actor: 'pro', seenBy: ['pro', 'hub'], source: 'pro_crm_estimates' },
  { key: 'estimate_sent', group: 'estimates', label: 'Estimate emailed to the customer', actor: 'pro', seenBy: ['customer', 'pro', 'hub'], source: 'pro_crm_activity' },
  { key: 'estimate_viewed', group: 'estimates', label: 'Customer opened an estimate', actor: 'customer', seenBy: ['pro', 'hub'], source: 'pro_crm_activity' },
  { key: 'estimate_approved', group: 'estimates', label: 'Customer approved an estimate', actor: 'customer', seenBy: ['customer', 'pro', 'adminBell', 'hub'], source: 'pro_crm_estimates', important: true },
  { key: 'estimate_declined', group: 'estimates', label: 'Customer declined an estimate', actor: 'customer', seenBy: ['customer', 'pro', 'hub'], source: 'pro_crm_estimates' },

  // Invoices & payments
  { key: 'invoice_created', group: 'invoices', label: 'Pro created an invoice', actor: 'pro', seenBy: ['pro', 'hub'], source: 'pro_crm_invoices' },
  { key: 'invoice_sent', group: 'invoices', label: 'Invoice emailed to the customer', actor: 'pro', seenBy: ['customer', 'pro', 'hub'], source: 'pro_crm_document_events' },
  { key: 'invoice_viewed', group: 'invoices', label: 'Customer opened an invoice', actor: 'customer', seenBy: ['pro', 'hub'], source: 'pro_crm_activity' },
  { key: 'invoice_reminder', group: 'invoices', label: 'Payment reminder sent', actor: 'system', seenBy: ['customer', 'pro', 'hub'], source: 'pro_crm_document_events' },
  { key: 'invoice_cancelled', group: 'invoices', label: 'Invoice cancelled', actor: 'pro', seenBy: ['customer', 'pro', 'hub'], source: 'pro_crm_document_events' },
  { key: 'payment_received', group: 'invoices', label: 'Payment received', actor: 'customer', seenBy: ['customer', 'pro', 'hub'], source: 'pro_crm_invoice_payments', important: true },
  { key: 'payment_voided', group: 'invoices', label: 'Payment voided', actor: 'pro', seenBy: ['customer', 'pro', 'hub'], source: 'pro_crm_document_events' },
  { key: 'statement_sent', group: 'invoices', label: 'Statement emailed to the customer', actor: 'pro', seenBy: ['customer', 'pro', 'hub'], source: 'pro_crm_activity' },
  { key: 'files_sent', group: 'email', label: 'Files emailed to the customer (Send files)', actor: 'pro', seenBy: ['customer', 'pro', 'hub'], source: 'pro_crm_activity' },

  // Projects & maintenance
  { key: 'project_created', group: 'projects', label: 'Project started', actor: 'pro', seenBy: ['customer', 'pro', 'hub'], source: 'pro_crm_projects' },
  { key: 'project_finished', group: 'projects', label: 'Project finished', actor: 'pro', seenBy: ['customer', 'pro', 'hub'], source: 'pro_crm_projects', important: true },
  { key: 'maintenance_started', group: 'projects', label: 'Maintenance plan started', actor: 'pro', seenBy: ['customer', 'pro', 'hub'], source: 'customer_place_events' },
  { key: 'visit_done', group: 'projects', label: 'Maintenance visit done', actor: 'pro', seenBy: ['customer', 'pro', 'hub'], source: 'pro_crm_maintenance_visits' },
  { key: 'maintenance_stopped', group: 'projects', label: 'Customer stopped a maintenance plan', actor: 'customer', seenBy: ['customer', 'pro', 'adminBell', 'hub'], source: 'admin_notification_events', important: true },

  // Homeowner places
  { key: 'place_added', group: 'places', label: 'Homeowner added a place', actor: 'customer', seenBy: ['customer', 'hub'], source: 'customer_place_events' },
  { key: 'place_updated', group: 'places', label: 'Homeowner updated a place', actor: 'customer', seenBy: ['customer', 'hub'], source: 'customer_place_events' },
  { key: 'pro_linked', group: 'places', label: 'Pro linked to a homeowner place', actor: 'pro', seenBy: ['customer', 'hub'], source: 'customer_place_events' },
  { key: 'document_shared', group: 'places', label: 'Pro shared a file with a homeowner', actor: 'pro', seenBy: ['customer', 'pro', 'hub'], source: 'customer_place_events' },
  { key: 'project_shared', group: 'places', label: 'Pro shared a project with a homeowner', actor: 'pro', seenBy: ['customer', 'pro', 'hub'], source: 'customer_place_events' },

  // Email
  { key: 'incoming_email', group: 'email', label: 'Email received at the Hub', actor: 'system', seenBy: ['adminBell', 'hub'], source: 'admin_notification_events' },
];

export const HUB_EVENT_TYPE_BY_KEY = new Map(HUB_EVENT_TYPES.map((type) => [type.key, type]));

export interface HubEvent {
  id: string;
  key: string;
  at: string;
  title: string;
  /** Who: business name, customer name. */
  who: string | null;
  detail: string | null;
  amountCents: number | null;
  /** Admin page to open. */
  href: string | null;
}

