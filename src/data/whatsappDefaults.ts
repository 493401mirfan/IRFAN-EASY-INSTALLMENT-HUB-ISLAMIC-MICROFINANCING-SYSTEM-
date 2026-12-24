import { WhatsAppIntegrationSettings, WhatsAppReminderTemplate } from '../types/erp';

export const DEFAULT_WHATSAPP_SETTINGS: WhatsAppIntegrationSettings = {
  aiGlobalEnabled: true,
  defaultLanguage: 'auto',
  autoHandoverOnPriceOrApproval: true,
  businessHours: 'Saturday – Thursday: 9:00 AM to 6:00 PM (Friday Closed) — confirm holiday timings with office.',
  approvedLocationNotes:
    'LandaiShah Sardheri, Charsadda, Khyber Pakhtunkhwa, Pakistan. Contact Muhammad Irfan on WhatsApp: 0320-9194969.',
  approvedInstallmentPolicy:
    'We offer Shariah-compliant Murabaha, Ijarah, and Diminishing Musharakah options. There is NO automatic calculator and NO interest/riba. All prices, advances, installment amounts, and financing approvals are reviewed and finalized manually by Muhammad Irfan after KYC and guarantor verification.',
  approvedPaymentProcedures:
    'Installments may be paid via Cash at the Sardheri office, JazzCash, EasyPaisa, or Bank Transfer. Please share your transaction reference for manual verification and official receipt issuance. Never rely on unverified claims.',
  coexistencePreferred: true,
  dryRunOnly: true,
  allowOnlyApprovedTemplatesOutside24h: true,
  ownerEscalationPhone: '0320-9194969',
};

export const DEFAULT_WHATSAPP_TEMPLATES: WhatsAppReminderTemplate[] = [
  {
    id: 'TPL-UR-DUE',
    metaTemplateName: 'irfan_installment_reminder_ur',
    title: 'Installment Reminder (Urdu)',
    language: 'Urdu',
    category: 'UTILITY',
    bodyText:
      'السلام علیکم {{1}} صاحب! عرفان ایزی انسٹالمنٹ ہب کی جانب سے معاہدہ {{2}} کی قسط نمبر {{3}} مبلغ {{4}} تاریخ {{5}} کو واجب الادا ہے۔ ادائیگی کے بعد رسید حاصل کرنے کے لیے 0320-9194969 پر رابطہ کریں۔ اسلامی اصولوں کے مطابق کوئی لیٹ فیس نہیں ہے۔',
    approvalStatus: 'Pending Meta Review',
    requiresManualApproval: true,
  },
  {
    id: 'TPL-PS-DUE',
    metaTemplateName: 'irfan_installment_reminder_ps',
    title: 'Installment Reminder (Pashto)',
    language: 'Pashto',
    category: 'UTILITY',
    bodyText:
      'السلام علیکم {{1}} صیب! د عرفان ایزي انسټالمینټ هب لخوا د معاہدې {{2}} قسط نمبر {{3}} مبلغ {{4}} په تاریخ {{5}} واجب الادا دی. د تادیې وروسته د رسید لپاره په 0320-9194969 اړیکه ونیسئ. د اسلامي اصولو له مخې هیڅ اضافي جریمه نشته.',
    approvalStatus: 'Pending Meta Review',
    requiresManualApproval: true,
  },
  {
    id: 'TPL-EN-DUE',
    metaTemplateName: 'irfan_installment_reminder_en',
    title: 'Installment Reminder (English)',
    language: 'English',
    category: 'UTILITY',
    bodyText:
      'Assalam o Alaikum {{1}}, this is a polite reminder from Irfan Easy Installment Hub that installment #{{3}} ({{4}}) under agreement {{2}} is due on {{5}}. Under Islamic terms, no late penalty applies. Contact 0320-9194969 for receipt verification.',
    approvalStatus: 'Pending Meta Review',
    requiresManualApproval: true,
  },
];
