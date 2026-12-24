export enum ModuleId {
  Dashboard = 'dashboard',
  Customers = 'customers',
  Products = 'products',
  Financing = 'financing',
  Installments = 'installments',
  Receipts = 'receipts',
  WhatsAppSupport = 'whatsapp_support',
  WhatsAppSettings = 'whatsapp_settings',
  Reminders = 'reminders',
  GoogleTasks = 'google_tasks',
  Accounting = 'accounting',
  Reports = 'reports',
  Staff = 'staff',
  IslamicDocs = 'islamic_docs',
  AuditLogs = 'audit_logs',
  Settings = 'settings',
}

export enum IslamicMode {
  Murabaha = 'Murabaha',
  Ijarah = 'Ijarah',
  DiminishingMusharakah = 'Diminishing Musharakah',
}

export enum AgreementStatus {
  PendingReview = 'Pending Review',
  Approved = 'Approved',
  Active = 'Active',
  Completed = 'Completed',
  Defaulted = 'Defaulted',
}

export enum InstallmentStatus {
  Upcoming = 'Upcoming',
  DueToday = 'Due Today',
  Paid = 'Paid',
  Partial = 'Partial',
  Overdue = 'Overdue',
}

export enum PaymentMethod {
  Cash = 'Cash',
  JazzCash = 'JazzCash',
  EasyPaisa = 'EasyPaisa',
  BankTransfer = 'Bank Transfer',
}

export enum StaffRole {
  Owner = 'Owner',
  BranchManager = 'Branch Manager',
  FieldCollector = 'Field Collector',
  Accountant = 'Accountant',
  ShariahCompliance = 'Shariah Compliance',
}

export interface Guarantor {
  fullName: string;
  fatherName: string;
  cnic: string;
  phone: string;
  relation: string;
  address: string;
  occupation: string;
}

export interface CustomerDocument {
  id: string;
  label: string;
  type: 'cnic_front' | 'cnic_back' | 'utility_bill' | 'agreement_scan' | 'other';
  dataUrl?: string;
  uploadedAt: string;
  fileName: string;
}

export interface Customer {
  id: string;
  fullName: string;
  fatherName: string;
  cnic: string; // XXXXX-XXXXXXX-X
  phone: string;
  whatsapp: string;
  address: string;
  villageArea: string;
  occupation: string;
  monthlyIncomeText: string;
  status: 'Verified' | 'Pending KYC' | 'Restricted';
  photoDataUrl?: string;
  signatureDataUrl?: string;
  guarantor: Guarantor;
  documents: CustomerDocument[];
  notes: string;
  createdAt: string;
  isDemo: boolean;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: 'Motorcycles' | 'Solar Systems' | 'Home Appliances' | 'Mobile Phones' | 'Machinery' | 'Other';
  brand: string;
  model: string;
  serialOrImei?: string;
  supplier: string;
  stockQty: number;
  reorderLevel: number;
  unitCostManual: number;
  cashPriceManual: number;
  status: 'In Stock' | 'Low Stock' | 'Out of Stock';
  description: string;
  updatedAt: string;
  isDemo: boolean;
}

export interface InstallmentRow {
  id: string;
  installmentNo: number;
  dueDate: string; // YYYY-MM-DD
  amountDueManual: number; // Strictly manual admin entry
  amountPaid: number;
  status: InstallmentStatus;
  paidDate?: string;
  lastReceiptId?: string;
  notes?: string;
}

export interface FinancingAgreement {
  id: string;
  agreementNo: string;
  customerId: string;
  customerName: string;
  customerCnic: string;
  productId: string;
  productName: string;
  mode: IslamicMode;
  status: AgreementStatus;
  // Strictly manually entered & approved figures — NO CALCULATOR / NO AUTO FORMULAS
  costPriceManual: number;
  agreedPriceManual: number;
  advanceManual: number;
  remainingBalanceManual: number;
  tenureMonthsManual: number;
  monthlyInstallmentManual: number;
  startDate: string;
  firstDueDate: string;
  purpose: string;
  guarantorSummary: string;
  approvedBy?: string;
  approvedAt?: string;
  shariahChecklistVerified: boolean;
  possessionDelivered: boolean;
  schedule: InstallmentRow[];
  manualTermsNote: string;
  createdAt: string;
  isDemo: boolean;
}

export interface PaymentTransaction {
  id: string;
  receiptNo: string;
  agreementId: string;
  agreementNo: string;
  installmentId: string;
  installmentNo: number;
  customerId: string;
  customerName: string;
  customerPhone: string;
  amount: number;
  method: PaymentMethod;
  referenceNo: string;
  collectedBy: string;
  paymentDate: string; // YYYY-MM-DD
  createdAt: string; // ISO timestamp
  type: 'payment' | 'reversal';
  reversesTransactionId?: string;
  reversalReason?: string;
  notes: string;
  whatsappShareStatus: 'Not Shared' | 'Prepared Manually' | 'Copied';
  isDemo: boolean;
}

