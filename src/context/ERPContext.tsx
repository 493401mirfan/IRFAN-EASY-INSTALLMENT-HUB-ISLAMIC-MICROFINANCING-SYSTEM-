import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import { createInitialDemoSnapshot } from '../data/demoData';
import { clearERPSnapshot, loadERPSnapshot, saveERPSnapshot, validateBackupSnapshot } from '../db/indexedDb';
import {
  auth,
  buildPaymentIdempotencyKey,
  clearGoogleAccessToken,
  connectGoogleTasks,
  getGoogleAccessToken,
  isTransientOfflineError,
  testConnection,
} from '../firebase/config';
import {
  ensureUserProfile,
  FirebaseUserProfile,
  fsApproveAgreement,
  fsCreateAgreementAndApplication,
  fsCreateCustomerWithGuarantor,
  fsCreateExpenseEntry,
  fsCreateProductAndInventory,
  fsCreateReminder,
  fsPostImmutablePayment,
  fsSaveBusinessSettings,
  fsSaveInstallmentRow,
  fsSaveStaffMember,
  fsSaveWhatsAppConversation,
  fsSaveWhatsAppMessage,
  fsSaveWhatsAppSettings,
  fsSaveWhatsAppTemplate,
  fsUpdateCustomerWithGuarantor,
  fsUpdateInventoryStock,
  fsUpdateProductAndInventory,
  fsUpdateReceiptShareStatus,
  fsUpdateReminderApproval,
  fsUpdateReminderStatus,
  fsUpdateStaffMember,
  fsUpdateWhatsAppMessageStatus,
  loadAllCollectionsFromFirestore,
  migrateLocalSnapshotToFirestore,
  writeAuditLogToFirestore,
} from '../firebase/erpFirestoreService';
import { DEFAULT_WHATSAPP_SETTINGS, DEFAULT_WHATSAPP_TEMPLATES } from '../data/whatsappDefaults';
import {
  AgreementStatus,
  AuditLogEntry,
  BusinessSettings,
  CashBookEntry,
  Customer,
  ERPDatabaseSnapshot,
  FinancingAgreement,
  InstallmentRow,
  InstallmentStatus,
  MessageDeliveryStatus,
  PaymentMethod,
  PaymentTransaction,
  Product,
  ReminderRecord,
  RolePermissions,
  StaffMember,
  StaffRole,
  SupportMessage,
  SupportThread,
  WhatsAppIntegrationSettings,
  WhatsAppLanguage,
  WhatsAppReminderTemplate,
} from '../types/erp';
import { generateId, getRolePermissions, getTodayISO, normalizeCnicDigits } from '../utils/formatters';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

interface RecordPaymentInput {
  agreementId: string;
  installmentId: string;
  amount: number;
  method: PaymentMethod;
  referenceNo: string;
  paymentDate: string;
  notes: string;
}

export type ConnectionStatus = 'checking' | 'connected' | 'offline' | 'error';

interface ERPContextValue {
  data: ERPDatabaseSnapshot;
  isLoading: boolean;
  dbError: string | null;
  activeRole: StaffRole;
  activeActorName: string;
  permissions: RolePermissions;
  setActiveRole: (role: StaffRole) => void;
  toasts: ToastMessage[];
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
  dismissToast: (id: string) => void;

  // Real Firebase Auth & Firestore Status
  authReady: boolean;
  firebaseUser: User | null;
  userProfile: FirebaseUserProfile | null;
  offlineDemoMode: boolean;
  setOfflineDemoMode: (val: boolean) => void;
  connectionStatus: ConnectionStatus;
  connectionError: string | null;
  isCloudSynced: boolean;
  firestoreSyncing: boolean;
  cloudSaving: boolean;
  firestoreCounts: Record<string, number>;
  refreshFromFirestore: () => Promise<void>;
  migrateLocalToFirestore: () => Promise<void>;
  signOutUser: () => Promise<void>;
  googleAccessToken: string | null;
  authorizeGoogleTasks: () => Promise<string>;
  clearGoogleTasksSession: () => void;

  // Customers
  addCustomer: (customer: Omit<Customer, 'id' | 'createdAt' | 'isDemo'>) => { ok: boolean; error?: string };
  updateCustomer: (id: string, patch: Partial<Customer>) => { ok: boolean; error?: string };

  // Products
  addProduct: (product: Omit<Product, 'id' | 'updatedAt' | 'isDemo' | 'status'>) => void;
  updateProduct: (id: string, patch: Partial<Product>) => void;
  adjustStock: (id: string, delta: number, reason: string) => void;

  // Agreements (strictly manual values)
  addAgreement: (agreement: Omit<FinancingAgreement, 'id' | 'agreementNo' | 'createdAt' | 'isDemo'>) => void;
  approveAgreement: (id: string, checklistVerified: boolean, possessionDelivered: boolean) => void;
  updateAgreementSchedule: (agreementId: string, schedule: InstallmentRow[]) => void;

  // Immutable Payments & Reversals
  recordPayment: (input: RecordPaymentInput) => PaymentTransaction | null;
  reversePayment: (transactionId: string, reason: string) => { ok: boolean; error?: string };
  updatePaymentShareStatus: (transactionId: string, status: PaymentTransaction['whatsappShareStatus']) => void;

  // Cash Book
  addCashBookEntry: (entry: Omit<CashBookEntry, 'id' | 'entryNo' | 'createdAt' | 'isDemo' | 'recordedBy'>) => void;

  // WhatsApp AI Support, Coexistence & Handover
  takeOverThread: (threadId: string, reason?: string) => void;
  resolveThread: (threadId: string) => void;
  addStaffThreadReply: (threadId: string, text: string, deliveryStatus?: MessageDeliveryStatus, source?: SupportMessage['source'], note?: string) => SupportMessage | null;
  addThreadMessage: (threadId: string, msg: SupportMessage, threadPatch?: Partial<SupportThread>) => void;
  toggleThreadAI: (threadId: string, enabled: boolean) => void;
  createSupportThread: (customerName: string, phone: string, language: WhatsAppLanguage, firstMessage: string, isLocalTest?: boolean) => SupportThread;
  updateThreadMessageStatus: (threadId: string, messageId: string, status: MessageDeliveryStatus, failureReason?: string) => void;
  whatsappSettings: WhatsAppIntegrationSettings;
  whatsappTemplates: WhatsAppReminderTemplate[];
  updateWhatsAppSettings: (patch: Partial<WhatsAppIntegrationSettings>) => void;
  updateWhatsAppTemplate: (tpl: WhatsAppReminderTemplate) => void;

  // Reminders
  addReminder: (rem: Omit<ReminderRecord, 'id' | 'preparedAt' | 'isDemo'>) => void;
  updateReminderStatus: (id: string, status: ReminderRecord['status'], deliveryStatus?: MessageDeliveryStatus) => void;
  approveReminder: (id: string, approvalStatus: 'Pending Approval' | 'Approved' | 'Rejected') => void;

  // Staff
  addStaffMember: (member: Omit<StaffMember, 'id' | 'isDemo'>) => void;
  toggleStaffStatus: (id: string) => void;

  // Settings & Backup
  updateSettings: (patch: Partial<BusinessSettings>) => void;
  exportBackupJson: () => void;
  restoreBackupJson: (raw: unknown) => { ok: boolean; error?: string };
  resetDemoDatabase: () => Promise<void>;
}

const ERPContext = createContext<ERPContextValue | null>(null);

function deriveProductStatus(stockQty: number, reorderLevel: number): Product['status'] {
  if (stockQty <= 0) return 'Out of Stock';
  if (stockQty <= reorderLevel) return 'Low Stock';
  return 'In Stock';
}

