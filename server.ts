import 'dotenv/config';
import crypto from 'crypto';
import express, { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isProd = process.env.NODE_ENV === 'production';
const PORT = Number(process.env.PORT) || 3000;

interface RawBodyRequest extends Request {
  rawBody?: Buffer;
}

interface VerifiedWebhookEvent {
  id: string;
  receivedAt: string;
  kind: 'incoming_message' | 'coexistence_echo' | 'delivery_status' | 'other';
  from?: string;
  waMessageId?: string;
  status?: 'sent' | 'delivered' | 'read' | 'failed';
  preview: string;
}

// Bounded in-memory diagnostic ring buffer for verified Meta webhook events (no secrets or full PII stored).
const recentWebhookEvents: VerifiedWebhookEvent[] = [];

function recordWebhookEvent(event: VerifiedWebhookEvent): void {
  recentWebhookEvents.unshift(event);
  if (recentWebhookEvents.length > 50) {
    recentWebhookEvents.pop();
  }
}

function getWhatsAppEnvStatus() {
  const hasAccessToken = Boolean(process.env.WHATSAPP_ACCESS_TOKEN?.trim());
  const hasAppSecret = Boolean(process.env.WHATSAPP_APP_SECRET?.trim());
  const hasVerifyToken = Boolean(process.env.WHATSAPP_VERIFY_TOKEN?.trim());
  const hasPhoneNumberId = Boolean(process.env.WHATSAPP_PHONE_NUMBER_ID?.trim());
  const hasWabaId = Boolean(process.env.WHATSAPP_BUSINESS_ACCOUNT_ID?.trim());
  const hasGeminiKey = Boolean(process.env.GEMINI_API_KEY?.trim());
  const graphApiVersion = (process.env.WHATSAPP_GRAPH_API_VERSION || 'v21.0').trim();
  // Safe development default: dry-run stays ON unless explicitly disabled in server env.
  const dryRunMode = process.env.WHATSAPP_DRY_RUN !== 'false';
  const fullyConfigured =
    hasAccessToken && hasAppSecret && hasVerifyToken && hasPhoneNumberId && hasWabaId;

  return {
    connected: false, // Never report live operational status until a real Meta webhook/send test succeeds.
    credentialsComplete: fullyConfigured,
    hasAccessToken,
    hasAppSecret,
    hasVerifyToken,
    hasPhoneNumberId,
    hasWabaId,
    hasGeminiKey,
    graphApiVersion,
    dryRunMode,
    webhookPath: '/api/whatsapp/webhook',
    coexistenceStatus: 'Eligibility Check Required (Meta Embedded Signup)',
    requiredMetaPermissions: [
      'whatsapp_business_messaging',
      'whatsapp_business_management',
      'business_management',
    ],
    webhookFields: ['messages', 'smb_message_echoes', 'smb_app_state_sync'],
  };
}

function safeTimingEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function verifyMetaSignature(rawBody: Buffer | undefined, signatureHeader: string | undefined, appSecret: string): boolean {
  if (!rawBody || !signatureHeader || !signatureHeader.startsWith('sha256=')) {
    return false;
  }
  const expected =
    'sha256=' + crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex');
  return safeTimingEqual(signatureHeader, expected);
}

function normalizeE164Digits(raw: string): string {
  let digits = String(raw || '').replace(/\D/g, '');
  if (digits.startsWith('03') && digits.length === 11) {
    digits = `92${digits.slice(1)}`;
  } else if (digits.startsWith('3') && digits.length === 10) {
    digits = `92${digits}`;
  }
  return digits;
}

function getGeminiClient(): GoogleGenAI | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return null;
  return new GoogleGenAI({
    apiKey: key,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Capture raw body specifically for HMAC-SHA256 verification on Meta webhook payloads
  app.use(
    express.json({
      limit: '1mb',
      verify: (req: RawBodyRequest, _res, buf) => {
        if (req.originalUrl?.startsWith('/api/whatsapp/webhook')) {
          req.rawBody = Buffer.from(buf);
        }
      },
    })
  );

  // ------------------------------------------------------------------
  // 1. Live non-secret readiness status (NEVER exposes tokens/secrets)
  // ------------------------------------------------------------------
  app.get('/api/whatsapp/status', (_req: Request, res: Response) => {
    res.json(getWhatsAppEnvStatus());
  });

  // ------------------------------------------------------------------
  // 2. Meta WhatsApp Business Cloud API Webhook Verification (GET)
  // ------------------------------------------------------------------
  app.get('/api/whatsapp/webhook', (req: Request, res: Response) => {
    const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN?.trim();
    if (!verifyToken) {
      res.status(503).send('WHATSAPP_VERIFY_TOKEN is not configured on the server.');
      return;
    }

    const mode = String(req.query['hub.mode'] || '');
    const token = String(req.query['hub.verify_token'] || '');
    const challenge = String(req.query['hub.challenge'] || '');

    if (mode === 'subscribe' && token && safeTimingEqual(token, verifyToken)) {
      res.status(200).type('text/plain').send(challenge);
      return;
    }
    res.status(403).send('Forbidden: webhook verification token mismatch.');
  });

  // ------------------------------------------------------------------
  // 3. Meta WhatsApp Business Cloud API Webhook Receiver (POST)
  //    Supports incoming messages, delivery statuses, and
  //    WhatsApp Business App Coexistence echoes (smb_message_echoes)
  // ------------------------------------------------------------------
  app.post('/api/whatsapp/webhook', (req: RawBodyRequest, res: Response) => {
    const appSecret = process.env.WHATSAPP_APP_SECRET?.trim();
    if (!appSecret) {
      res.status(503).json({ error: 'WHATSAPP_APP_SECRET is not configured on the server.' });
      return;
    }

    const sig = req.get('x-hub-signature-256');
    if (!verifyMetaSignature(req.rawBody, sig, appSecret)) {
      res.status(401).json({ error: 'Invalid or missing X-Hub-Signature-256 signature.' });
      return;
    }

    const body = req.body as {
      object?: string;
      entry?: Array<{
        changes?: Array<{
          field?: string;
          value?: {
            messages?: Array<{ id?: string; from?: string; type?: string; text?: { body?: string } }>;
            smb_message_echoes?: Array<{ id?: string; to?: string; type?: string; text?: { body?: string } }>;
            statuses?: Array<{ id?: string; status?: 'sent' | 'delivered' | 'read' | 'failed'; errors?: Array<{ title?: string }> }>;
          };
        }>;
      }>;
    };

    if (body?.object !== 'whatsapp_business_account') {
      res.status(200).json({ received: true, ignored: true });
      return;
    }

    const now = new Date().toISOString();
    for (const entry of body.entry || []) {
      for (const change of entry.changes || []) {
        const val = change.value;
        if (!val) continue;

        for (const msg of val.messages || []) {
          recordWebhookEvent({
            id: `WH-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            receivedAt: now,
            kind: 'incoming_message',
            from: msg.from ? `***${msg.from.slice(-4)}` : 'unknown',
            waMessageId: msg.id,
            preview: (msg.text?.body || `[${msg.type || 'message'}]`).slice(0, 120),
          });
        }

        // Coexistence echoes keep existing WhatsApp Business mobile app replies visible
        for (const echo of val.smb_message_echoes || []) {
          recordWebhookEvent({
            id: `WH-ECHO-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            receivedAt: now,
            kind: 'coexistence_echo',
            from: echo.to ? `***${echo.to.slice(-4)}` : 'business_app',
            waMessageId: echo.id,
            preview: (echo.text?.body || `[${echo.type || 'echo'}]`).slice(0, 120),
          });
        }

        for (const st of val.statuses || []) {
          const validStatus =
            st.status === 'sent' || st.status === 'delivered' || st.status === 'read' || st.status === 'failed'
              ? st.status
              : undefined;
          recordWebhookEvent({
            id: `WH-ST-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            receivedAt: now,
            kind: 'delivery_status',
            waMessageId: st.id,
            status: validStatus,
            preview: `Status update: ${st.status || 'unknown'}${st.errors?.[0]?.title ? ` (${st.errors[0].title})` : ''}`,
          });
        }
      }
    }

    res.status(200).json({ received: true });
  });

  app.get('/api/whatsapp/webhook-events', (_req: Request, res: Response) => {
    res.json({
      events: recentWebhookEvents,
      note: 'Diagnostic memory buffer of HMAC-verified webhook events only; persistent thread history lives in Cloud Firestore.',
    });
  });

  // ------------------------------------------------------------------
  // 4. Server-Side AI Customer Support Draft Assistant (Urdu / Pashto / English)
  //    Strictly grounded in approved business info; NEVER invents prices,
  //    payment statuses, or financing approvals.
  // ------------------------------------------------------------------
  app.post('/api/whatsapp/ai-draft', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets.',
      });
      return;
    }

    const {
      customerMessage,
      requestedLanguage = 'auto',
      conversationHistory = [],
      approvedBusinessInfo = {},
    } = req.body || {};

    if (typeof customerMessage !== 'string' || !customerMessage.trim()) {
      res.status(400).json({ error: 'customerMessage is required.' });
      return;
    }

    if (customerMessage.length > 1200) {
      res.status(400).json({ error: 'customerMessage exceeds 1200 characters.' });
      return;
    }

    const safeHistory = Array.isArray(conversationHistory)
      ? conversationHistory
          .slice(-6)
          .map((m: { role?: string; text?: string }) =>
            `${m?.role === 'customer' ? 'Customer' : 'Staff/Draft'}: ${String(m?.text || '').slice(0, 300)}`
          )
          .join('\n')
      : '';

    const approvedFacts = {
      businessName: String(approvedBusinessInfo.businessName || 'IRFAN EASY INSTALLMENT HUB & ISLAMIC MICROFINANCING SYSTEM').slice(0, 200),
      ownerName: String(approvedBusinessInfo.ownerName || 'Muhammad Irfan').slice(0, 100),
      location: String(approvedBusinessInfo.location || 'LandaiShah Sardheri, Charsadda, Khyber Pakhtunkhwa, Pakistan').slice(0, 240),
      whatsapp: String(approvedBusinessInfo.whatsapp || '0320-9194969').slice(0, 30),
      taglineUrdu: String(approvedBusinessInfo.taglineUrdu || 'آسان اقساط۔۔۔ آسان زندگی').slice(0, 120),
      businessHours: String(approvedBusinessInfo.businessHours || 'Contact office for timings').slice(0, 200),
      installmentPolicy: String(approvedBusinessInfo.installmentPolicy || 'All Islamic financing plans (Murabaha, Ijarah, Diminishing Musharakah) are reviewed and finalized manually by the owner. No automatic calculator or interest is used.').slice(0, 600),
      paymentProcedures: String(approvedBusinessInfo.paymentProcedures || 'Payments are accepted via Cash at office, JazzCash, EasyPaisa, or Bank Transfer, with official receipt verification.').slice(0, 600),
      approvedCatalogNames: Array.isArray(approvedBusinessInfo.approvedCatalogNames)
        ? approvedBusinessInfo.approvedCatalogNames.slice(0, 25).map((item: unknown) => String(item).slice(0, 120))
        : [],
    };

    const systemInstruction = [
      `You are the polite, respectful customer support draft assistant for ${approvedFacts.businessName} (Owner: ${approvedFacts.ownerName}).`,
      `CRITICAL TRUTHFULNESS RULES:`,
      `1. Answer ONLY using the Approved Business Information provided below. Do NOT invent or estimate anything.`,
      `2. NEVER quote, calculate, estimate, or invent any product price, down payment, advance, monthly installment, profit/markup rate, or total amount.`,
      `3. NEVER confirm, guess, or invent a customer's payment status, remaining balance, receipt status, CNIC verification, or financing approval.`,
      `4. NEVER mention interest/riba or automatic calculators. Financing follows Shariah-compliant Murabaha, Ijarah, or Diminishing Musharakah with manual admin review.`,
      `5. If the customer asks about prices, exact installments, payment status, remaining balance, discounts, complaints, or financing approval, politely explain that ${approvedFacts.ownerName} or authorized staff will review and confirm manually, and set needsHumanHandover to true.`,
      `6. Language rule: ${
        requestedLanguage === 'auto'
          ? 'Detect the customer message language and reply naturally in Urdu (اردو script), Pashto (پښتو script), or English. If Roman Urdu/Pashto, reply politely in clear Urdu/Pashto script or simple matching language as appropriate.'
          : `Reply naturally in ${requestedLanguage}.`
      }`,
      `7. Keep replies concise, respectful (start with Assalam o Alaikum / السلام علیکم where fitting), and suitable for WhatsApp.`,
      ``,
      `Approved Business Information:`,
      JSON.stringify(approvedFacts, null, 2),
    ].join('\n');

    const prompt = [
      safeHistory ? `Recent conversation:\n${safeHistory}\n` : '',
      `Latest customer message: ${customerMessage.trim()}`,
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              replyText: { type: 'string', description: 'Polite WhatsApp reply draft strictly grounded in approved business facts.' },
              detectedLanguage: { type: 'string', enum: ['Urdu', 'Pashto', 'English'] },
              needsHumanHandover: { type: 'boolean', description: 'True if question touches pricing, exact installments, payment status, approval, or sensitive info.' },
              handoverReason: { type: 'string', description: 'Short explanation if human handover is recommended, else empty string.' },
              confidenceNote: { type: 'string', description: 'Brief operator note confirming no unapproved numbers were invented.' },
            },
            required: ['replyText', 'detectedLanguage', 'needsHumanHandover', 'handoverReason', 'confidenceNote'],
          },
        },
      });

      const rawText = interaction.output_text?.trim() || '{}';
      const parsed = JSON.parse(rawText);
      res.json({
        replyText: String(parsed.replyText || ''),
        detectedLanguage:
          parsed.detectedLanguage === 'Urdu' || parsed.detectedLanguage === 'Pashto' || parsed.detectedLanguage === 'English'
            ? parsed.detectedLanguage
            : 'English',
        needsHumanHandover: Boolean(parsed.needsHumanHandover),
        handoverReason: String(parsed.handoverReason || ''),
        confidenceNote: String(parsed.confidenceNote || 'Draft generated strictly from approved business info.'),
        modelUsed: 'gemini-helium',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gemini AI request failed.';
      res.status(502).json({ error: message });
    }
  });

  // ------------------------------------------------------------------
  // 5. Policy-Checked Outbound Send Preview (STRICT DRY-RUN LOCK)
  //    Never sends real WhatsApp messages during development/testing.
  // ------------------------------------------------------------------
  app.post('/api/whatsapp/send-preview', (req: Request, res: Response) => {
    const status = getWhatsAppEnvStatus();
    const {
      toPhone,
      messageType = 'text',
      text,
      templateName,
      templateLanguage,
      manualApproved = false,
      within24HourWindow = false,
    } = req.body || {};

    const normalizedTo = normalizeE164Digits(String(toPhone || ''));
    if (normalizedTo.length < 10 || normalizedTo.length > 15) {
      res.status(400).json({
        sentExternally: false,
        deliveryStatus: 'Failed',
        error: 'Invalid recipient phone number format. Expected Pakistan or E.164 digits.',
      });
      return;
    }

    if (messageType === 'text' && !within24HourWindow) {
      res.status(400).json({
        sentExternally: false,
        deliveryStatus: 'Failed',
        policyBlocked: true,
        error: 'WhatsApp 24-hour customer service window is closed. Use a Meta-approved Utility template outside 24 hours.',
      });
      return;
    }

    if (messageType === 'template') {
      if (!manualApproved) {
        res.status(400).json({
          sentExternally: false,
          deliveryStatus: 'Failed',
          policyBlocked: true,
          error: 'Manual Owner/Manager approval is required before preparing or sending a payment reminder template.',
        });
        return;
      }
      if (!templateName || typeof templateName !== 'string') {
        res.status(400).json({
          sentExternally: false,
          deliveryStatus: 'Failed',
          error: 'templateName is required for template messages.',
        });
        return;
      }
    }

    const payloadPreview =
      messageType === 'template'
        ? {
            messaging_product: 'whatsapp',
            to: normalizedTo,
            type: 'template',
            template: {
              name: templateName,
              language: { code: templateLanguage === 'Urdu' ? 'ur' : templateLanguage === 'Pashto' ? 'ps' : 'en_US' },
            },
          }
        : {
            messaging_product: 'whatsapp',
            to: normalizedTo,
            type: 'text',
            text: { preview_url: false, body: String(text || '').slice(0, 1024) },
          };

    // Development safety lock: NEVER send real external WhatsApp messages here.
    res.json({
      sentExternally: false,
      dryRun: true,
      deliveryStatus: 'Queued (Dry Run)',
      reason: status.dryRunMode
        ? 'Dry-Run safety lock is active (WHATSAPP_DRY_RUN != false). No real message was sent.'
        : 'External Cloud API sending is disabled until credentials and real Meta test verification are completed.',
      credentialsReady: status.credentialsComplete,
      payloadPreview,
    });
  });

  // ------------------------------------------------------------------
  // Vite Middleware (Dev) or Static Dist (Production)
  // ------------------------------------------------------------------
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = fs.existsSync(path.resolve(__dirname, 'index.html'))
      ? __dirname
      : path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Irfan Hub ERP server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
