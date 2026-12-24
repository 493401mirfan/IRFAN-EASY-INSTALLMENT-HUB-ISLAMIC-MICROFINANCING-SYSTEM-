import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import {
  AuditLogEntry,
  BusinessSettings,
  CashBookEntry,
  Customer,
  ERPDatabaseSnapshot,
  FinancingAgreement,
  InstallmentRow,
  MessageDeliveryStatus,
  PaymentTransaction,
  Product,
  ReminderRecord,
  StaffMember,
  StaffRole,
  SupportMessage,
  SupportThread,
  WhatsAppIntegrationSettings,
  WhatsAppLanguage,
  WhatsAppReminderTemplate,
} from '../types/erp';
import { DEFAULT_WHATSAPP_SETTINGS, DEFAULT_WHATSAPP_TEMPLATES } from '../data/whatsappDefaults';
import { maskCnic, normalizeCnicDigits } from '../utils/formatters';
import {
  BOOTSTRAPPED_OWNER_EMAIL,
  buildPaymentIdempotencyKey,
  db,
  handleFirestoreError,
  hashCnicDigits,
  isTransientOfflineError,
  OperationType,
  sanitizeFirestoreId,
} from './config';

export interface FirebaseUserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: StaffRole | 'Pending';
  status: 'Active' | 'Pending' | 'Inactive';
  offlineFallback?: boolean;
}

export async function ensureUserProfile(user: User): Promise<FirebaseUserProfile> {
  const path = `users/${user.uid}`;
  const isOwnerEmail =
    user.emailVerified &&
    (user.email || '').toLowerCase() === BOOTSTRAPPED_OWNER_EMAIL.toLowerCase();

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const ref = doc(db, 'users', user.uid);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        const d = snap.data();
        return {
          uid: user.uid,
          email: String(d.email || user.email || ''),
          displayName: String(d.displayName || user.displayName || 'Staff Member'),
          role: (d.role as StaffRole | 'Pending') || 'Pending',
          status: (d.status as 'Active' | 'Pending' | 'Inactive') || 'Pending',
          offlineFallback: false,
        };
      }

      const newProfile: FirebaseUserProfile = {
        uid: user.uid,
        email: user.email || '',
        displayName: (user.displayName || user.email || 'New User').slice(0, 120),
        role: isOwnerEmail ? StaffRole.Owner : 'Pending',
        status: isOwnerEmail ? 'Active' : 'Pending',
      };

      await setDoc(ref, {
        ...newProfile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return { ...newProfile, offlineFallback: false };
    } catch (err) {
      if (isTransientOfflineError(err)) {
        if (attempt === 0) {
          await new Promise((resolve) => setTimeout(resolve, 1200));
          continue;
        }
        // Return a non-escalating offline profile so transient network blips don't lock out startup.
        // Non-owner users stay Pending until Firestore verifies their authoritative role.
        return {
          uid: user.uid,
          email: user.email || '',
          displayName: (user.displayName || user.email || 'User').slice(0, 120),
          role: isOwnerEmail ? StaffRole.Owner : 'Pending',
          status: isOwnerEmail ? 'Active' : 'Pending',
          offlineFallback: true,
        };
      }
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  }

  return {
    uid: user.uid,
    email: user.email || '',
    displayName: (user.displayName || user.email || 'User').slice(0, 120),
    role: isOwnerEmail ? StaffRole.Owner : 'Pending',
    status: isOwnerEmail ? 'Active' : 'Pending',
    offlineFallback: true,
  };
}