export interface CashBookEntry {
  id: string;
  entryNo: string;
  date: string;
  direction: 'inflow' | 'outflow';
  category:
    | 'Installment Collection'
    | 'Advance Payment'
    | 'Supplier Purchase'
    | 'Office Rent'
    | 'Staff Salary'
    | 'Utilities'
    | 'Marketing'
    | 'Charity / Sadaqah'
    | 'Other Income'
    | 'Other Expense';
  account: PaymentMethod;
  amount: number;
  description: string;
  referenceId?: string;
  recordedBy: string;
  createdAt: string;
  isDemo: boolean;
}

export type WhatsAppLanguage = 'Urdu' | 'Pashto' | 'English';

export type MessageDeliveryStatus =
  | 'Draft'
  | 'Queued (Dry Run)'
  | 'Sent'
  | 'Delivered'
  | 'Read'
  | 'Failed';

export interface SupportMessage {
  id: string;
  sender: 'customer' | 'ai_draft' | 'staff';
  authorName: string;
  text: string;
  timestamp: string;
  note?: string;
  language?: WhatsAppLanguage;
  source?: 'cloud_api' | 'business_app_echo' | 'erp_operator' | 'ai_draft' | 'local_test';
  deliveryStatus?: MessageDeliveryStatus;
  waMessageId?: string;
  failureReason?: string;
  approvedBy?: string;
}

export interface SupportThread {
  id: string;
  customerName: string;
  phone: string;
  linkedCustomerId?: string;
  topic: string;
  status: 'AI Draft Queue' | 'Human Handover' | 'Resolved';
  assignedTo: string;
  lastUpdated: string;
  unread: boolean;
  messages: SupportMessage[];
  aiEnabled?: boolean;
  language?: WhatsAppLanguage;
  lastCustomerMessageAt?: string;
  coexistenceMode?: boolean;
  handoverReason?: string;
  isDemo: boolean;
}

export interface WhatsAppIntegrationSettings {
  aiGlobalEnabled: boolean;
  defaultLanguage: 'auto' | WhatsAppLanguage;
  autoHandoverOnPriceOrApproval: boolean;
  businessHours: string;
  approvedPaymentProcedures: string;
  approvedInstallmentPolicy: string;
  approvedLocationNotes: string;
  coexistencePreferred: boolean;
  dryRunOnly: boolean;
  allowOnlyApprovedTemplatesOutside24h: boolean;
  ownerEscalationPhone: string;
}

export interface WhatsAppReminderTemplate {
  id: string;
  metaTemplateName: string;
  title: string;
  language: WhatsAppLanguage;
  category: 'UTILITY';
  bodyText: string;
  approvalStatus: 'Draft' | 'Pending Owner Approval' | 'Approved Locally' | 'Pending Meta Review';
  requiresManualApproval: boolean;
}

export interface ReminderRecord {
  id: string;
  agreementNo: string;
  customerName: string;
  phone: string;
  dueDate: string;
  amountDue: number;
  channel: 'WhatsApp Manual Link' | 'Phone Call' | 'SMS Draft';
  language: 'English' | 'Urdu' | 'Pashto' | 'Bilingual';
  templateText: string;
  status: 'Queued' | 'Copied / Opened' | 'Confirmed Manually';
  approvalStatus?: 'Pending Approval' | 'Approved' | 'Rejected';
  approvedBy?: string;
  approvedAt?: string;
  deliveryStatus?: MessageDeliveryStatus;
  metaTemplateName?: string;
  preparedAt: string;
  isDemo: boolean;
}

export interface StaffMember {
  id: string;
  fullName: string;
  role: StaffRole;
  phone: string;
  email: string;
  branch: string;
  status: 'Active' | 'Inactive';
  joinedDate: string;
  isOwner?: boolean;
  isDemo: boolean;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorName: string;
  actorRole: StaffRole;
  module: string;
  action: string;
  targetId: string;
  summary: string;
  severity: 'info' | 'warning' | 'critical';
}

export interface BusinessSettings {
  businessName: string;
  ownerName: string;
  location: string;
  whatsapp: string;
  taglineUrdu: string;
  receiptFooterNote: string;
  requireManualApproval: boolean;
  maskSensitiveCnicForRestrictedRoles: boolean;
  defaultReceiptPrefix: string;
  defaultAgreementPrefix: string;
  lastLocalBackupAt?: string;
}

export interface ERPDatabaseSnapshot {
  version: number;
  exportedAt: string;
  source: 'Irfan Easy Installment Hub ERP (Local IndexedDB)';
  customers: Customer[];
  products: Product[];
  agreements: FinancingAgreement[];
  payments: PaymentTransaction[];
  cashBook: CashBookEntry[];
  supportThreads: SupportThread[];
  reminders: ReminderRecord[];
  staff: StaffMember[];
  auditLogs: AuditLogEntry[];
  settings: BusinessSettings;
  whatsappSettings?: WhatsAppIntegrationSettings;
  whatsappTemplates?: WhatsAppReminderTemplate[];
}

export interface RolePermissions {
  canViewUnmaskedCnic: boolean;
  canViewPrivateDocs: boolean;
  canCreateCustomer: boolean;
  canEditInventory: boolean;
  canCreateAgreement: boolean;
  canApproveAgreement: boolean;
  canRecordPayment: boolean;
  canReversePayment: boolean;
  canEditAccounting: boolean;
  canManageStaff: boolean;
  canEditSettings: boolean;
  canRestoreBackup: boolean;
  canExportReports: boolean;
}
