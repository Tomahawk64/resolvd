// Industry presets for US / international financial-services BPO teams.
// Debt settlement is the default. All amounts in USD.
const S = (key, label, color, type = 'open') => ({ key, label, color, type });
const F = (key, label, type = 'text', options = [], showInTable = false) => ({ key, label, type, options, required: false, showInTable });

const DISPOSITIONS = ['New', 'No Answer', 'Callback Scheduled', 'Not Interested', 'Qualified', 'Enrolled', 'DNC', 'Wrong Number', 'Language Barrier'];
const DEBT_STAGES = [
  S('new', 'New', '#64748b'), S('contacted', 'Contacted', '#0ea5e9'), S('qualified', 'Qualified', '#6366f1'),
  S('docs', 'Docs Pending', '#a855f7'), S('enrolled', 'Enrolled', '#0e9f6e', 'won'),
  S('notq', 'Not Qualified', '#f59e0b', 'lost'), S('dnc', 'DNC', '#ef4444', 'lost'),
];

const TEMPLATES = {
  debt: {
    name: 'Debt Settlement', description: 'Qualify debtors and enroll them into a settlement program.',
    roles: { generator: 'Opener', closer: 'Senior Debt Consultant' }, leadNoun: 'Lead', currency: 'USD', valueField: 'total_debt',
    stages: DEBT_STAGES,
    fields: [
      F('total_debt', 'Total Debt', 'currency', [], true),
      F('debt_category', 'Debt Type', 'select', ['Unsecured', 'Secured', 'Mixed'], true),
      F('creditors', 'Creditors', 'number'),
      F('monthly_payment', 'Monthly Payment', 'currency'),
      F('credit_range', 'Credit Score', 'select', ['300-549', '550-649', '650-699', '700-749', '750-850']),
      F('state', 'State', 'text', [], true),
      F('disposition', 'Disposition', 'select', DISPOSITIONS),
      F('hardship', 'Hardship Notes', 'textarea'),
    ],
    sources: ['Inbound Call', 'Live Transfer', 'Aged Lead', 'Web Form', 'SMS Campaign', 'Referral'],
  },
  credit: {
    name: 'Credit Repair', description: 'Move clients from audit to active credit-repair enrollment.',
    roles: { generator: 'Intake Specialist', closer: 'Credit Advisor' }, leadNoun: 'Client', currency: 'USD', valueField: 'monthly_fee',
    stages: [S('new', 'New', '#64748b'), S('audit', 'Credit Audit', '#0ea5e9'), S('review', 'Review Call', '#6366f1'), S('enrolled', 'Enrolled', '#0e9f6e', 'won'), S('notq', 'Not a Fit', '#f59e0b', 'lost'), S('dnc', 'DNC', '#ef4444', 'lost')],
    fields: [F('score', 'Current Score', 'number', [], true), F('negatives', 'Negative Items', 'number', [], true), F('goal', 'Goal', 'select', ['Mortgage', 'Auto', 'Card Approval', 'General']), F('monthly_fee', 'Monthly Fee', 'currency'), F('state', 'State', 'text', [], true), F('disposition', 'Disposition', 'select', DISPOSITIONS)],
    sources: ['Web Form', 'Referral', 'Aged Lead', 'Social', 'Inbound Call'],
  },
  tax: {
    name: 'Tax Relief', description: 'Qualify taxpayers and enroll them into a resolution plan.',
    roles: { generator: 'Opener', closer: 'Tax Resolution Specialist' }, leadNoun: 'Lead', currency: 'USD', valueField: 'tax_owed',
    stages: [S('new', 'New', '#64748b'), S('contacted', 'Contacted', '#0ea5e9'), S('qualified', 'Qualified', '#6366f1'), S('invest', 'Investigation', '#a855f7'), S('enrolled', 'Enrolled', '#0e9f6e', 'won'), S('notq', 'Not Qualified', '#f59e0b', 'lost'), S('dnc', 'DNC', '#ef4444', 'lost')],
    fields: [F('tax_owed', 'Tax Owed', 'currency', [], true), F('tax_type', 'Tax Type', 'select', ['IRS', 'State', 'Both'], true), F('years', 'Years Unfiled', 'number'), F('lien', 'Lien / Levy', 'select', ['None', 'Lien', 'Levy', 'Garnishment']), F('state', 'State', 'text', [], true), F('disposition', 'Disposition', 'select', DISPOSITIONS)],
    sources: ['Inbound Call', 'Live Transfer', 'Web Form', 'Aged Lead', 'Referral'],
  },
  student: {
    name: 'Student Loan', description: 'Enroll borrowers into consolidation and repayment programs.',
    roles: { generator: 'Opener', closer: 'Loan Consultant' }, leadNoun: 'Borrower', currency: 'USD', valueField: 'loan_balance',
    stages: [S('new', 'New', '#64748b'), S('contacted', 'Contacted', '#0ea5e9'), S('qualified', 'Qualified', '#6366f1'), S('docs', 'Docs Pending', '#a855f7'), S('enrolled', 'Enrolled', '#0e9f6e', 'won'), S('notq', 'Not Qualified', '#f59e0b', 'lost'), S('dnc', 'DNC', '#ef4444', 'lost')],
    fields: [F('loan_balance', 'Loan Balance', 'currency', [], true), F('loan_type', 'Loan Type', 'select', ['Federal', 'Private', 'Both'], true), F('monthly_payment', 'Monthly Payment', 'currency'), F('state', 'State', 'text', [], true), F('disposition', 'Disposition', 'select', DISPOSITIONS)],
    sources: ['Web Form', 'Aged Lead', 'Inbound Call', 'Referral', 'Social'],
  },
  general: {
    name: 'General Sales', description: 'A clean pipeline for any outbound or inbound team.',
    roles: { generator: 'SDR', closer: 'Account Executive' }, leadNoun: 'Lead', currency: 'USD', valueField: 'deal_value',
    stages: [S('new', 'New', '#64748b'), S('contacted', 'Contacted', '#0ea5e9'), S('proposal', 'Proposal', '#6366f1'), S('negotiation', 'Negotiation', '#a855f7'), S('won', 'Won', '#0e9f6e', 'won'), S('lost', 'Lost', '#ef4444', 'lost')],
    fields: [F('deal_value', 'Deal Value', 'currency', [], true), F('company', 'Company', 'text', [], true), F('requirement', 'Requirement', 'textarea'), F('disposition', 'Disposition', 'select', DISPOSITIONS)],
    sources: ['Web Form', 'Outbound', 'Referral', 'Ads', 'Inbound Call'],
  },
};
module.exports = TEMPLATES;