export const ERPProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [data, setData] = useState<ERPDatabaseSnapshot>(() => createInitialDemoSnapshot());
  const [isLoading, setIsLoading] = useState(true);
  const [dbError, setDbError] = useState<string | null>(null);
  const [previewRole, setPreviewRole] = useState<StaffRole>(StaffRole.Owner);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Firebase state
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<FirebaseUserProfile | null>(null);
  const [offlineDemoMode, setOfflineDemoMode] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('checking');
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [isCloudSynced, setIsCloudSynced] = useState(false);
  const [firestoreSyncing, setFirestoreSyncing] = useState(false);
  const [cloudSaving, setCloudSaving] = useState(false);
  const [firestoreCounts, setFirestoreCounts] = useState<Record<string, number>>({});
  const [googleAccessToken, setGoogleAccessTokenState] = useState<string | null>(() => getGoogleAccessToken());

  const bumpCloudCount = useCallback((cols: string[]) => {
    setFirestoreCounts((prev) => {
      const next = { ...prev };
      for (const c of cols) {
        next[c] = (next[c] || 0) + 1;
      }
      return next;
    });
  }, []);

  const extractErrorText = useCallback((err: unknown, fallback: string): string => {
    if (!(err instanceof Error)) return fallback;
    try {
      const parsed = JSON.parse(err.message);
      if (parsed && typeof parsed.error === 'string') {
        return `${parsed.error}${parsed.path ? ` (${parsed.path})` : ''}`;
      }
    } catch {
      // Plain error message
    }
    return err.message || fallback;
  }, []);

  const notify = useCallback((type: ToastMessage['type'], text: string) => {
    const id = generateId('TST');
    setToasts((prev) => [...prev, { id, type, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Real startup Firestore reachability probe
  useEffect(() => {
    let mounted = true;
    (async () => {
      const res = await testConnection();
      if (!mounted) return;
      if (res.ok) {
        setConnectionStatus('connected');
        setConnectionError(null);
      } else {
        setConnectionStatus(res.error?.toLowerCase().includes('offline') ? 'offline' : 'error');
        setConnectionError(res.error || 'Could not reach Cloud Firestore.');
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // Load initial IndexedDB snapshot (preserves all existing offline data!)
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const stored = await loadERPSnapshot();
        if (!active) return;
        if (stored && Array.isArray(stored.customers)) {
          setData(stored);
        } else {
          const seed = createInitialDemoSnapshot();
          setData(seed);
          await saveERPSnapshot(seed);
        }
      } catch (err) {
        if (!active) return;
        setDbError(err instanceof Error ? err.message : 'Unable to initialize local IndexedDB.');
      } finally {
        if (active) setIsLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const commit = useCallback(
    (updater: (prev: ERPDatabaseSnapshot) => ERPDatabaseSnapshot) => {
      setData((prev) => {
        const next = updater(prev);
        const stamped: ERPDatabaseSnapshot = { ...next, exportedAt: new Date().toISOString() };
        saveERPSnapshot(stamped).catch((err) => {
          setDbError(err instanceof Error ? err.message : 'Failed to save changes locally.');
        });
        return stamped;
      });
    },
    []
  );

  // Real Firebase Auth listener + authoritative role profile load
  const loadCloudData = useCallback(
    async (profile: FirebaseUserProfile) => {
      if (profile.status !== 'Active' || profile.role === 'Pending') return;
      setFirestoreSyncing(true);
      try {
        const cloud = await loadAllCollectionsFromFirestore(profile.role as StaffRole, data.settings);
        setFirestoreCounts(cloud.counts);
        // Only replace local demo collections if Firestore actually has records
        const totalCloudDocs = Object.values(cloud.counts).reduce((s, n) => s + n, 0);
        if (totalCloudDocs > 0) {
          commit((prev) => ({
            ...prev,
            customers: cloud.customers && cloud.customers.length > 0 ? cloud.customers : prev.customers,
            products: cloud.products && cloud.products.length > 0 ? cloud.products : prev.products,
            agreements: cloud.agreements && cloud.agreements.length > 0 ? cloud.agreements : prev.agreements,
            payments: cloud.payments && cloud.payments.length > 0 ? cloud.payments : prev.payments,
            cashBook: cloud.cashBook && cloud.cashBook.length > 0 ? cloud.cashBook : prev.cashBook,
            reminders: cloud.reminders && cloud.reminders.length > 0 ? cloud.reminders : prev.reminders,
            staff: cloud.staff && cloud.staff.length > 0 ? cloud.staff : prev.staff,
            auditLogs: cloud.auditLogs && cloud.auditLogs.length > 0 ? cloud.auditLogs : prev.auditLogs,
            supportThreads: cloud.supportThreads && cloud.supportThreads.length > 0 ? cloud.supportThreads : prev.supportThreads,
            settings: cloud.settings || prev.settings,
            whatsappSettings: cloud.whatsappSettings || prev.whatsappSettings || DEFAULT_WHATSAPP_SETTINGS,
            whatsappTemplates: cloud.whatsappTemplates && cloud.whatsappTemplates.length > 0 ? cloud.whatsappTemplates : prev.whatsappTemplates || DEFAULT_WHATSAPP_TEMPLATES,
          }));
        }
        setIsCloudSynced(true);
        setConnectionStatus('connected');
        setDbError(null);
      } catch (err) {
        const msg = extractErrorText(err, 'Failed to sync from Cloud Firestore.');
        if (isTransientOfflineError(err) || msg.toLowerCase().includes('client is offline')) {
          setIsCloudSynced(false);
          setConnectionStatus('offline');
          setDbError('Temporarily offline — showing local cached records. Cloud sync will resume automatically when your connection returns.');
        } else {
          setDbError(`Firestore sync warning: ${msg}`);
          notify('error', `Could not load Cloud Firestore records: ${msg}`);
        }
      } finally {
        setFirestoreSyncing(false);
      }
    },
    [commit, data.settings, extractErrorText, notify]
  );

  const syncSession = useCallback(
    async (user: User, showSuccessToast = false) => {
      try {
        const profile = await ensureUserProfile(user);
        setUserProfile(profile);
        if (profile.offlineFallback) {
          setIsCloudSynced(false);
          setConnectionStatus('offline');
          setDbError('Network temporarily unavailable (could not reach Firebase Auth/Firestore). Showing local cache until connection is restored.');
          if (profile.role !== 'Pending') {
            setPreviewRole(profile.role as StaffRole);
          }
          return;
        }
        if (profile.role !== 'Pending' && profile.status === 'Active') {
          setPreviewRole(profile.role as StaffRole);
          await loadCloudData(profile);
          if (showSuccessToast) {
            notify('success', 'Connected and refreshed records from Cloud Firestore.');
          }
        }
      } catch (err) {
        const msg = extractErrorText(err, 'Failed to load user profile.');
        if (isTransientOfflineError(err) || msg.toLowerCase().includes('client is offline')) {
          setIsCloudSynced(false);
          setConnectionStatus('offline');
          setDbError('Temporarily offline — waiting to reconnect to Cloud Firestore.');
        } else {
          setDbError(msg);
          notify('error', 'Could not verify your role profile in Firestore.');
        }
      }
    },
    [extractErrorText, loadCloudData, notify]
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        setOfflineDemoMode(false);
        setGoogleAccessTokenState(getGoogleAccessToken());
        await syncSession(user, false);
      } else {
        clearGoogleAccessToken();
        setGoogleAccessTokenState(null);
        setUserProfile(null);
        setIsCloudSynced(false);
      }
      setAuthReady(true);
    });
    return () => unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Automatically reconnect & re-sync Cloud Firestore when internet returns
  useEffect(() => {
    const handleOnline = () => {
      if (firebaseUser) {
        setConnectionStatus('checking');
        syncSession(firebaseUser, true);
      }
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [firebaseUser, syncSession]);

  const refreshFromFirestore = useCallback(async () => {
    if (!firebaseUser) {
      notify('error', 'Sign in with a Firebase staff account first.');
      return;
    }
    if (!userProfile || userProfile.offlineFallback) {
      await syncSession(firebaseUser, true);
      return;
    }
    if (userProfile.role === 'Pending' || userProfile.status !== 'Active') {
      notify('error', 'Your account is still pending Owner approval in Cloud Firestore.');
      return;
    }
    await loadCloudData(userProfile);
    notify('success', 'Refreshed records from Cloud Firestore.');
  }, [firebaseUser, loadCloudData, notify, syncSession, userProfile]);

  const migrateLocalToFirestore = useCallback(async () => {
    if (!firebaseUser || !userProfile || userProfile.role !== StaffRole.Owner) {
      notify('error', 'Only the verified Owner account can migrate local records to Cloud Firestore.');
      return;
    }
    if (userProfile.offlineFallback || connectionStatus === 'offline') {
      notify('error', 'Currently offline — reconnect to the internet and click Sync Cloud before migrating.');
      return;
    }
    setFirestoreSyncing(true);
    try {
      const count = await migrateLocalSnapshotToFirestore(data, firebaseUser.uid);
      notify('success', `Migrated ${count} documents across all collections to Cloud Firestore.`);
      await loadCloudData(userProfile);
    } catch (err) {
      notify('error', `Migration error: ${err instanceof Error ? err.message : 'Unknown error'}`);
    } finally {
      setFirestoreSyncing(false);
    }
  }, [connectionStatus, data, firebaseUser, loadCloudData, notify, userProfile]);

  const authorizeGoogleTasks = useCallback(async (): Promise<string> => {
    const { accessToken } = await connectGoogleTasks();
    setGoogleAccessTokenState(accessToken);
    return accessToken;
  }, []);

  const clearGoogleTasksSession = useCallback(() => {
    clearGoogleAccessToken();
    setGoogleAccessTokenState(null);
  }, []);

  const signOutUser = useCallback(async () => {
    clearGoogleAccessToken();
    setGoogleAccessTokenState(null);
    await signOut(auth);
    setUserProfile(null);
    setIsCloudSynced(false);
    setOfflineDemoMode(false);
    notify('info', 'Signed out from Firebase Authentication.');
  }, [notify]);

  // When authenticated with Firebase, enforce real authoritative role (no fake bypass)
  const activeRole: StaffRole = useMemo(() => {
    if (firebaseUser && userProfile && userProfile.role !== 'Pending') {
      return userProfile.role as StaffRole;
    }
    return previewRole;
  }, [firebaseUser, userProfile, previewRole]);

  const activeActorName = useMemo(() => {
    if (firebaseUser && userProfile) {
      return userProfile.displayName;
    }
    const found = data.staff.find((s) => s.role === activeRole && s.status === 'Active');
    return found ? found.fullName : activeRole === StaffRole.Owner ? 'Muhammad Irfan' : activeRole;
  }, [data.staff, activeRole, firebaseUser, userProfile]);

  const permissions = useMemo(() => getRolePermissions(activeRole), [activeRole]);

  const canWriteCloud = Boolean(
    firebaseUser &&
      userProfile &&
      !userProfile.offlineFallback &&
      userProfile.status === 'Active' &&
      userProfile.role !== 'Pending'
  );

  const makeLog = useCallback(
    (
      module: string,
      action: string,
      targetId: string,
      summary: string,
      severity: AuditLogEntry['severity'] = 'info'
    ): AuditLogEntry => ({
      id: generateId('AUD'),
      timestamp: new Date().toISOString(),
      actorName: activeActorName,
      actorRole: activeRole,
      module,
      action,
      targetId,
      summary,
      severity,
    }),
    [activeActorName, activeRole]
  );

  const logCloudAudit = useCallback(
    (entry: AuditLogEntry) => {
      if (canWriteCloud && firebaseUser) {
        writeAuditLogToFirestore(entry, firebaseUser.uid).catch((err) => {
          console.error('Audit log sync failed:', err);
        });
      }
    },
    [canWriteCloud, firebaseUser]
  );

  const setActiveRole = useCallback(
    (role: StaffRole) => {
      if (firebaseUser && userProfile) {
        notify('info', `Authenticated as ${userProfile.role}. Real roles are enforced by Firestore Security Rules.`);
        return;
      }
      setPreviewRole(role);
      const log = makeLog('Access Control', 'ROLE_PREVIEW_SWITCHED', role, `Switched local offline role preview to ${role}.`);
      commit((prev) => ({ ...prev, auditLogs: [log, ...prev.auditLogs] }));
      notify('info', `Local Role Preview switched to ${role}.`);
    },
    [commit, firebaseUser, makeLog, notify, userProfile]
  );

  // Customers
  const addCustomer: ERPContextValue['addCustomer'] = (customer) => {
    const cleanCnic = normalizeCnicDigits(customer.cnic);
    const duplicateCnic = data.customers.some((c) => normalizeCnicDigits(c.cnic) === cleanCnic);
    if (duplicateCnic) {
      return { ok: false, error: 'A customer with this CNIC already exists. Duplicate records are blocked.' };
    }
    const cleanPhone = customer.phone.replace(/\D/g, '');
    const duplicatePhone = data.customers.some((c) => c.phone.replace(/\D/g, '') === cleanPhone);
    if (duplicatePhone) {
      return { ok: false, error: 'A customer with this mobile number already exists.' };
    }
    const newCustomer: Customer = {
      ...customer,
      id: generateId('CUS'),
      createdAt: getTodayISO(),
      isDemo: !canWriteCloud,
    };
    const log = makeLog(
      'Customers',
      'CUSTOMER_CREATED',
      newCustomer.id,
      `Registered customer ${newCustomer.fullName} (CNIC ending ${newCustomer.cnic.slice(-4)}).`
    );
    commit((prev) => ({
      ...prev,
      customers: [newCustomer, ...prev.customers],
      auditLogs: [log, ...prev.auditLogs],
    }));

    if (canWriteCloud && firebaseUser) {
      setCloudSaving(true);
      notify('info', `Saving customer "${newCustomer.fullName}" to Cloud Firestore...`);
      fsCreateCustomerWithGuarantor(newCustomer, firebaseUser.uid)
        .then(() => {
          bumpCloudCount(['customers', 'guarantors']);
          logCloudAudit(log);
          setDbError(null);
          notify('success', `Customer "${newCustomer.fullName}" saved permanently to Cloud Firestore.`);
        })
        .catch((err) => {
          const msg = extractErrorText(err, 'Permission denied or network error.');
          setDbError(`Customer cloud save failed: ${msg}`);
          notify('error', `Cloud Firestore save failed: ${msg}`);
        })
        .finally(() => setCloudSaving(false));
    } else {
      notify('success', `Customer "${newCustomer.fullName}" saved locally (IndexedDB).`);
    }
    return { ok: true };
  };

  const updateCustomer: ERPContextValue['updateCustomer'] = (id, patch) => {
    if (patch.cnic) {
      const cleanCnic = normalizeCnicDigits(patch.cnic);
      const duplicate = data.customers.some((c) => c.id !== id && normalizeCnicDigits(c.cnic) === cleanCnic);
      if (duplicate) {
        return { ok: false, error: 'Another customer already uses this CNIC.' };
      }
    }
    const existing = data.customers.find((c) => c.id === id);
    const log = makeLog('Customers', 'CUSTOMER_UPDATED', id, `Updated profile / KYC records for customer ${id}.`);
    commit((prev) => ({
      ...prev,
      customers: prev.customers.map((c) => (c.id === id ? { ...c, ...patch } : c)),
      auditLogs: [log, ...prev.auditLogs],
    }));
    if (canWriteCloud && firebaseUser && existing) {
      setCloudSaving(true);
      fsUpdateCustomerWithGuarantor({ ...existing, ...patch }, firebaseUser.uid)
        .then(() => {
          logCloudAudit(log);
          setDbError(null);
          notify('success', 'Customer record updated in Cloud Firestore.');
        })
        .catch((err) => {
          const msg = extractErrorText(err, 'Could not sync customer update to Cloud Firestore.');
          setDbError(`Customer update failed: ${msg}`);
          notify('error', `Customer cloud update failed: ${msg}`);
        })
        .finally(() => setCloudSaving(false));
    } else {
      notify('success', 'Customer record updated locally (IndexedDB).');
    }
    return { ok: true };
  };

  // Products
  const addProduct: ERPContextValue['addProduct'] = (product) => {
    const newProd: Product = {
      ...product,
      id: generateId('PRD'),
      status: deriveProductStatus(product.stockQty, product.reorderLevel),
      updatedAt: getTodayISO(),
      isDemo: !canWriteCloud,
    };
    const log = makeLog('Inventory', 'PRODUCT_ADDED', newProd.id, `Added ${newProd.name} (SKU: ${newProd.sku}, Qty: ${newProd.stockQty}).`);
    commit((prev) => ({
      ...prev,
      products: [newProd, ...prev.products],
      auditLogs: [log, ...prev.auditLogs],
    }));
    if (canWriteCloud && firebaseUser) {
      fsCreateProductAndInventory(newProd, firebaseUser.uid)
        .then(() => {
          logCloudAudit(log);
          notify('success', `Product "${newProd.name}" saved to Firestore (products + inventory).`);
        })
        .catch(() => notify('error', 'Cloud Firestore write failed for product.'));
    } else {
      notify('success', `Product "${newProd.name}" added locally.`);
    }
  };

  const updateProduct: ERPContextValue['updateProduct'] = (id, patch) => {
    const existing = data.products.find((p) => p.id === id);
    const log = makeLog('Inventory', 'PRODUCT_UPDATED', id, `Updated inventory record ${id}.`);
    commit((prev) => ({
      ...prev,
      products: prev.products.map((p) => {
        if (p.id !== id) return p;
        const merged = { ...p, ...patch };
        return {
          ...merged,
          status: deriveProductStatus(merged.stockQty, merged.reorderLevel),
          updatedAt: getTodayISO(),
        };
      }),
      auditLogs: [log, ...prev.auditLogs],
    }));
    if (canWriteCloud && firebaseUser && existing) {
      const merged = { ...existing, ...patch };
      fsUpdateProductAndInventory(
        { ...merged, status: deriveProductStatus(merged.stockQty, merged.reorderLevel) },
        firebaseUser.uid
      )
        .then(() => logCloudAudit(log))
        .catch(() => notify('error', 'Could not update product in Firestore.'));
    }
    notify('success', 'Inventory item updated.');
  };

  const adjustStock: ERPContextValue['adjustStock'] = (id, delta, reason) => {
    const target = data.products.find((p) => p.id === id);
    const log = makeLog('Inventory', 'STOCK_ADJUSTED', id, `Stock adjusted by ${delta >= 0 ? `+${delta}` : delta}. Reason: ${reason}`);
    commit((prev) => ({
      ...prev,
      products: prev.products.map((p) => {
        if (p.id !== id) return p;
        const nextQty = Math.max(0, p.stockQty + delta);
        return {
          ...p,
          stockQty: nextQty,
          status: deriveProductStatus(nextQty, p.reorderLevel),
          updatedAt: getTodayISO(),
        };
      }),
      auditLogs: [log, ...prev.auditLogs],
    }));
    if (canWriteCloud && firebaseUser && target) {
      const nextQty = Math.max(0, target.stockQty + delta);
      fsUpdateInventoryStock(
        id,
        target.sku,
        nextQty,
        target.reorderLevel,
        deriveProductStatus(nextQty, target.reorderLevel),
        reason,
        target.isDemo,
        firebaseUser.uid
      )
        .then(() => logCloudAudit(log))
        .catch(() => notify('error', 'Could not update inventory in Firestore.'));
    }
    notify('success', 'Stock quantity updated.');
  };

  // Agreements (Strictly Manual)
  const addAgreement: ERPContextValue['addAgreement'] = (agreement) => {
    const num = data.agreements.length + 101;
    const newAgr: FinancingAgreement = {
      ...agreement,
      id: generateId('AGR'),
      agreementNo: `${data.settings.defaultAgreementPrefix}-2026-0${num}`,
      createdAt: getTodayISO(),
      isDemo: !canWriteCloud,
    };
    const log = makeLog(
      'Financing',
      'AGREEMENT_CREATED',
      newAgr.agreementNo,
      `Manual ${newAgr.mode} application created for ${newAgr.customerName} (${newAgr.status}).`
    );
    commit((prev) => ({
      ...prev,
      agreements: [newAgr, ...prev.agreements],
      auditLogs: [log, ...prev.auditLogs],
    }));
    if (canWriteCloud && firebaseUser) {
      fsCreateAgreementAndApplication(newAgr, firebaseUser.uid)
        .then(() => {
          logCloudAudit(log);
          notify('success', `Agreement ${newAgr.agreementNo} saved to Firestore (application + agreement).`);
        })
        .catch(() => notify('error', 'Failed to persist agreement to Cloud Firestore.'));
    } else {
      notify('success', `Financing agreement ${newAgr.agreementNo} created locally.`);
    }
  };

  const approveAgreement: ERPContextValue['approveAgreement'] = (id, checklistVerified, possessionDelivered) => {
    const target = data.agreements.find((a) => a.id === id);
    if (!target) return;
    const nextStatus = possessionDelivered ? AgreementStatus.Active : AgreementStatus.Approved;
    const log = makeLog(
      'Financing',
      'AGREEMENT_APPROVED',
      target.agreementNo,
      `Manually approved ${target.agreementNo} for ${target.customerName}. Shariah checklist: ${checklistVerified ? 'Verified' : 'Pending'}.`,
      'warning'
    );
    commit((prev) => ({
      ...prev,
      agreements: prev.agreements.map((a) =>
        a.id === id
          ? {
              ...a,
              status: nextStatus,
              approvedBy: activeActorName,
              approvedAt: getTodayISO(),
              shariahChecklistVerified: checklistVerified,
              possessionDelivered,
            }
          : a
      ),
      auditLogs: [log, ...prev.auditLogs],
    }));
    if (canWriteCloud && firebaseUser) {
      fsApproveAgreement(id, nextStatus, activeActorName, firebaseUser.uid, getTodayISO(), checklistVerified, possessionDelivered)
        .then(() => logCloudAudit(log))
        .catch(() => notify('error', 'Approval failed in Cloud Firestore (check permissions).'));
    }
    notify('success', 'Agreement manually approved and logged.');
  };

  const updateAgreementSchedule: ERPContextValue['updateAgreementSchedule'] = (agreementId, schedule) => {
    const target = data.agreements.find((a) => a.id === agreementId);
    if (!target) return;
    const log = makeLog(
      'Installments',
      'MANUAL_SCHEDULE_SAVED',
      target.agreementNo,
      `Saved manual installment schedule (${schedule.length} entries) for ${target.agreementNo}.`
    );
    commit((prev) => ({
      ...prev,
      agreements: prev.agreements.map((a) => (a.id === agreementId ? { ...a, schedule } : a)),
      auditLogs: [log, ...prev.auditLogs],
    }));
    if (canWriteCloud && firebaseUser) {
      Promise.all(schedule.map((row) => fsSaveInstallmentRow(target, row, firebaseUser.uid)))
        .then(() => logCloudAudit(log))
        .catch(() => notify('error', 'Could not sync all schedule rows to Firestore.'));
    }
    notify('success', 'Manual installment schedule saved.');
  };

  // Immutable Payments + Duplicate Prevention
  const recordPayment: ERPContextValue['recordPayment'] = (input) => {
    const agreement = data.agreements.find((a) => a.id === input.agreementId);
    if (!agreement) {
      notify('error', 'Linked financing agreement not found.');
      return null;
    }
    const inst = agreement.schedule.find((s) => s.id === input.installmentId);
    if (!inst) {
      notify('error', 'Selected installment row not found.');
      return null;
    }
    // Duplicate prevention check (same agreement, installment, date, amount, ref)
    const refNorm = (input.referenceNo.trim() || 'COUNTER').toUpperCase();
    const isDuplicateLocal = data.payments.some(
      (p) =>
        p.type === 'payment' &&
        p.agreementId === agreement.id &&
        p.installmentId === inst.id &&
        p.paymentDate === input.paymentDate &&
        p.amount === input.amount &&
        p.referenceNo.toUpperCase() === refNorm
    );
    if (isDuplicateLocal) {
      notify('error', 'Duplicate payment detected (same agreement, installment, date, amount, and reference). Blocked!');
      return null;
    }

    const customer = data.customers.find((c) => c.id === agreement.customerId);
    const receiptSerial = String(data.payments.length + 1).padStart(4, '0');
    const receiptNo = `${data.settings.defaultReceiptPrefix}-${receiptSerial}`;

    const paymentId = buildPaymentIdempotencyKey(
      agreement.id,
      inst.id,
      input.paymentDate,
      input.amount,
      refNorm,
      'payment'
    );

    const payment: PaymentTransaction = {
      id: paymentId,
      receiptNo,
      agreementId: agreement.id,
      agreementNo: agreement.agreementNo,
      installmentId: inst.id,
      installmentNo: inst.installmentNo,
      customerId: agreement.customerId,
      customerName: agreement.customerName,
      customerPhone: customer?.whatsapp || customer?.phone || '',
      amount: input.amount,
      method: input.method,
      referenceNo: refNorm,
      collectedBy: activeActorName,
      paymentDate: input.paymentDate,
      createdAt: new Date().toISOString(),
      type: 'payment',
      notes: input.notes,
      whatsappShareStatus: 'Not Shared',
      isDemo: !canWriteCloud,
    };

    const cashEntry: CashBookEntry = {
      id: generateId('CB'),
      entryNo: `CB-2026-${String(data.cashBook.length + 1).padStart(3, '0')}`,
      date: input.paymentDate,
      direction: 'inflow',
      category: 'Installment Collection',
      account: input.method,
      amount: input.amount,
      description: `Installment #${inst.installmentNo} — ${agreement.customerName} (${receiptNo})`,
      referenceId: receiptNo,
      recordedBy: activeActorName,
      createdAt: new Date().toISOString(),
      isDemo: !canWriteCloud,
    };

    const totalPaid = inst.amountPaid + input.amount;
    const updatedRow: InstallmentRow = {
      ...inst,
      amountPaid: totalPaid,
      status: totalPaid >= inst.amountDueManual ? InstallmentStatus.Paid : InstallmentStatus.Partial,
      paidDate: input.paymentDate,
      lastReceiptId: receiptNo,
    };

    const log = makeLog(
      'Payments',
      'PAYMENT_POSTED',
      receiptNo,
      `Posted immutable payment ${receiptNo} of PKR ${input.amount.toLocaleString()} for ${agreement.customerName} (${input.method}).`
    );

    if (canWriteCloud && firebaseUser) {
      setCloudSaving(true);
      notify('info', `Posting payment ${receiptNo} to Cloud Firestore...`);
      fsPostImmutablePayment(payment, cashEntry, updatedRow, firebaseUser.uid)
        .then((res) => {
          if (res.duplicate) {
            notify('error', 'Duplicate payment blocked by Cloud Firestore idempotency check.');
            return;
          }
          bumpCloudCount(['payments', 'receipts', 'expenses']);
          logCloudAudit(log);
          setDbError(null);
          notify('success', `Receipt ${receiptNo} permanently committed to Cloud Firestore (payments + receipts + expenses).`);
        })
        .catch((err) => {
          const msg = extractErrorText(err, 'Verify network & permissions.');
          setDbError(`Payment commit failed: ${msg}`);
          notify('error', `Cloud Firestore payment commit failed: ${msg}`);
        })
        .finally(() => setCloudSaving(false));
    } else {
      notify('success', `Receipt ${receiptNo} posted locally (IndexedDB).`);
    }

    commit((prev) => ({
      ...prev,
      payments: [payment, ...prev.payments],
      cashBook: [cashEntry, ...prev.cashBook],
      agreements: prev.agreements.map((a) =>
        a.id !== agreement.id
          ? a
          : { ...a, schedule: a.schedule.map((row) => (row.id === inst.id ? updatedRow : row)) }
      ),
      auditLogs: [log, ...prev.auditLogs],
    }));

    return payment;
  };

  const reversePayment: ERPContextValue['reversePayment'] = (transactionId, reason) => {
    const orig = data.payments.find((p) => p.id === transactionId && p.type === 'payment');
    if (!orig) return { ok: false, error: 'Original payment transaction not found.' };
    const alreadyReversed = data.payments.some((p) => p.reversesTransactionId === transactionId);
    if (alreadyReversed) return { ok: false, error: 'This payment already has a reversal entry.' };

    const reversalReceiptNo = `REV-${orig.receiptNo}`;
    const reversalRef = `REV_${orig.receiptNo}`;
    const reversalDate = getTodayISO();
    const reversalId = buildPaymentIdempotencyKey(
      orig.agreementId,
      orig.installmentId,
      reversalDate,
      -Math.abs(orig.amount),
      reversalRef,
      'reversal'
    );
    const reversalTx: PaymentTransaction = {
      id: reversalId,
      receiptNo: reversalReceiptNo,
      agreementId: orig.agreementId,
      agreementNo: orig.agreementNo,
      installmentId: orig.installmentId,
      installmentNo: orig.installmentNo,
      customerId: orig.customerId,
      customerName: orig.customerName,
      customerPhone: orig.customerPhone,
      amount: -Math.abs(orig.amount),
      method: orig.method,
      referenceNo: reversalRef,
      collectedBy: activeActorName,
      paymentDate: reversalDate,
      createdAt: new Date().toISOString(),
      type: 'reversal',
      reversesTransactionId: orig.id,
      reversalReason: reason,
      notes: `Reversal entry — original receipt remains intact in history. Reason: ${reason}`,
      whatsappShareStatus: 'Not Shared',
      isDemo: !canWriteCloud,
    };

    const reversalCb: CashBookEntry = {
      id: generateId('CB'),
      entryNo: `CB-2026-${String(data.cashBook.length + 1).padStart(3, '0')}`,
      date: getTodayISO(),
      direction: 'outflow',
      category: 'Other Expense',
      account: orig.method,
      amount: Math.abs(orig.amount),
      description: `Reversal of ${orig.receiptNo} — ${orig.customerName}. Reason: ${reason}`,
      referenceId: reversalReceiptNo,
      recordedBy: activeActorName,
      createdAt: new Date().toISOString(),
      isDemo: !canWriteCloud,
    };

    const agr = data.agreements.find((a) => a.id === orig.agreementId);
    const origRow = agr?.schedule.find((r) => r.id === orig.installmentId);
    const updatedRow: InstallmentRow | null = origRow
      ? {
          ...origRow,
          amountPaid: Math.max(0, origRow.amountPaid - Math.abs(orig.amount)),
          status:
            Math.max(0, origRow.amountPaid - Math.abs(orig.amount)) === 0
              ? InstallmentStatus.Overdue
              : Math.max(0, origRow.amountPaid - Math.abs(orig.amount)) >= origRow.amountDueManual
              ? InstallmentStatus.Paid
              : InstallmentStatus.Partial,
        }
      : null;

    const log = makeLog(
      'Payments',
      'PAYMENT_REVERSED',
      reversalReceiptNo,
      `Created reversal entry ${reversalReceiptNo} against ${orig.receiptNo}. Reason: ${reason}`,
      'critical'
    );

    if (canWriteCloud && firebaseUser && updatedRow) {
      fsPostImmutablePayment(reversalTx, reversalCb, updatedRow, firebaseUser.uid)
        .then(() => logCloudAudit(log))
        .catch(() => notify('error', 'Reversal could not be synced to Cloud Firestore.'));
    }

    commit((prev) => ({
      ...prev,
      payments: [reversalTx, ...prev.payments],
      cashBook: [reversalCb, ...prev.cashBook],
      agreements: prev.agreements.map((a) =>
        a.id !== orig.agreementId || !updatedRow
          ? a
          : { ...a, schedule: a.schedule.map((row) => (row.id === orig.installmentId ? updatedRow : row)) }
      ),
      auditLogs: [log, ...prev.auditLogs],
    }));

    notify('info', `Reversal entry ${reversalReceiptNo} recorded. Original receipt preserved.`);
    return { ok: true };
  };

  const updatePaymentShareStatus: ERPContextValue['updatePaymentShareStatus'] = (transactionId, status) => {
    commit((prev) => ({
      ...prev,
      payments: prev.payments.map((p) => (p.id === transactionId ? { ...p, whatsappShareStatus: status } : p)),
    }));
    if (canWriteCloud && firebaseUser) {
      fsUpdateReceiptShareStatus(transactionId, status).catch(() => {
        notify('error', 'Could not update receipt share status in Cloud Firestore.');
      });
    }
  };

  // Cash Book / Expenses
  const addCashBookEntry: ERPContextValue['addCashBookEntry'] = (entry) => {
    const newEntry: CashBookEntry = {
      ...entry,
      id: generateId('CB'),
      entryNo: `CB-2026-${String(data.cashBook.length + 1).padStart(3, '0')}`,
      recordedBy: activeActorName,
      createdAt: new Date().toISOString(),
      isDemo: !canWriteCloud,
    };
    const log = makeLog(
      'Accounting',
      entry.direction === 'inflow' ? 'CASHBOOK_INFLOW' : 'CASHBOOK_OUTFLOW',
      newEntry.entryNo,
      `Recorded ${entry.direction} of PKR ${entry.amount.toLocaleString()} (${entry.category} via ${entry.account}).`
    );
    commit((prev) => ({
      ...prev,
      cashBook: [newEntry, ...prev.cashBook],
      auditLogs: [log, ...prev.auditLogs],
    }));
    if (canWriteCloud && firebaseUser) {
      fsCreateExpenseEntry(newEntry, firebaseUser.uid)
        .then(() => logCloudAudit(log))
        .catch(() => notify('error', 'Failed to persist expense entry to Cloud Firestore.'));
    }
    notify('success', `Cash book entry ${newEntry.entryNo} recorded.`);
  };

  // WhatsApp AI Settings & Templates
  const whatsappSettings: WhatsAppIntegrationSettings = data.whatsappSettings || DEFAULT_WHATSAPP_SETTINGS;
  const whatsappTemplates: WhatsAppReminderTemplate[] = data.whatsappTemplates || DEFAULT_WHATSAPP_TEMPLATES;

  const updateWhatsAppSettings: ERPContextValue['updateWhatsAppSettings'] = (patch) => {
    const nextSettings: WhatsAppIntegrationSettings = { ...whatsappSettings, ...patch };
    const log = makeLog('WhatsApp AI', 'WHATSAPP_SETTINGS_UPDATED', 'whatsappSettings/default', 'Updated WhatsApp AI settings and approved business knowledge.');
    commit((prev) => ({
      ...prev,
      whatsappSettings: nextSettings,
      auditLogs: [log, ...prev.auditLogs],
    }));
    if (canWriteCloud && firebaseUser) {
      setCloudSaving(true);
      fsSaveWhatsAppSettings(nextSettings, firebaseUser.uid)
        .then(() => {
          bumpCloudCount(['whatsappSettings']);
          logCloudAudit(log);
          notify('success', 'WhatsApp settings saved to Cloud Firestore.');
        })
        .catch((err) => {
          notify('error', `Could not save WhatsApp settings in Firestore: ${extractErrorText(err, 'Owner role required.')}`);
        })
        .finally(() => setCloudSaving(false));
    } else {
      notify('success', 'WhatsApp settings saved locally (IndexedDB).');
    }
  };

  const updateWhatsAppTemplate: ERPContextValue['updateWhatsAppTemplate'] = (tpl) => {
    const log = makeLog('WhatsApp AI', 'WHATSAPP_TEMPLATE_UPDATED', tpl.metaTemplateName, `Updated template ${tpl.metaTemplateName} (${tpl.approvalStatus}).`);
    commit((prev) => {
      const current = prev.whatsappTemplates || DEFAULT_WHATSAPP_TEMPLATES;
      const exists = current.some((item) => item.id === tpl.id);
      return {
        ...prev,
        whatsappTemplates: exists ? current.map((item) => (item.id === tpl.id ? tpl : item)) : [...current, tpl],
        auditLogs: [log, ...prev.auditLogs],
      };
    });
    if (canWriteCloud && firebaseUser) {
      fsSaveWhatsAppTemplate(tpl, firebaseUser.uid)
        .then(() => {
          logCloudAudit(log);
          notify('success', `Template "${tpl.title}" saved to Cloud Firestore.`);
        })
        .catch((err) => {
          notify('error', `Could not save template to Firestore: ${extractErrorText(err, 'Owner or Manager role required.')}`);
        });
    } else {
      notify('success', `Template "${tpl.title}" saved locally.`);
    }
  };

  // WhatsApp Support, AI Drafts & Human Handover
  const takeOverThread: ERPContextValue['takeOverThread'] = (threadId, reason) => {
    const target = data.supportThreads.find((t) => t.id === threadId);
    const updated: SupportThread | null = target
      ? {
          ...target,
          status: 'Human Handover',
          assignedTo: activeActorName,
          aiEnabled: false,
          unread: false,
          handoverReason: reason || target.handoverReason || 'Taken over manually by staff',
          lastUpdated: 'Just now',
        }
      : null;
    const log = makeLog('WhatsApp Support', 'HUMAN_HANDOVER', threadId, `Human agent ${activeActorName} took over thread ${threadId} (AI replies paused).`);
    commit((prev) => ({
      ...prev,
      supportThreads: prev.supportThreads.map((t) => (t.id === threadId && updated ? updated : t)),
      auditLogs: [log, ...prev.auditLogs],
    }));
    if (canWriteCloud && firebaseUser && updated) {
      fsSaveWhatsAppConversation(updated, firebaseUser.uid)
        .then(() => logCloudAudit(log))
        .catch(() => notify('error', 'Could not persist handover state to Firestore.'));
    }
    notify('success', 'Thread moved to Human Handover. AI replies paused for this customer.');
  };

  const resolveThread: ERPContextValue['resolveThread'] = (threadId) => {
    const target = data.supportThreads.find((t) => t.id === threadId);
    const updated: SupportThread | null = target
      ? { ...target, status: 'Resolved', unread: false, aiEnabled: false, lastUpdated: 'Just now' }
      : null;
    const log = makeLog('WhatsApp Support', 'THREAD_RESOLVED', threadId, `Marked support thread ${threadId} as resolved.`);
    commit((prev) => ({
      ...prev,
      supportThreads: prev.supportThreads.map((t) => (t.id === threadId && updated ? updated : t)),
      auditLogs: [log, ...prev.auditLogs],
    }));
    if (canWriteCloud && firebaseUser && updated) {
      fsSaveWhatsAppConversation(updated, firebaseUser.uid)
        .then(() => logCloudAudit(log))
        .catch(() => notify('error', 'Could not update thread status in Firestore.'));
    }
    notify('info', 'Thread marked as resolved.');
  };

  const toggleThreadAI: ERPContextValue['toggleThreadAI'] = (threadId, enabled) => {
    const target = data.supportThreads.find((t) => t.id === threadId);
    const updated: SupportThread | null = target
      ? { ...target, aiEnabled: enabled, status: enabled && target.status === 'Human Handover' ? 'AI Draft Queue' : target.status }
      : null;
    const log = makeLog('WhatsApp Support', enabled ? 'THREAD_AI_ENABLED' : 'THREAD_AI_PAUSED', threadId, `${enabled ? 'Enabled' : 'Paused'} AI drafts for ${threadId}.`);
    commit((prev) => ({
      ...prev,
      supportThreads: prev.supportThreads.map((t) => (t.id === threadId && updated ? updated : t)),
      auditLogs: [log, ...prev.auditLogs],
    }));
    if (canWriteCloud && firebaseUser && updated) {
      fsSaveWhatsAppConversation(updated, firebaseUser.uid).catch(() => {});
    }
    notify('info', `AI draft replies ${enabled ? 'enabled' : 'paused'} for this conversation.`);
  };

  const addThreadMessage: ERPContextValue['addThreadMessage'] = (threadId, msg, threadPatch) => {
    const target = data.supportThreads.find((t) => t.id === threadId);
    if (!target) return;
    const updatedThread: SupportThread = {
      ...target,
      ...threadPatch,
      lastUpdated: 'Just now',
      messages: [...target.messages, msg],
    };
    commit((prev) => ({
      ...prev,
      supportThreads: prev.supportThreads.map((t) => (t.id === threadId ? updatedThread : t)),
    }));
    if (canWriteCloud && firebaseUser) {
      fsSaveWhatsAppConversation(updatedThread, firebaseUser.uid)
        .then(() => fsSaveWhatsAppMessage(threadId, msg))
        .catch(() => notify('error', 'Could not persist WhatsApp message to Cloud Firestore.'));
    }
  };

  const addStaffThreadReply: ERPContextValue['addStaffThreadReply'] = (
    threadId,
    text,
    deliveryStatus = 'Draft',
    source = 'erp_operator',
    note
  ) => {
    const msg: SupportMessage = {
      id: generateId('MSG'),
      sender: 'staff',
      authorName: activeActorName,
      text,
      timestamp: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
      source,
      deliveryStatus,
      approvedBy: activeActorName,
      note: note || 'Saved safely — no external WhatsApp message transmitted (Dry-Run Mode).',
    };
    addThreadMessage(threadId, msg, {
      status: 'Human Handover',
      assignedTo: activeActorName,
      aiEnabled: false,
      unread: false,
    });
    notify('info', deliveryStatus === 'Queued (Dry Run)' ? 'Reply validated & queued in Dry-Run mode (no real message sent).' : 'Manual reply saved to conversation history.');
    return msg;
  };

  const createSupportThread: ERPContextValue['createSupportThread'] = (
    customerName,
    phone,
    language,
    firstMessage,
    isLocalTest = true
  ) => {
    const threadId = generateId('THR');
    const nowIso = new Date().toISOString();
    const firstMsg: SupportMessage = {
      id: generateId('MSG'),
      sender: 'customer',
      authorName: `${customerName} ${isLocalTest ? '(Test Message)' : ''}`.trim(),
      text: firstMessage,
      timestamp: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
      language,
      source: isLocalTest ? 'local_test' : 'cloud_api',
      deliveryStatus: 'Read',
      note: isLocalTest ? 'Simulated incoming message for testing AI & handover — no WhatsApp API traffic.' : undefined,
    };
    const newThread: SupportThread = {
      id: threadId,
      customerName,
      phone,
      topic: firstMessage.slice(0, 60),
      status: 'AI Draft Queue',
      assignedTo: 'AI Draft Queue',
      lastUpdated: 'Just now',
      unread: true,
      aiEnabled: whatsappSettings.aiGlobalEnabled,
      language,
      lastCustomerMessageAt: nowIso,
      coexistenceMode: whatsappSettings.coexistencePreferred,
      messages: [firstMsg],
      isDemo: isLocalTest,
    };
    commit((prev) => ({
      ...prev,
      supportThreads: [newThread, ...prev.supportThreads],
    }));
    if (canWriteCloud && firebaseUser) {
      fsSaveWhatsAppConversation(newThread, firebaseUser.uid)
        .then(() => fsSaveWhatsAppMessage(threadId, firstMsg))
        .then(() => bumpCloudCount(['whatsappConversations']))
        .catch(() => notify('error', 'Could not save conversation to Cloud Firestore.'));
    }
    notify('info', 'Test conversation added (no real WhatsApp message sent).');
    return newThread;
  };

  const updateThreadMessageStatus: ERPContextValue['updateThreadMessageStatus'] = (
    threadId,
    messageId,
    status,
    failureReason
  ) => {
    commit((prev) => ({
      ...prev,
      supportThreads: prev.supportThreads.map((t) =>
        t.id !== threadId
          ? t
          : {
              ...t,
              messages: t.messages.map((m) =>
                m.id === messageId ? { ...m, deliveryStatus: status, failureReason } : m
              ),
            }
      ),
    }));
    if (canWriteCloud && firebaseUser) {
      fsUpdateWhatsAppMessageStatus(threadId, messageId, status, failureReason).catch(() => {});
    }
  };

  // Reminders
  const addReminder: ERPContextValue['addReminder'] = (rem) => {
    const record: ReminderRecord = {
      ...rem,
      id: generateId('REM'),
      approvalStatus: rem.approvalStatus || 'Pending Approval',
      deliveryStatus: rem.deliveryStatus || 'Draft',
      preparedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
      isDemo: !canWriteCloud,
    };
    const log = makeLog('Reminders', 'REMINDER_PREPARED', record.id, `Prepared ${record.language} reminder for ${record.customerName} (awaiting manual approval).`);
    commit((prev) => ({
      ...prev,
      reminders: [record, ...prev.reminders],
      auditLogs: [log, ...prev.auditLogs],
    }));
    if (canWriteCloud && firebaseUser) {
      fsCreateReminder(record, firebaseUser.uid)
        .then(() => {
          bumpCloudCount(['reminders']);
          logCloudAudit(log);
        })
        .catch(() => notify('error', 'Failed to persist reminder to Firestore.'));
    }
    notify('success', 'Reminder drafted — manual approval required before sending.');
  };

  const updateReminderStatus: ERPContextValue['updateReminderStatus'] = (id, status, deliveryStatus) => {
    commit((prev) => ({
      ...prev,
      reminders: prev.reminders.map((r) =>
        r.id === id ? { ...r, status, ...(deliveryStatus ? { deliveryStatus } : {}) } : r
      ),
    }));
    if (canWriteCloud && firebaseUser) {
      fsUpdateReminderStatus(id, status, deliveryStatus).catch(() => {
        notify('error', 'Could not update reminder status in Cloud Firestore.');
      });
    }
  };

  const approveReminder: ERPContextValue['approveReminder'] = (id, approvalStatus) => {
    const now = new Date().toISOString().slice(0, 16).replace('T', ' ');
    const log = makeLog(
      'Reminders',
      approvalStatus === 'Approved' ? 'REMINDER_APPROVED' : 'REMINDER_REJECTED',
      id,
      `${activeActorName} marked reminder ${id} as ${approvalStatus}.`
    );
    commit((prev) => ({
      ...prev,
      reminders: prev.reminders.map((r) =>
        r.id === id ? { ...r, approvalStatus, approvedBy: activeActorName, approvedAt: now } : r
      ),
      auditLogs: [log, ...prev.auditLogs],
    }));
    if (canWriteCloud && firebaseUser) {
      fsUpdateReminderApproval(id, approvalStatus, activeActorName, now)
        .then(() => logCloudAudit(log))
        .catch(() => notify('error', 'Could not save approval status to Firestore.'));
    }
    notify(approvalStatus === 'Approved' ? 'success' : 'info', `Reminder marked as ${approvalStatus}.`);
  };

  // Staff
  const addStaffMember: ERPContextValue['addStaffMember'] = (member) => {
    const created: StaffMember = { ...member, id: generateId('STF'), isDemo: !canWriteCloud };
    const log = makeLog('Staff', 'STAFF_ADDED', created.id, `Added staff account ${created.fullName} (${created.role}).`);
    commit((prev) => ({
      ...prev,
      staff: [...prev.staff, created],
      auditLogs: [log, ...prev.auditLogs],
    }));
    if (canWriteCloud && firebaseUser) {
      fsSaveStaffMember(created, firebaseUser.uid)
        .then(() => logCloudAudit(log))
        .catch(() => notify('error', 'Could not save staff record in Firestore.'));
    }
    notify('success', `Staff account "${created.fullName}" added.`);
  };

  const toggleStaffStatus: ERPContextValue['toggleStaffStatus'] = (id) => {
    const target = data.staff.find((s) => s.id === id);
    const log = makeLog('Staff', 'STAFF_STATUS_TOGGLED', id, `Toggled active status for staff account ${id}.`, 'warning');
    commit((prev) => ({
      ...prev,
      staff: prev.staff.map((s) =>
        s.id === id && !s.isOwner ? { ...s, status: s.status === 'Active' ? 'Inactive' : 'Active' } : s
      ),
      auditLogs: [log, ...prev.auditLogs],
    }));
    if (canWriteCloud && firebaseUser && target && !target.isOwner) {
      fsUpdateStaffMember({ ...target, status: target.status === 'Active' ? 'Inactive' : 'Active' })
        .then(() => logCloudAudit(log))
        .catch(() => notify('error', 'Could not update staff status in Firestore.'));
    }
    notify('info', 'Staff status updated.');
  };

  // Settings & Backup
  const updateSettings: ERPContextValue['updateSettings'] = (patch) => {
    const nextSettings = { ...data.settings, ...patch };
    const log = makeLog('Settings', 'SETTINGS_UPDATED', 'BUSINESS', 'Updated business configuration settings.');
    commit((prev) => ({
      ...prev,
      settings: nextSettings,
      auditLogs: [log, ...prev.auditLogs],
    }));
    if (canWriteCloud && firebaseUser) {
      fsSaveBusinessSettings(nextSettings, firebaseUser.uid)
        .then(() => {
          logCloudAudit(log);
          notify('success', 'Business settings saved to Cloud Firestore.');
        })
        .catch(() => notify('error', 'Failed to save settings in Firestore (Owner only).'));
    } else {
      notify('success', 'Business settings saved locally (IndexedDB).');
    }
  };

  const exportBackupJson = () => {
    const now = new Date().toISOString();
    const snapshot: ERPDatabaseSnapshot = {
      ...data,
      exportedAt: now,
      settings: { ...data.settings, lastLocalBackupAt: now },
    };
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `irfan-erp-backup-${getTodayISO()}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    commit((prev) => ({
      ...prev,
      settings: { ...prev.settings, lastLocalBackupAt: now },
      auditLogs: [makeLog('Backup', 'JSON_BACKUP_EXPORTED', `backup-${getTodayISO()}`, 'Downloaded full JSON snapshot.'), ...prev.auditLogs],
    }));
    notify('success', 'Full JSON backup downloaded to your device.');
  };

  const restoreBackupJson: ERPContextValue['restoreBackupJson'] = (raw) => {
    const check = validateBackupSnapshot(raw);
    if (!check.valid || !check.snapshot) {
      return { ok: false, error: check.error || 'Invalid backup file.' };
    }
    const restored: ERPDatabaseSnapshot = {
      ...check.snapshot,
      auditLogs: [
        makeLog(
          'Backup',
          'JSON_BACKUP_RESTORED',
          'RESTORE',
          `Restored snapshot containing ${check.snapshot.customers.length} customers and ${check.snapshot.agreements.length} agreements.`,
          'critical'
        ),
        ...check.snapshot.auditLogs,
      ],
    };
    setData(restored);
    saveERPSnapshot(restored).catch(() => {});
    notify('success', 'Database successfully restored from JSON backup.');
    return { ok: true };
  };

  const resetDemoDatabase = async () => {
    await clearERPSnapshot().catch(() => {});
    const fresh = createInitialDemoSnapshot();
    setData(fresh);
    await saveERPSnapshot(fresh).catch(() => {});
    notify('info', 'Reset local IndexedDB cache to clean initial DEMO dataset (Cloud Firestore untouched).');
  };

  return (
    <ERPContext.Provider
      value={{
        data,
        isLoading,
        dbError,
        activeRole,
        activeActorName,
        permissions,
        setActiveRole,
        toasts,
        notify,
        dismissToast,
        authReady,
        firebaseUser,
        userProfile,
        offlineDemoMode,
        setOfflineDemoMode,
        connectionStatus,
        connectionError,
        isCloudSynced,
        firestoreSyncing,
        cloudSaving,
        firestoreCounts,
        refreshFromFirestore,
        migrateLocalToFirestore,
        signOutUser,
        googleAccessToken,
        authorizeGoogleTasks,
        clearGoogleTasksSession,
        addCustomer,
        updateCustomer,
        addProduct,
        updateProduct,
        adjustStock,
        addAgreement,
        approveAgreement,
        updateAgreementSchedule,
        recordPayment,
        reversePayment,
        updatePaymentShareStatus,
        addCashBookEntry,
        takeOverThread,
        resolveThread,
        addStaffThreadReply,
        addThreadMessage,
        toggleThreadAI,
        createSupportThread,
        updateThreadMessageStatus,
        whatsappSettings,
        whatsappTemplates,
        updateWhatsAppSettings,
        updateWhatsAppTemplate,
        addReminder,
        updateReminderStatus,
        approveReminder,
        addStaffMember,
        toggleStaffStatus,
        updateSettings,
        exportBackupJson,
        restoreBackupJson,
        resetDemoDatabase,
      }}
    >
      {children}
    </ERPContext.Provider>
  );
};

export function useERP(): ERPContextValue {
  const ctx = useContext(ERPContext);
  if (!ctx) throw new Error('useERP must be used within ERPProvider.');
  return ctx;
}