export async function writeAuditLogToFirestore(
  entry: AuditLogEntry,
  actorUid: string
): Promise<void> {
  const safeId = sanitizeFirestoreId(entry.id);
  const path = `auditLogs/${safeId}`;
  try {
    await setDoc(doc(db, 'auditLogs', safeId), {
      actorUid,
      actorName: entry.actorName.slice(0, 120),
      actorRole: entry.actorRole.slice(0, 40),
      module: entry.module.slice(0, 60),
      action: entry.action.slice(0, 80),
      targetId: sanitizeFirestoreId(entry.targetId),
      summary: entry.summary.slice(0, 500),
      severity: entry.severity,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function loadAllCollectionsFromFirestore(
  currentRole: StaffRole,
  fallbackSettings: BusinessSettings
): Promise<Partial<ERPDatabaseSnapshot> & { counts: Record<string, number> }> {
  const counts: Record<string, number> = {};
  const canReadPrivate =
    currentRole === StaffRole.Owner ||
    currentRole === StaffRole.BranchManager ||
    currentRole === StaffRole.ShariahCompliance;
  const canReadExpenses =
    currentRole === StaffRole.Owner ||
    currentRole === StaffRole.BranchManager ||
    currentRole === StaffRole.Accountant;
  const canReadAudit =
    currentRole === StaffRole.Owner ||
    currentRole === StaffRole.BranchManager ||
    currentRole === StaffRole.ShariahCompliance ||
    currentRole === StaffRole.Accountant;

  const safeList = async (colName: string) => {
    try {
      const q = query(collection(db, colName), limit(100));
      const snap = await getDocs(q);
      counts[colName] = snap.size;
      return snap.docs;
    } catch (err) {
      // Surface permission or quota issues clearly
      handleFirestoreError(err, OperationType.LIST, colName);
    }
  };

  // Load core collections in parallel with bounded limits
  const [
    customerDocs,
    guarantorDocs,
    productDocs,
    inventoryDocs,
    agreementDocs,
    scheduleDocs,
    paymentDocs,
    receiptDocs,
    reminderDocs,
    staffDocs,
    settingsDocs,
  ] = await Promise.all([
    safeList('customers'),
    safeList('guarantors'),
    safeList('products'),
    safeList('inventory'),
    safeList('financingAgreements'),
    safeList('installmentSchedules'),
    safeList('payments'),
    safeList('receipts'),
    safeList('reminders'),
    safeList('staff'),
    safeList('businessSettings'),
  ]);

  let expenseDocs: Awaited<ReturnType<typeof safeList>> = [];
  if (canReadExpenses) {
    expenseDocs = await safeList('expenses');
  } else {
    counts['expenses'] = 0;
  }

  let auditDocs: Awaited<ReturnType<typeof safeList>> = [];
  if (canReadAudit) {
    auditDocs = await safeList('auditLogs');
  } else {
    counts['auditLogs'] = 0;
  }

  // Also check financingApplications count
  try {
    const appSnap = await getDocs(query(collection(db, 'financingApplications'), limit(100)));
    counts['financingApplications'] = appSnap.size;
  } catch {
    counts['financingApplications'] = 0;
  }

  const guarantorMap = new Map<string, Record<string, unknown>>();
  for (const gd of guarantorDocs) {
    guarantorMap.set(String(gd.data().customerId), gd.data());
  }

  const customers: Customer[] = [];
  for (const cd of customerDocs) {
    const d = cd.data();
    const gId = String(d.guarantorId || `GRT-${cd.id}`);
    const g = guarantorMap.get(cd.id) || {};
    let fullCnic = String(d.cnicMasked || '*****-*******-*');
    let fullAddress = '';
    let guarantorCnic = String(g.cnicMasked || '*****-*******-*');
    let guarantorAddress = String(g.address || '');
    if (canReadPrivate) {
      try {
        const [privSnap, grtPrivSnap] = await Promise.all([
          getDoc(doc(db, 'customers', cd.id, 'private', 'kyc')),
          getDoc(doc(db, 'guarantors', gId, 'private', 'identity')),
        ]);
        if (privSnap.exists()) {
          const pd = privSnap.data();
          fullCnic = String(pd.cnic || fullCnic);
          fullAddress = String(pd.address || '');
        }
        if (grtPrivSnap.exists()) {
          const gpd = grtPrivSnap.data();
          guarantorCnic = String(gpd.cnic || guarantorCnic);
          guarantorAddress = String(gpd.address || guarantorAddress);
        }
      } catch {
        // Leave masked if private KYC unavailable
      }
    }
    customers.push({
      id: cd.id,
      fullName: String(d.fullName || ''),
      fatherName: String(d.fatherName || ''),
      cnic: fullCnic,
      phone: String(d.phone || ''),
      whatsapp: String(d.whatsapp || d.phone || ''),
      address: fullAddress,
      villageArea: String(d.villageArea || ''),
      occupation: String(d.occupation || ''),
      monthlyIncomeText: String(d.monthlyIncomeText || ''),
      status: (d.status as Customer['status']) || 'Pending KYC',
      guarantor: {
        fullName: String(g.fullName || ''),
        fatherName: String(g.fatherName || ''),
        cnic: guarantorCnic,
        phone: String(g.phone || ''),
        relation: String(g.relation || ''),
        address: guarantorAddress,
        occupation: String(g.occupation || ''),
      },
      documents: [],
      notes: String(d.notes || ''),
      createdAt: d.createdAt?.toDate ? d.createdAt.toDate().toISOString().slice(0, 10) : '',
      isDemo: Boolean(d.isDemo),
    });
  }

  const invMap = new Map<string, Record<string, unknown>>();
  for (const idoc of inventoryDocs) {
    invMap.set(String(idoc.data().productId), idoc.data());
  }

  const products: Product[] = productDocs.map((pd) => {
    const d = pd.data();
    const inv = invMap.get(pd.id) || {};
    return {
      id: pd.id,
      sku: String(d.sku || ''),
      name: String(d.name || ''),
      category: (d.category as Product['category']) || 'Other',
      brand: String(d.brand || ''),
      model: String(d.model || ''),
      serialOrImei: d.serialOrImei ? String(d.serialOrImei) : undefined,
      supplier: String(d.supplier || ''),
      stockQty: Number(inv.stockQty ?? 0),
      reorderLevel: Number(inv.reorderLevel ?? 2),
      unitCostManual: Number(d.unitCostManual ?? 0),
      cashPriceManual: Number(d.cashPriceManual ?? 0),
      status: (inv.status as Product['status']) || 'In Stock',
      description: String(d.description || ''),
      updatedAt: d.updatedAt?.toDate ? d.updatedAt.toDate().toISOString().slice(0, 10) : '',
      isDemo: Boolean(d.isDemo),
    };
  });

  const schedulesByAgreement = new Map<string, InstallmentRow[]>();
  for (const sd of scheduleDocs) {
    const d = sd.data();
    const agrId = String(d.agreementId);
    const list = schedulesByAgreement.get(agrId) || [];
    list.push({
      id: sd.id,
      installmentNo: Number(d.installmentNo || 1),
      dueDate: String(d.dueDate || ''),
      amountDueManual: Number(d.amountDueManual || 0),
      amountPaid: Number(d.amountPaid || 0),
      status: d.status as InstallmentRow['status'],
      paidDate: d.paidDate ? String(d.paidDate) : undefined,
      lastReceiptId: d.lastReceiptId ? String(d.lastReceiptId) : undefined,
      notes: d.notes ? String(d.notes) : undefined,
    });
    schedulesByAgreement.set(agrId, list);
  }

  const agreements: FinancingAgreement[] = agreementDocs.map((ad) => {
    const d = ad.data();
    const sched = (schedulesByAgreement.get(ad.id) || []).sort((a, b) => a.installmentNo - b.installmentNo);
    return {
      id: ad.id,
      agreementNo: String(d.agreementNo || ''),
      customerId: String(d.customerId || ''),
      customerName: String(d.customerName || ''),
      customerCnic: String(d.customerCnicMasked || ''),
      productId: String(d.productId || ''),
      productName: String(d.productName || ''),
      mode: d.mode as FinancingAgreement['mode'],
      status: d.status as FinancingAgreement['status'],
      costPriceManual: Number(d.costPriceManual || 0),
      agreedPriceManual: Number(d.agreedPriceManual || 0),
      advanceManual: Number(d.advanceManual || 0),
      remainingBalanceManual: Number(d.remainingBalanceManual || 0),
      tenureMonthsManual: Number(d.tenureMonthsManual || 1),
      monthlyInstallmentManual: Number(d.monthlyInstallmentManual || 0),
      startDate: String(d.startDate || ''),
      firstDueDate: String(d.firstDueDate || ''),
      purpose: String(d.purpose || ''),
      guarantorSummary: String(d.guarantorSummary || ''),
      approvedBy: d.approvedBy ? String(d.approvedBy) : undefined,
      approvedAt: d.approvedAt ? String(d.approvedAt) : undefined,
      shariahChecklistVerified: Boolean(d.shariahChecklistVerified),
      possessionDelivered: Boolean(d.possessionDelivered),
      schedule: sched,
      manualTermsNote: String(d.manualTermsNote || ''),
      createdAt: d.createdAt?.toDate ? d.createdAt.toDate().toISOString().slice(0, 10) : '',
      isDemo: Boolean(d.isDemo),
    };
  });

  const receiptShareMap = new Map<string, PaymentTransaction['whatsappShareStatus']>();
  for (const rd of receiptDocs) {
    receiptShareMap.set(String(rd.data().paymentId), rd.data().whatsappShareStatus as PaymentTransaction['whatsappShareStatus']);
  }

  const payments: PaymentTransaction[] = paymentDocs.map((pd) => {
    const d = pd.data();
    return {
      id: pd.id,
      receiptNo: String(d.receiptNo || ''),
      agreementId: String(d.agreementId || ''),
      agreementNo: String(d.agreementNo || ''),
      installmentId: String(d.installmentId || ''),
      installmentNo: Number(d.installmentNo || 1),
      customerId: String(d.customerId || ''),
      customerName: String(d.customerName || ''),
      customerPhone: String(d.customerPhone || ''),
      amount: Number(d.amount || 0),
      method: d.method as PaymentTransaction['method'],
      referenceNo: String(d.referenceNo || ''),
      collectedBy: String(d.collectedBy || ''),
      paymentDate: String(d.paymentDate || ''),
      createdAt: d.createdAt?.toDate ? d.createdAt.toDate().toISOString() : new Date().toISOString(),
      type: (d.type as 'payment' | 'reversal') || 'payment',
      reversesTransactionId: d.reversesTransactionId ? String(d.reversesTransactionId) : undefined,
      reversalReason: d.reversalReason ? String(d.reversalReason) : undefined,
      notes: String(d.notes || ''),
      whatsappShareStatus: receiptShareMap.get(pd.id) || 'Not Shared',
      isDemo: Boolean(d.isDemo),
    };
  });

  const cashBook: CashBookEntry[] = expenseDocs.map((ed) => {
    const d = ed.data();
    return {
      id: ed.id,
      entryNo: String(d.entryNo || ''),
      date: String(d.date || ''),
      direction: (d.direction as 'inflow' | 'outflow') || 'inflow',
      category: d.category as CashBookEntry['category'],
      account: d.account as CashBookEntry['account'],
      amount: Number(d.amount || 0),
      description: String(d.description || ''),
      referenceId: d.referenceId ? String(d.referenceId) : undefined,
      recordedBy: String(d.recordedBy || ''),
      createdAt: d.createdAt?.toDate ? d.createdAt.toDate().toISOString() : new Date().toISOString(),
      isDemo: Boolean(d.isDemo),
    };
  });

  const reminders: ReminderRecord[] = reminderDocs.map((rd) => {
    const d = rd.data();
    return {
      id: rd.id,
      agreementNo: String(d.agreementNo || ''),
      customerName: String(d.customerName || ''),
      phone: String(d.phone || ''),
      dueDate: String(d.dueDate || ''),
      amountDue: Number(d.amountDue || 0),
      channel: d.channel as ReminderRecord['channel'],
      language: d.language as ReminderRecord['language'],
      templateText: String(d.templateText || ''),
      status: d.status as ReminderRecord['status'],
      approvalStatus: (d.approvalStatus as ReminderRecord['approvalStatus']) || 'Pending Approval',
      approvedBy: d.approvedBy ? String(d.approvedBy) : undefined,
      approvedAt: d.approvedAt ? String(d.approvedAt) : undefined,
      deliveryStatus: (d.deliveryStatus as MessageDeliveryStatus) || 'Draft',
      metaTemplateName: d.metaTemplateName ? String(d.metaTemplateName) : undefined,
      preparedAt: d.createdAt?.toDate ? d.createdAt.toDate().toISOString().slice(0, 16).replace('T', ' ') : '',
      isDemo: Boolean(d.isDemo),
    };
  });

  const staff: StaffMember[] = staffDocs.map((sd) => {
    const d = sd.data();
    return {
      id: sd.id,
      fullName: String(d.fullName || ''),
      role: d.role as StaffRole,
      phone: String(d.phone || ''),
      email: String(d.email || ''),
      branch: String(d.branch || ''),
      status: (d.status as StaffMember['status']) || 'Active',
      joinedDate: String(d.joinedDate || ''),
      isOwner: Boolean(d.isOwner),
      isDemo: Boolean(d.isDemo),
    };
  });

  const auditLogs: AuditLogEntry[] = auditDocs.map((ld) => {
    const d = ld.data();
    return {
      id: ld.id,
      timestamp: d.createdAt?.toDate ? d.createdAt.toDate().toISOString() : new Date().toISOString(),
      actorName: String(d.actorName || ''),
      actorRole: (d.actorRole as StaffRole) || StaffRole.Owner,
      module: String(d.module || ''),
      action: String(d.action || ''),
      targetId: String(d.targetId || ''),
      summary: String(d.summary || ''),
      severity: (d.severity as AuditLogEntry['severity']) || 'info',
    };
  });

  const settingsDoc = settingsDocs.find((s) => s.id === 'default')?.data();
  const settings: BusinessSettings = settingsDoc
    ? {
        businessName: String(settingsDoc.businessName || fallbackSettings.businessName),
        ownerName: String(settingsDoc.ownerName || fallbackSettings.ownerName),
        location: String(settingsDoc.location || fallbackSettings.location),
        whatsapp: String(settingsDoc.whatsapp || fallbackSettings.whatsapp),
        taglineUrdu: String(settingsDoc.taglineUrdu || fallbackSettings.taglineUrdu),
        receiptFooterNote: String(settingsDoc.receiptFooterNote || fallbackSettings.receiptFooterNote),
        requireManualApproval: Boolean(settingsDoc.requireManualApproval),
        maskSensitiveCnicForRestrictedRoles: Boolean(settingsDoc.maskSensitiveCnicForRestrictedRoles),
        defaultReceiptPrefix: String(settingsDoc.defaultReceiptPrefix || 'RCP-IRF'),
        defaultAgreementPrefix: String(settingsDoc.defaultAgreementPrefix || 'AGR-IRF'),
        lastLocalBackupAt: fallbackSettings.lastLocalBackupAt,
      }
    : fallbackSettings;

  // Load WhatsApp AI settings, conversations (+ messages), and reminder templates
  let whatsappSettings: WhatsAppIntegrationSettings = DEFAULT_WHATSAPP_SETTINGS;
  try {
    const waSetSnap = await getDoc(doc(db, 'whatsappSettings', 'default'));
    counts['whatsappSettings'] = waSetSnap.exists() ? 1 : 0;
    if (waSetSnap.exists()) {
      const ws = waSetSnap.data();
      whatsappSettings = {
        aiGlobalEnabled: Boolean(ws.aiGlobalEnabled),
        defaultLanguage: (ws.defaultLanguage as WhatsAppIntegrationSettings['defaultLanguage']) || 'auto',
        autoHandoverOnPriceOrApproval: Boolean(ws.autoHandoverOnPriceOrApproval),
        businessHours: String(ws.businessHours || DEFAULT_WHATSAPP_SETTINGS.businessHours),
        approvedPaymentProcedures: String(ws.approvedPaymentProcedures || DEFAULT_WHATSAPP_SETTINGS.approvedPaymentProcedures),
        approvedInstallmentPolicy: String(ws.approvedInstallmentPolicy || DEFAULT_WHATSAPP_SETTINGS.approvedInstallmentPolicy),
        approvedLocationNotes: String(ws.approvedLocationNotes || DEFAULT_WHATSAPP_SETTINGS.approvedLocationNotes),
        coexistencePreferred: Boolean(ws.coexistencePreferred),
        dryRunOnly: Boolean(ws.dryRunOnly ?? true),
        allowOnlyApprovedTemplatesOutside24h: Boolean(ws.allowOnlyApprovedTemplatesOutside24h ?? true),
        ownerEscalationPhone: String(ws.ownerEscalationPhone || DEFAULT_WHATSAPP_SETTINGS.ownerEscalationPhone),
      };
    }
  } catch {
    counts['whatsappSettings'] = 0;
  }

  let supportThreads: SupportThread[] | undefined = undefined;
  try {
    const convDocs = await safeList('whatsappConversations');
    if (convDocs.length > 0) {
      supportThreads = await Promise.all(
        convDocs.map(async (cd) => {
          const d = cd.data();
          const msgSnap = await getDocs(query(collection(db, 'whatsappConversations', cd.id, 'messages'), limit(100)));
          const messages: SupportMessage[] = msgSnap.docs
            .map((md) => {
              const m = md.data();
              const ts = m.createdAt?.toDate ? m.createdAt.toDate() : new Date();
              return {
                id: md.id,
                sender: (m.sender as SupportMessage['sender']) || 'customer',
                authorName: String(m.authorName || ''),
                text: String(m.text || ''),
                timestamp: ts.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
                note: m.note ? String(m.note) : undefined,
                language: m.language as WhatsAppLanguage | undefined,
                source: m.source as SupportMessage['source'] | undefined,
                deliveryStatus: (m.deliveryStatus as MessageDeliveryStatus) || 'Draft',
                waMessageId: m.waMessageId ? String(m.waMessageId) : undefined,
                failureReason: m.failureReason ? String(m.failureReason) : undefined,
                approvedBy: m.approvedBy ? String(m.approvedBy) : undefined,
                _sortMs: ts.getTime(),
              };
            })
            .sort((a, b) => a._sortMs - b._sortMs)
            .map(({ _sortMs: _unused, ...rest }) => rest);

          return {
            id: cd.id,
            customerName: String(d.customerName || ''),
            phone: String(d.phone || ''),
            linkedCustomerId: d.linkedCustomerId ? String(d.linkedCustomerId) : undefined,
            topic: String(d.topic || ''),
            status: (d.status as SupportThread['status']) || 'AI Draft Queue',
            assignedTo: String(d.assignedTo || 'AI Draft Queue'),
            lastUpdated: d.updatedAt?.toDate ? d.updatedAt.toDate().toISOString().slice(0, 16).replace('T', ' ') : '',
            unread: Boolean(d.unread),
            aiEnabled: d.aiEnabled !== false,
            language: (d.language as WhatsAppLanguage) || 'Urdu',
            lastCustomerMessageAt: d.lastCustomerMessageAt ? String(d.lastCustomerMessageAt) : undefined,
            coexistenceMode: Boolean(d.coexistenceMode),
            handoverReason: d.handoverReason ? String(d.handoverReason) : undefined,
            messages,
            isDemo: Boolean(d.isDemo),
          };
        })
      );
    }
  } catch {
    counts['whatsappConversations'] = 0;
  }

  let whatsappTemplates: WhatsAppReminderTemplate[] = DEFAULT_WHATSAPP_TEMPLATES;
  try {
    const tplDocs = await safeList('whatsappTemplates');
    if (tplDocs.length > 0) {
      whatsappTemplates = tplDocs.map((td) => {
        const d = td.data();
        return {
          id: td.id,
          metaTemplateName: String(d.metaTemplateName || ''),
          title: String(d.title || ''),
          language: (d.language as WhatsAppLanguage) || 'Urdu',
          category: 'UTILITY',
          bodyText: String(d.bodyText || ''),
          approvalStatus: (d.approvalStatus as WhatsAppReminderTemplate['approvalStatus']) || 'Pending Meta Review',
          requiresManualApproval: Boolean(d.requiresManualApproval ?? true),
        };
      });
    }
  } catch {
    counts['whatsappTemplates'] = 0;
  }

  return {
    customers,
    products,
    agreements,
    payments,
    cashBook,
    reminders,
    staff,
    auditLogs,
    settings,
    whatsappSettings,
    whatsappTemplates,
    supportThreads,
    counts,
  };
}

// ------------------------------------------------------------------
// Write Operations (All synced atomically with Audit Integrity)
// ------------------------------------------------------------------
export async function fsCreateCustomerWithGuarantor(
  customer: Customer,
  uid: string
): Promise<void> {
  const cnicHash = await hashCnicDigits(normalizeCnicDigits(customer.cnic));
  const cId = sanitizeFirestoreId(customer.id);
  const gId = sanitizeFirestoreId(`GRT-${customer.id}`);
  const path = `customers/${cId}`;

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'customers', cId), {
      fullName: customer.fullName.slice(0, 120),
      fatherName: customer.fatherName.slice(0, 120),
      cnicMasked: maskCnic(customer.cnic, false),
      cnicHash,
      phone: customer.phone.slice(0, 20),
      whatsapp: (customer.whatsapp || customer.phone).slice(0, 20),
      villageArea: customer.villageArea.slice(0, 120),
      occupation: customer.occupation.slice(0, 120),
      monthlyIncomeText: customer.monthlyIncomeText.slice(0, 120),
      status: customer.status,
      guarantorId: gId,
      notes: (customer.notes || '').slice(0, 1000),
      isDemo: customer.isDemo,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // Isolated PII subcollection (blocked for Field Collectors)
    batch.set(doc(db, 'customers', cId, 'private', 'kyc'), {
      customerId: cId,
      cnic: customer.cnic,
      address: (customer.address || '').slice(0, 300),
      documentsCount: customer.documents.length,
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });

    // Separate top-level guarantors collection
    batch.set(doc(db, 'guarantors', gId), {
      customerId: cId,
      fullName: customer.guarantor.fullName.slice(0, 120),
      fatherName: (customer.guarantor.fatherName || '').slice(0, 120),
      cnicMasked: maskCnic(customer.guarantor.cnic, false),
      phone: (customer.guarantor.phone || '').slice(0, 20),
      relation: (customer.guarantor.relation || 'Guarantor').slice(0, 60),
      address: (customer.guarantor.address || '').slice(0, 240),
      occupation: (customer.guarantor.occupation || '').slice(0, 120),
      isDemo: customer.isDemo,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'guarantors', gId, 'private', 'identity'), {
      customerId: cId,
      cnic: customer.guarantor.cnic,
      address: (customer.guarantor.address || '').slice(0, 300),
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fsUpdateCustomerWithGuarantor(
  customer: Customer,
  uid: string
): Promise<void> {
  const cnicHash = await hashCnicDigits(normalizeCnicDigits(customer.cnic));
  const cId = sanitizeFirestoreId(customer.id);
  const gId = sanitizeFirestoreId(`GRT-${customer.id}`);
  const path = `customers/${cId}`;

  try {
    const custRef = doc(db, 'customers', cId);
    const grtRef = doc(db, 'guarantors', gId);
    const [custSnap, grtSnap] = await Promise.all([getDoc(custRef), getDoc(grtRef)]);
    if (!custSnap.exists()) {
      throw new Error('Customer record does not exist in Cloud Firestore yet. Run "Migrate Local Data to Cloud" in Settings & Backup first.');
    }

    const batch = writeBatch(db);
    batch.update(custRef, {
      fullName: customer.fullName.slice(0, 120),
      fatherName: customer.fatherName.slice(0, 120),
      cnicMasked: maskCnic(customer.cnic, false),
      cnicHash,
      phone: customer.phone.slice(0, 20),
      whatsapp: (customer.whatsapp || customer.phone).slice(0, 20),
      villageArea: customer.villageArea.slice(0, 120),
      occupation: customer.occupation.slice(0, 120),
      monthlyIncomeText: customer.monthlyIncomeText.slice(0, 120),
      status: customer.status,
      guarantorId: gId,
      notes: (customer.notes || '').slice(0, 1000),
      updatedAt: serverTimestamp(),
    });

    if (/^\d{5}-\d{7}-\d$/.test(customer.cnic)) {
      batch.set(doc(db, 'customers', cId, 'private', 'kyc'), {
        customerId: cId,
        cnic: customer.cnic,
        address: (customer.address || '').slice(0, 300),
        documentsCount: customer.documents.length,
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      });
    }

    if (grtSnap.exists()) {
      batch.update(grtRef, {
        fullName: customer.guarantor.fullName.slice(0, 120),
        fatherName: (customer.guarantor.fatherName || '').slice(0, 120),
        cnicMasked: maskCnic(customer.guarantor.cnic, false),
        phone: (customer.guarantor.phone || '').slice(0, 20),
        relation: (customer.guarantor.relation || 'Guarantor').slice(0, 60),
        address: (customer.guarantor.address || '').slice(0, 240),
        occupation: (customer.guarantor.occupation || '').slice(0, 120),
        updatedAt: serverTimestamp(),
      });
    }

    if (/^\d{5}-\d{7}-\d$/.test(customer.guarantor.cnic)) {
      batch.set(doc(db, 'guarantors', gId, 'private', 'identity'), {
        customerId: cId,
        cnic: customer.guarantor.cnic,
        address: (customer.guarantor.address || '').slice(0, 300),
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function fsCreateProductAndInventory(product: Product, uid: string): Promise<void> {
  const pId = sanitizeFirestoreId(product.id);
  const path = `products/${pId}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'products', pId), {
      sku: product.sku.slice(0, 60),
      name: product.name.slice(0, 160),
      category: product.category,
      brand: (product.brand || '').slice(0, 80),
      model: (product.model || '').slice(0, 100),
      serialOrImei: (product.serialOrImei || '').slice(0, 100),
      supplier: (product.supplier || '').slice(0, 160),
      unitCostManual: product.unitCostManual,
      cashPriceManual: product.cashPriceManual,
      description: (product.description || '').slice(0, 600),
      isDemo: product.isDemo,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'inventory', pId), {
      productId: pId,
      sku: product.sku.slice(0, 60),
      stockQty: product.stockQty,
      reorderLevel: product.reorderLevel,
      status: product.status,
      lastAdjustmentReason: 'Initial record',
      isDemo: product.isDemo,
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fsUpdateProductAndInventory(product: Product, uid: string): Promise<void> {
  const pId = sanitizeFirestoreId(product.id);
  const path = `products/${pId}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'products', pId), {
      sku: product.sku.slice(0, 60),
      name: product.name.slice(0, 160),
      category: product.category,
      brand: (product.brand || '').slice(0, 80),
      model: (product.model || '').slice(0, 100),
      serialOrImei: (product.serialOrImei || '').slice(0, 100),
      supplier: (product.supplier || '').slice(0, 160),
      unitCostManual: product.unitCostManual,
      cashPriceManual: product.cashPriceManual,
      description: (product.description || '').slice(0, 600),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'inventory', pId), {
      productId: pId,
      sku: product.sku.slice(0, 60),
      stockQty: product.stockQty,
      reorderLevel: product.reorderLevel,
      status: product.status,
      lastAdjustmentReason: 'Product details updated',
      isDemo: product.isDemo,
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function fsUpdateInventoryStock(
  productId: string,
  sku: string,
  stockQty: number,
  reorderLevel: number,
  status: Product['status'],
  reason: string,
  isDemo: boolean,
  uid: string
): Promise<void> {
  const pId = sanitizeFirestoreId(productId);
  const path = `inventory/${pId}`;
  try {
    await setDoc(doc(db, 'inventory', pId), {
      productId: pId,
      sku: sku.slice(0, 60),
      stockQty,
      reorderLevel,
      status,
      lastAdjustmentReason: reason.slice(0, 240),
      isDemo,
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function fsCreateAgreementAndApplication(
  agr: FinancingAgreement,
  uid: string
): Promise<void> {
  const aId = sanitizeFirestoreId(agr.id);
  const appId = sanitizeFirestoreId(`APP-${agr.id}`);
  const path = `financingAgreements/${aId}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'financingApplications', appId), {
      customerId: sanitizeFirestoreId(agr.customerId),
      customerName: agr.customerName.slice(0, 120),
      productId: sanitizeFirestoreId(agr.productId),
      productName: agr.productName.slice(0, 160),
      mode: agr.mode,
      status: agr.status === 'Pending Review' ? 'Pending Review' : 'Approved',
      costPriceManual: agr.costPriceManual,
      agreedPriceManual: agr.agreedPriceManual,
      advanceManual: agr.advanceManual,
      remainingBalanceManual: agr.remainingBalanceManual,
      tenureMonthsManual: agr.tenureMonthsManual,
      monthlyInstallmentManual: agr.monthlyInstallmentManual,
      startDate: agr.startDate.slice(0, 20),
      firstDueDate: agr.firstDueDate.slice(0, 20),
      purpose: (agr.purpose || '').slice(0, 240),
      guarantorSummary: (agr.guarantorSummary || '').slice(0, 180),
      manualTermsNote: (agr.manualTermsNote || '').slice(0, 600),
      isDemo: agr.isDemo,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'financingAgreements', aId), {
      agreementNo: agr.agreementNo.slice(0, 60),
      applicationId: appId,
      customerId: sanitizeFirestoreId(agr.customerId),
      customerName: agr.customerName.slice(0, 120),
      customerCnicMasked: maskCnic(agr.customerCnic, false),
      productId: sanitizeFirestoreId(agr.productId),
      productName: agr.productName.slice(0, 160),
      mode: agr.mode,
      status: agr.status,
      costPriceManual: agr.costPriceManual,
      agreedPriceManual: agr.agreedPriceManual,
      advanceManual: agr.advanceManual,
      remainingBalanceManual: agr.remainingBalanceManual,
      tenureMonthsManual: agr.tenureMonthsManual,
      monthlyInstallmentManual: agr.monthlyInstallmentManual,
      startDate: agr.startDate.slice(0, 20),
      firstDueDate: agr.firstDueDate.slice(0, 20),
      purpose: (agr.purpose || '').slice(0, 240),
      guarantorSummary: (agr.guarantorSummary || '').slice(0, 180),
      shariahChecklistVerified: agr.shariahChecklistVerified,
      possessionDelivered: agr.possessionDelivered,
      manualTermsNote: (agr.manualTermsNote || '').slice(0, 600),
      isDemo: agr.isDemo,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fsApproveAgreement(
  agrId: string,
  nextStatus: FinancingAgreement['status'],
  approvedBy: string,
  uid: string,
  approvedAt: string,
  checklistVerified: boolean,
  possessionDelivered: boolean
): Promise<void> {
  const aId = sanitizeFirestoreId(agrId);
  const path = `financingAgreements/${aId}`;
  try {
    await updateDoc(doc(db, 'financingAgreements', aId), {
      status: nextStatus,
      approvedBy: approvedBy.slice(0, 120),
      approvedByUid: uid,
      approvedAt: approvedAt.slice(0, 30),
      shariahChecklistVerified: checklistVerified,
      possessionDelivered,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function fsSaveInstallmentRow(
  agr: FinancingAgreement,
  row: InstallmentRow,
  uid: string
): Promise<void> {
  const sId = sanitizeFirestoreId(row.id);
  const path = `installmentSchedules/${sId}`;
  try {
    const ref = doc(db, 'installmentSchedules', sId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        dueDate: row.dueDate.slice(0, 20),
        amountDueManual: row.amountDueManual,
        notes: (row.notes || '').slice(0, 400),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        agreementId: sanitizeFirestoreId(agr.id),
        agreementNo: agr.agreementNo.slice(0, 60),
        customerId: sanitizeFirestoreId(agr.customerId),
        customerName: agr.customerName.slice(0, 120),
        installmentNo: row.installmentNo,
        dueDate: row.dueDate.slice(0, 20),
        amountDueManual: row.amountDueManual,
        amountPaid: row.amountPaid,
        status: row.status,
        paidDate: row.paidDate || '',
        lastReceiptId: row.lastReceiptId || '',
        notes: (row.notes || '').slice(0, 400),
        isDemo: agr.isDemo,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fsPostImmutablePayment(
  payment: PaymentTransaction,
  cashEntry: CashBookEntry,
  updatedRow: InstallmentRow,
  uid: string
): Promise<{ ok: boolean; duplicate?: boolean; idempotencyKey: string }> {
  const idempotencyKey = buildPaymentIdempotencyKey(
    payment.agreementId,
    payment.installmentId,
    payment.paymentDate,
    payment.amount,
    payment.referenceNo,
    payment.type
  );
  const path = `payments/${idempotencyKey}`;

  try {
    const existingSnap = await getDoc(doc(db, 'payments', idempotencyKey));
    if (existingSnap.exists()) {
      return { ok: false, duplicate: true, idempotencyKey };
    }

    const batch = writeBatch(db);
    batch.set(doc(db, 'payments', idempotencyKey), {
      receiptNo: payment.receiptNo.slice(0, 60),
      idempotencyKey,
      agreementId: sanitizeFirestoreId(payment.agreementId),
      agreementNo: payment.agreementNo.slice(0, 60),
      installmentId: sanitizeFirestoreId(payment.installmentId),
      installmentNo: payment.installmentNo,
      customerId: sanitizeFirestoreId(payment.customerId),
      customerName: payment.customerName.slice(0, 120),
      customerPhone: (payment.customerPhone || '').slice(0, 20),
      amount: payment.amount,
      method: payment.method,
      referenceNo: payment.referenceNo.slice(0, 80),
      collectedBy: payment.collectedBy.slice(0, 120),
      paymentDate: payment.paymentDate.slice(0, 20),
      type: payment.type,
      ...(payment.reversesTransactionId ? { reversesTransactionId: sanitizeFirestoreId(payment.reversesTransactionId) } : {}),
      ...(payment.reversalReason ? { reversalReason: payment.reversalReason.slice(0, 300) } : {}),
      notes: (payment.notes || '').slice(0, 500),
      isDemo: payment.isDemo,
      createdBy: uid,
      createdAt: serverTimestamp(),
    });

    batch.set(doc(db, 'receipts', idempotencyKey), {
      paymentId: idempotencyKey,
      receiptNo: payment.receiptNo.slice(0, 60),
      agreementId: sanitizeFirestoreId(payment.agreementId),
      agreementNo: payment.agreementNo.slice(0, 60),
      customerId: sanitizeFirestoreId(payment.customerId),
      customerName: payment.customerName.slice(0, 120),
      customerPhone: (payment.customerPhone || '').slice(0, 20),
      installmentNo: payment.installmentNo,
      amount: payment.amount,
      method: payment.method,
      referenceNo: payment.referenceNo.slice(0, 80),
      collectedBy: payment.collectedBy.slice(0, 120),
      paymentDate: payment.paymentDate.slice(0, 20),
      type: payment.type,
      whatsappShareStatus: payment.whatsappShareStatus,
      notes: (payment.notes || '').slice(0, 500),
      isDemo: payment.isDemo,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'expenses', sanitizeFirestoreId(cashEntry.id)), {
      entryNo: cashEntry.entryNo.slice(0, 60),
      date: cashEntry.date.slice(0, 20),
      direction: cashEntry.direction,
      category: cashEntry.category.slice(0, 60),
      account: cashEntry.account,
      amount: cashEntry.amount,
      description: cashEntry.description.slice(0, 400),
      referenceId: (cashEntry.referenceId || '').slice(0, 80),
      recordedBy: cashEntry.recordedBy.slice(0, 120),
      isDemo: cashEntry.isDemo,
      createdBy: uid,
      createdAt: serverTimestamp(),
    });

    const scheduleRef = doc(db, 'installmentSchedules', sanitizeFirestoreId(updatedRow.id));
    const scheduleSnap = await getDoc(scheduleRef);
    if (scheduleSnap.exists()) {
      batch.update(scheduleRef, {
        amountPaid: updatedRow.amountPaid,
        status: updatedRow.status,
        paidDate: updatedRow.paidDate || '',
        lastReceiptId: updatedRow.lastReceiptId || '',
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return { ok: true, idempotencyKey };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fsCreateExpenseEntry(entry: CashBookEntry, uid: string): Promise<void> {
  const eId = sanitizeFirestoreId(entry.id);
  const path = `expenses/${eId}`;
  try {
    await setDoc(doc(db, 'expenses', eId), {
      entryNo: entry.entryNo.slice(0, 60),
      date: entry.date.slice(0, 20),
      direction: entry.direction,
      category: entry.category.slice(0, 60),
      account: entry.account,
      amount: entry.amount,
      description: entry.description.slice(0, 400),
      referenceId: (entry.referenceId || '').slice(0, 80),
      recordedBy: entry.recordedBy.slice(0, 120),
      isDemo: entry.isDemo,
      createdBy: uid,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function fsCreateReminder(rem: ReminderRecord, uid: string): Promise<void> {
  const rId = sanitizeFirestoreId(rem.id);
  const path = `reminders/${rId}`;
  try {
    await setDoc(doc(db, 'reminders', rId), {
      agreementNo: rem.agreementNo.slice(0, 60),
      customerName: rem.customerName.slice(0, 120),
      phone: rem.phone.slice(0, 20),
      dueDate: rem.dueDate.slice(0, 20),
      amountDue: rem.amountDue,
      channel: rem.channel,
      language: rem.language,
      templateText: rem.templateText.slice(0, 1000),
      status: rem.status,
      approvalStatus: rem.approvalStatus || 'Pending Approval',
      deliveryStatus: rem.deliveryStatus || 'Draft',
      ...(rem.metaTemplateName ? { metaTemplateName: rem.metaTemplateName.slice(0, 80) } : {}),
      ...(rem.approvedBy ? { approvedBy: rem.approvedBy.slice(0, 120) } : {}),
      ...(rem.approvedAt ? { approvedAt: rem.approvedAt.slice(0, 40) } : {}),
      isDemo: rem.isDemo,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function fsUpdateReminderApproval(
  reminderId: string,
  approvalStatus: 'Pending Approval' | 'Approved' | 'Rejected',
  approvedBy: string,
  approvedAt: string,
  deliveryStatus?: MessageDeliveryStatus
): Promise<void> {
  const rId = sanitizeFirestoreId(reminderId);
  const path = `reminders/${rId}`;
  try {
    const ref = doc(db, 'reminders', rId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    await updateDoc(ref, {
      approvalStatus,
      approvedBy: approvedBy.slice(0, 120),
      approvedAt: approvedAt.slice(0, 40),
      ...(deliveryStatus ? { deliveryStatus } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function fsUpdateReceiptShareStatus(
  receiptId: string,
  whatsappShareStatus: PaymentTransaction['whatsappShareStatus']
): Promise<void> {
  const rId = sanitizeFirestoreId(receiptId);
  const path = `receipts/${rId}`;
  try {
    await updateDoc(doc(db, 'receipts', rId), {
      whatsappShareStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function fsUpdateReminderStatus(
  reminderId: string,
  status: ReminderRecord['status'],
  deliveryStatus?: MessageDeliveryStatus
): Promise<void> {
  const rId = sanitizeFirestoreId(reminderId);
  const path = `reminders/${rId}`;
  try {
    const ref = doc(db, 'reminders', rId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    await updateDoc(ref, {
      status,
      ...(deliveryStatus ? { deliveryStatus } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function fsSaveWhatsAppSettings(
  settings: WhatsAppIntegrationSettings,
  uid: string
): Promise<void> {
  const path = 'whatsappSettings/default';
  try {
    await setDoc(doc(db, 'whatsappSettings', 'default'), {
      aiGlobalEnabled: Boolean(settings.aiGlobalEnabled),
      defaultLanguage: settings.defaultLanguage,
      autoHandoverOnPriceOrApproval: Boolean(settings.autoHandoverOnPriceOrApproval),
      businessHours: settings.businessHours.slice(0, 200),
      approvedPaymentProcedures: settings.approvedPaymentProcedures.slice(0, 600),
      approvedInstallmentPolicy: settings.approvedInstallmentPolicy.slice(0, 600),
      approvedLocationNotes: settings.approvedLocationNotes.slice(0, 300),
      coexistencePreferred: Boolean(settings.coexistencePreferred),
      dryRunOnly: Boolean(settings.dryRunOnly),
      allowOnlyApprovedTemplatesOutside24h: Boolean(settings.allowOnlyApprovedTemplatesOutside24h),
      ownerEscalationPhone: settings.ownerEscalationPhone.slice(0, 24),
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fsSaveWhatsAppConversation(
  thread: SupportThread,
  uid: string
): Promise<void> {
  const tId = sanitizeFirestoreId(thread.id);
  const path = `whatsappConversations/${tId}`;
  try {
    const ref = doc(db, 'whatsappConversations', tId);
    const snap = await getDoc(ref);
    const payload = {
      customerName: thread.customerName.slice(0, 120),
      phone: thread.phone.slice(0, 24),
      ...(thread.linkedCustomerId ? { linkedCustomerId: sanitizeFirestoreId(thread.linkedCustomerId) } : {}),
      topic: thread.topic.slice(0, 200),
      status: thread.status,
      assignedTo: thread.assignedTo.slice(0, 120),
      aiEnabled: thread.aiEnabled !== false,
      language: thread.language || 'Urdu',
      unread: Boolean(thread.unread),
      ...(thread.lastCustomerMessageAt ? { lastCustomerMessageAt: thread.lastCustomerMessageAt.slice(0, 40) } : {}),
      coexistenceMode: Boolean(thread.coexistenceMode),
      ...(thread.handoverReason ? { handoverReason: thread.handoverReason.slice(0, 240) } : {}),
      isDemo: Boolean(thread.isDemo),
      updatedAt: serverTimestamp(),
    };
    if (snap.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, {
        ...payload,
        createdBy: uid,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fsSaveWhatsAppMessage(
  threadId: string,
  msg: SupportMessage
): Promise<void> {
  const tId = sanitizeFirestoreId(threadId);
  const mId = sanitizeFirestoreId(msg.id);
  const path = `whatsappConversations/${tId}/messages/${mId}`;
  try {
    await setDoc(doc(db, 'whatsappConversations', tId, 'messages', mId), {
      sender: msg.sender,
      authorName: msg.authorName.slice(0, 120),
      text: msg.text.slice(0, 2000),
      ...(msg.note ? { note: msg.note.slice(0, 400) } : {}),
      ...(msg.language ? { language: msg.language } : {}),
      ...(msg.source ? { source: msg.source } : {}),
      deliveryStatus: msg.deliveryStatus || 'Draft',
      ...(msg.waMessageId ? { waMessageId: msg.waMessageId.slice(0, 128) } : {}),
      ...(msg.failureReason ? { failureReason: msg.failureReason.slice(0, 300) } : {}),
      ...(msg.approvedBy ? { approvedBy: msg.approvedBy.slice(0, 120) } : {}),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function fsUpdateWhatsAppMessageStatus(
  threadId: string,
  messageId: string,
  deliveryStatus: MessageDeliveryStatus,
  failureReason?: string
): Promise<void> {
  const tId = sanitizeFirestoreId(threadId);
  const mId = sanitizeFirestoreId(messageId);
  const path = `whatsappConversations/${tId}/messages/${mId}`;
  try {
    await updateDoc(doc(db, 'whatsappConversations', tId, 'messages', mId), {
      deliveryStatus,
      ...(failureReason ? { failureReason: failureReason.slice(0, 300) } : {}),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function fsSaveWhatsAppTemplate(
  tpl: WhatsAppReminderTemplate,
  uid: string
): Promise<void> {
  const id = sanitizeFirestoreId(tpl.id);
  const path = `whatsappTemplates/${id}`;
  try {
    await setDoc(doc(db, 'whatsappTemplates', id), {
      metaTemplateName: tpl.metaTemplateName.slice(0, 80),
      title: tpl.title.slice(0, 120),
      language: tpl.language,
      category: 'UTILITY',
      bodyText: tpl.bodyText.slice(0, 1000),
      approvalStatus: tpl.approvalStatus,
      requiresManualApproval: Boolean(tpl.requiresManualApproval),
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fsSaveStaffMember(member: StaffMember, uid: string): Promise<void> {
  const sId = sanitizeFirestoreId(member.id);
  const path = `staff/${sId}`;
  try {
    await setDoc(doc(db, 'staff', sId), {
      fullName: member.fullName.slice(0, 120),
      role: member.role,
      phone: (member.phone || '').slice(0, 20),
      email: (member.email || '').slice(0, 180),
      branch: member.branch.slice(0, 120),
      status: member.status,
      joinedDate: member.joinedDate.slice(0, 20),
      isOwner: Boolean(member.isOwner),
      isDemo: member.isDemo,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fsUpdateStaffMember(member: StaffMember): Promise<void> {
  const sId = sanitizeFirestoreId(member.id);
  const path = `staff/${sId}`;
  try {
    await updateDoc(doc(db, 'staff', sId), {
      fullName: member.fullName.slice(0, 120),
      role: member.role,
      phone: (member.phone || '').slice(0, 20),
      email: (member.email || '').slice(0, 180),
      branch: member.branch.slice(0, 120),
      status: member.status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function fsSaveBusinessSettings(settings: BusinessSettings, uid: string): Promise<void> {
  const path = 'businessSettings/default';
  try {
    await setDoc(doc(db, 'businessSettings', 'default'), {
      businessName: settings.businessName.slice(0, 200),
      ownerName: settings.ownerName.slice(0, 120),
      location: settings.location.slice(0, 240),
      whatsapp: settings.whatsapp.slice(0, 24),
      taglineUrdu: settings.taglineUrdu.slice(0, 160),
      receiptFooterNote: settings.receiptFooterNote.slice(0, 500),
      requireManualApproval: settings.requireManualApproval,
      maskSensitiveCnicForRestrictedRoles: settings.maskSensitiveCnicForRestrictedRoles,
      defaultReceiptPrefix: settings.defaultReceiptPrefix.slice(0, 20),
      defaultAgreementPrefix: settings.defaultAgreementPrefix.slice(0, 20),
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// Explicit, one-time Owner-initiated migration of existing local DEMO data to Cloud Firestore
export async function migrateLocalSnapshotToFirestore(
  snapshot: ERPDatabaseSnapshot,
  uid: string
): Promise<number> {
  let written = 0;

  await fsSaveBusinessSettings(snapshot.settings, uid);
  written += 1;

  for (const s of snapshot.staff.slice(0, 10)) {
    await fsSaveStaffMember(s, uid);
    written += 1;
  }

  for (const c of snapshot.customers.slice(0, 10)) {
    await fsCreateCustomerWithGuarantor(c, uid);
    written += 2;
  }

  for (const p of snapshot.products.slice(0, 10)) {
    await fsCreateProductAndInventory(p, uid);
    written += 2;
  }

  for (const a of snapshot.agreements.slice(0, 10)) {
    await fsCreateAgreementAndApplication(a, uid);
    written += 2;
    for (const row of a.schedule.slice(0, 10)) {
      await fsSaveInstallmentRow(a, row, uid);
      written += 1;
    }
  }

  for (const exp of snapshot.cashBook.slice(0, 10)) {
    await fsCreateExpenseEntry(exp, uid);
    written += 1;
  }

  for (const rem of snapshot.reminders.slice(0, 10)) {
    await fsCreateReminder(rem, uid);
    written += 1;
  }

  await writeAuditLogToFirestore(
    {
      id: `AUD-MIG-${Date.now()}`,
      timestamp: new Date().toISOString(),
      actorName: snapshot.settings.ownerName,
      actorRole: StaffRole.Owner,
      module: 'Firebase Migration',
      action: 'LOCAL_DATA_MIGRATED',
      targetId: 'CLOUD-FIRESTORE',
      summary: `Owner migrated local records (${written} documents written) to Cloud Firestore.`,
      severity: 'warning',
    },
    uid
  );

  return written;
}
