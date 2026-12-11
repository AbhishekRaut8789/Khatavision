import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual
} from 'node:crypto';
import { promisify } from 'node:util';
import { ObjectId } from 'mongodb';
import { connectDB, getDB, getDBStatus } from './config/db.js';

const scrypt = promisify(scryptCallback);
const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Load .env from the project root.
dotenv.config({ path: path.join(__dirname, '../.env') });

const app = express();
const PORT = Number(process.env.PORT || 5000);
const COOKIE_NAME = 'khatavision_session';
const SESSION_TTL = 7 * 24 * 60 * 60 * 1000;
const sessions = new Map();

app.disable('x-powered-by');

app.use(cors({
  origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  credentials: true
}));

app.use(express.json({ limit: '15mb' }));

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

const cookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  path: '/',
  maxAge: SESSION_TTL
};

// -------------------- HELPERS --------------------

function parseCookies(req) {
  return Object.fromEntries(
    (req.headers.cookie || '')
      .split(';')
      .map(value => value.trim())
      .filter(Boolean)
      .map(value => {
        const index = value.indexOf('=');
        return [
          value.slice(0, index),
          decodeURIComponent(value.slice(index + 1))
        ];
      })
  );
}

async function passwordHash(password, salt = randomBytes(16).toString('hex')) {
  const key = await scrypt(password, salt, 64);
  return { salt, hash: Buffer.from(key).toString('hex') };
}

async function verifyPassword(password, user) {
  const key = Buffer.from(await scrypt(password, user.salt, 64));
  const expected = Buffer.from(user.passwordHash, 'hex');
  return key.length === expected.length && timingSafeEqual(key, expected);
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const pad2 = n => String(n).padStart(2, '0');
const toISO = (d, m, y) => {
  const year = y < 100 ? 2000 + y : y;
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  return `${year}-${pad2(m)}-${pad2(d)}`;
};

// Accepts: 2026-11-22, 22/11/2026, 22-11-26, "22 Nov 2026", ISO timestamps.
// Returns YYYY-MM-DD or null. Indian dates are treated as day-first.
function normalizeDate(value) {
  if (!value) return null;
  const text = String(value).trim();
  let m;

  if ((m = text.match(/^(\d{4})-(\d{2})-(\d{2})/))) return `${m[1]}-${m[2]}-${m[3]}`;
  if ((m = text.match(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})\b/))) {
    return toISO(Number(m[1]), Number(m[2]), Number(m[3]));
  }
  if ((m = text.match(/\b(\d{1,2})\s*([A-Za-z]{3,9})\.?,?\s*(\d{4})\b/))) {
    const idx = MONTHS.indexOf(m[2].slice(0, 3).toLowerCase());
    if (idx !== -1) return toISO(Number(m[1]), idx + 1, Number(m[3]));
  }
  return null;
}

const todayISO = () => new Date().toISOString().slice(0, 10);

// Sort key that also understands old dd/mm/yyyy dates saved earlier.
const dateKey = value => normalizeDate(value) || '0000-00-00';

function requireDB(req, res, next) {
  const db = getDB();

  if (!db) {
    return res.status(503).json({
      error: 'Database is unavailable. Configure MONGODB_URI and restart the server.'
    });
  }

  req.db = db;
  next();
}

async function requireAuth(req, res, next) {
  try {
    const token = parseCookies(req)[COOKIE_NAME];
    const session = token ? sessions.get(token) : null;

    if (!session || session.expiresAt < Date.now()) {
      if (token) sessions.delete(token);
      return res.status(401).json({ error: 'Please sign in to continue.' });
    }

    const user = await getDB()
      ?.collection('users')
      .findOne(
        { _id: session.userId },
        { projection: { passwordHash: 0, salt: 0 } }
      );

    if (!user) {
      sessions.delete(token);
      return res.status(401).json({ error: 'Session is no longer valid.' });
    }

    req.user = user;
    next();
  } catch (error) {
    console.error('Authentication error:', error.message);
    res.status(500).json({ error: 'Could not validate session.' });
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    const role = req.user?.role || 'merchant';

    if (!roles.includes(role)) {
      return res.status(403).json({
        error: 'You do not have permission to access this resource.'
      });
    }

    next();
  };
}

function publicUser(user) {
  return {
    id: String(user._id),
    fullName: user.fullName,
    username: user.username,
    email: user.email,
    role: user.role || 'merchant',
    shopId: user.shopId ?? null,
    shopName: user.shopName ?? null,
    inviteCode: user.inviteCode || (user.inviteCodes && user.inviteCodes[0]) || null,
    countryCode: user.countryCode || 'IN',
    currency: user.currency || 'INR',
    locale: user.locale || 'en-IN'
  };
}

// -------------------- HEALTH --------------------

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    database: getDBStatus(),
    ocrConfigured: Boolean(process.env.OCR_SPACE_API_KEY),
    timestamp: new Date().toISOString()
  });
});

// -------------------- AUTHENTICATION --------------------

app.post('/api/auth/signup', requireDB, async (req, res) => {
  try {
    const { fullName, username, email, password } = req.body || {};

    const role = req.body?.role === 'customer' ? 'customer' : 'merchant';
    const inviteCode = String(req.body?.inviteCode || '').trim().toUpperCase();

    if (
      !fullName?.trim() ||
      !username?.trim() ||
      !email?.trim() ||
      typeof password !== 'string'
    ) {
      return res.status(400).json({ error: 'All fields are required.' });
    }

    if (username.trim().length < 3) {
      return res.status(400).json({ error: 'Username must be at least 3 characters.' });
    }

    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) {
      return res.status(400).json({ error: 'Enter a valid email address.' });
    }

    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must contain at least 8 characters.' });
    }

    let invitation = null;

    if (role === 'customer') {
      if (!inviteCode) {
        return res.status(400).json({
          error: 'Enter the invitation code provided by your shopkeeper.'
        });
      }

      invitation = await req.db.collection('invitations').findOne({
        code: inviteCode,
        used: false,
        expiresAt: { $gt: new Date() }
      });

      if (!invitation) {
        return res.status(400).json({
          error: 'Invitation code is invalid, expired or already used.'
        });
      }
    }

    const users = req.db.collection('users');

    const normalizedEmail = email.trim().toLowerCase();
    const normalizedUsername = username.trim().toLowerCase();

    if (await users.findOne({
      $or: [{ email: normalizedEmail }, { username: normalizedUsername }]
    })) {
      return res.status(409).json({
        error: 'An account with this email or username already exists.'
      });
    }

    const { salt, hash } = await passwordHash(password);

    const user = {
      fullName: fullName.trim(),
      username: normalizedUsername, // FIX: stored lowercase so login always matches
      email: normalizedEmail,
      role,
      salt,
      passwordHash: hash,
      shopId: invitation?.shopId ?? null,
      shopName: invitation?.shopName ?? null,
      inviteCode: role === 'customer' ? (invitation?.code || inviteCode || null) : null,
      inviteCodes: role === 'customer' && (invitation?.code || inviteCode) ? [invitation?.code || inviteCode] : [],

      countryCode: /^[A-Z]{2}$/.test(req.body?.countryCode || '')
        ? req.body.countryCode
        : 'IN',

      currency: /^[A-Z]{3}$/.test(req.body?.currency || '')
        ? req.body.currency
        : 'INR',

      locale: typeof req.body?.locale === 'string' && req.body.locale.length <= 20
        ? req.body.locale
        : 'en-IN',

      createdAt: new Date()
    };

    const result = await users.insertOne(user);

    if (invitation) {
      await req.db.collection('invitations').updateOne(
        { _id: invitation._id, used: false },
        { $set: { used: true, usedBy: result.insertedId, customerName: fullName.trim(), usedAt: new Date() } }
      );
    }

    const token = randomBytes(32).toString('hex');

    sessions.set(token, {
      userId: result.insertedId,
      expiresAt: Date.now() + SESSION_TTL
    });

    res.cookie(COOKIE_NAME, token, cookieOptions)
      .status(201)
      .json({ user: publicUser({ ...user, _id: result.insertedId }) });
  } catch (error) {
    console.error('Signup error:', error.message);
    res.status(500).json({ error: 'Unable to create account.' });
  }
});

app.post('/api/auth/login', requireDB, async (req, res) => {
  try {
    const { identifier, password } = req.body || {};

    if (!identifier || !password) {
      return res.status(400).json({ error: 'Enter your username/email and password.' });
    }

    const normalized = String(identifier).trim().toLowerCase();

    const user = await req.db.collection('users').findOne({
      $or: [{ email: normalized }, { username: normalized }]
    });

    if (!user || !(await verifyPassword(password, user))) {
      return res.status(401).json({ error: 'Incorrect username/email or password.' });
    }

    const token = randomBytes(32).toString('hex');

    sessions.set(token, {
      userId: user._id,
      expiresAt: Date.now() + SESSION_TTL
    });

    res.cookie(COOKIE_NAME, token, cookieOptions).json({ user: publicUser(user) });
  } catch (error) {
    console.error('Login error:', error.message);
    res.status(500).json({ error: 'Unable to sign in.' });
  }
});

// Customer login via invite code (instant access to view Udhar & bills)
app.post('/api/auth/customer-login', requireDB, async (req, res) => {
  try {
    const inviteCode = String(req.body?.inviteCode || '').trim().toUpperCase();
    const fullName = String(req.body?.fullName || '').trim();

    if (!inviteCode) {
      return res.status(400).json({ error: 'Please enter your invitation code.' });
    }

    // 1. Look for existing customer associated with this invite code
    let user = await req.db.collection('users').findOne({
      role: 'customer',
      $or: [
        { inviteCode: inviteCode },
        { inviteCodes: inviteCode }
      ]
    });

    // 2. If not found on user object, check if claimed in invitations collection
    if (!user) {
      const usedInvitation = await req.db.collection('invitations').findOne({
        code: inviteCode,
        used: true,
        usedBy: { $exists: true }
      });

      if (usedInvitation?.usedBy) {
        user = await req.db.collection('users').findOne({
          _id: usedInvitation.usedBy,
          role: 'customer'
        });

        if (user && !user.inviteCode) {
          await req.db.collection('users').updateOne(
            { _id: user._id },
            { $set: { inviteCode: inviteCode }, $addToSet: { inviteCodes: inviteCode } }
          );
        }
      }
    }

    // Found an existing customer account: log in immediately
    if (user) {
      const token = randomBytes(32).toString('hex');
      sessions.set(token, {
        userId: user._id,
        expiresAt: Date.now() + SESSION_TTL
      });

      return res
        .cookie(COOKIE_NAME, token, cookieOptions)
        .json({
          user: publicUser(user),
          isExisting: true,
          message: `Welcome back, ${user.fullName}!`
        });
    }

    // 3. If no existing user, find active unused invitation
    const invitation = await req.db.collection('invitations').findOne({
      code: inviteCode,
      used: false,
      expiresAt: { $gt: new Date() }
    });

    if (!invitation) {
      const expiredInv = await req.db.collection('invitations').findOne({
        code: inviteCode
      });

      if (expiredInv && expiredInv.expiresAt && expiredInv.expiresAt <= new Date()) {
        return res.status(400).json({
          error: 'This invitation code has expired. Please ask your shopkeeper for a new code.'
        });
      }

      return res.status(400).json({
        error: 'Invalid invitation code. Please check the code provided by your shopkeeper.'
      });
    }

    // 4. If name was not provided yet for first-time activation, prompt for name
    if (!fullName) {
      return res.status(400).json({
        needsName: true,
        shopName: invitation.shopName,
        error: `Please enter your name to activate your customer account for ${invitation.shopName}.`
      });
    }

    // 5. Create new customer user linked to the shop
    const shop = await req.db.collection('shops').findOne({ id: invitation.shopId });
    const shopOwner = shop ? await req.db.collection('users').findOne({ _id: shop.ownerId }) : null;

    const baseUsername = 'cust_' + inviteCode.toLowerCase();
    let uniqueUsername = baseUsername;
    let counter = 1;
    while (await req.db.collection('users').findOne({ username: uniqueUsername })) {
      uniqueUsername = `${baseUsername}_${counter++}`;
    }

    const { salt, hash } = await passwordHash(randomBytes(16).toString('hex'));

    const newUser = {
      fullName: fullName,
      username: uniqueUsername,
      email: `${uniqueUsername}@customer.khatavision`,
      role: 'customer',
      salt,
      passwordHash: hash,
      shopId: invitation.shopId,
      shopName: invitation.shopName,
      inviteCode: inviteCode,
      inviteCodes: [inviteCode],
      countryCode: shopOwner?.countryCode || 'IN',
      currency: shopOwner?.currency || 'INR',
      locale: shopOwner?.locale || 'en-IN',
      createdAt: new Date()
    };

    const insertResult = await req.db.collection('users').insertOne(newUser);
    const userId = insertResult.insertedId;

    await req.db.collection('invitations').updateOne(
      { _id: invitation._id },
      {
        $set: {
          used: true,
          usedBy: userId,
          customerName: fullName,
          usedAt: new Date()
        }
      }
    );

    const token = randomBytes(32).toString('hex');
    sessions.set(token, {
      userId,
      expiresAt: Date.now() + SESSION_TTL
    });

    return res
      .cookie(COOKIE_NAME, token, cookieOptions)
      .status(201)
      .json({
        user: publicUser({ ...newUser, _id: userId }),
        isExisting: false,
        message: `Account activated for ${invitation.shopName}! Welcome, ${fullName}.`
      });
  } catch (error) {
    console.error('Customer login error:', error.message);
    res.status(500).json({ error: 'Unable to login with invite code.' });
  }
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

app.post('/api/auth/logout', (req, res) => {
  const token = parseCookies(req)[COOKIE_NAME];

  if (token) sessions.delete(token);

  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/'
  }).json({ success: true });
});

app.put('/api/auth/preferences', requireDB, requireAuth, async (req, res) => {
  try {
    const { countryCode, currency, locale } = req.body || {};

    if (
      !/^[A-Z]{2}$/.test(countryCode || '') ||
      !/^[A-Z]{3}$/.test(currency || '') ||
      typeof locale !== 'string' ||
      locale.length > 20
    ) {
      return res.status(400).json({ error: 'Choose a valid country and currency.' });
    }

    await req.db.collection('users').updateOne(
      { _id: req.user._id },
      { $set: { countryCode, currency, locale, updatedAt: new Date() } }
    );

    res.json({ success: true, preferences: { countryCode, currency, locale } });
  } catch (error) {
    console.error('Preference update error:', error.message);
    res.status(500).json({ error: 'Could not save currency preferences.' });
  }
});

// -------------------- MERCHANT / CUSTOMER --------------------

app.post(
  '/api/merchant/invitations',
  requireDB,
  requireAuth,
  requireRole('merchant'),
  async (req, res) => {
    try {
      const shopId = Number(req.body?.shopId);
      const customerId = req.body?.customerId ? String(req.body.customerId) : null;

      const shop = await req.db.collection('shops').findOne({
        id: shopId,
        ownerId: req.user._id
      });

      if (!shop) {
        return res.status(404).json({ error: 'Shop not found.' });
      }

      const code = randomBytes(4).toString('hex').toUpperCase();

      let targetCustomer = null;
      if (customerId && ObjectId.isValid(customerId)) {
        targetCustomer = await req.db.collection('users').findOne({
          _id: new ObjectId(customerId),
          role: 'customer',
          shopId: shop.id
        });
      }

      const invitation = {
        code,
        shopId: shop.id,
        shopName: shop.name,
        ownerId: req.user._id,
        used: Boolean(targetCustomer),
        usedBy: targetCustomer ? targetCustomer._id : null,
        customerName: targetCustomer ? targetCustomer.fullName : null,
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
      };

      await req.db.collection('invitations').insertOne(invitation);

      if (targetCustomer) {
        await req.db.collection('users').updateOne(
          { _id: targetCustomer._id },
          { $set: { inviteCode: code }, $addToSet: { inviteCodes: code } }
        );
      }

      res.status(201).json({
        code,
        shopName: shop.name,
        expiresAt: invitation.expiresAt,
        customerName: targetCustomer ? targetCustomer.fullName : null,
        customerId: targetCustomer ? String(targetCustomer._id) : null
      });
    } catch (error) {
      console.error('Invitation creation error:', error.message);
      res.status(500).json({ error: 'Could not create invitation.' });
    }
  }
);

app.get(
  '/api/customer/dashboard',
  requireDB,
  requireAuth,
  requireRole('customer'),
  async (req, res) => {
    try {
      const shopIdVal = req.user.shopId;
      const possibleShopIds = [];
      if (shopIdVal !== undefined && shopIdVal !== null) {
        possibleShopIds.push(shopIdVal);
        if (Number.isFinite(Number(shopIdVal))) possibleShopIds.push(Number(shopIdVal));
        possibleShopIds.push(String(shopIdVal));
      }

      let shop = null;
      if (possibleShopIds.length > 0) {
        shop = await req.db.collection('shops').findOne({ id: { $in: possibleShopIds } });
      }

      // Fallback: If not found by shopId, find the shop that contains transactions for this customer
      if (!shop) {
        shop = await req.db.collection('shops').findOne({
          'transactions.customerId': String(req.user._id)
        });
        if (shop) {
          await req.db.collection('users').updateOne(
            { _id: req.user._id },
            { $set: { shopId: shop.id, shopName: shop.name } }
          );
        }
      }

      if (!shop) {
        return res.status(404).json({ error: 'Your account is not linked to a shop yet.' });
      }

      // Customer identifiers for resilient matching
      const userIdStr = String(req.user._id);
      const userUsername = String(req.user.username || '').toLowerCase();
      const userEmail = String(req.user.email || '').toLowerCase();
      const userInviteCodes = [
        req.user.inviteCode,
        ...(Array.isArray(req.user.inviteCodes) ? req.user.inviteCodes : [])
      ].filter(Boolean).map(c => String(c).toUpperCase());

      const transactions = (shop.transactions || []).filter(transaction => {
        const tCust = String(transaction.customerId || '').trim();
        if (!tCust) return false;
        if (tCust === userIdStr) return true;
        if (userUsername && tCust.toLowerCase() === userUsername) return true;
        if (userEmail && tCust.toLowerCase() === userEmail) return true;
        if (userInviteCodes.includes(tCust.toUpperCase())) return true;
        return false;
      });

      console.log(
        'DASH user:', userIdStr,
        '| matched txns count:', transactions.length,
        '| shop total txns:', (shop.transactions || []).length
      );

      const rawBills = transactions.filter(transaction => !transaction.isPayment);
      const payments = transactions.filter(transaction => transaction.isPayment);

      const allocations = payments.flatMap(payment =>
        (payment.allocations || []).map(allocation => ({
          ...allocation,
          paymentId: payment.id,
          paymentDate: payment.date
        }))
      );

      let legacyUnallocated = payments
        .filter(payment => !(payment.allocations || []).length)
        .reduce((sum, payment) => sum + Number(payment.total || 0), 0);

      const bills = rawBills.map(bill => {
        const billAllocations = allocations.filter(
          allocation => String(allocation.billId) === String(bill.id)
        );

        const allocated = billAllocations.reduce(
          (sum, allocation) => sum + Number(allocation.amount || 0),
          0
        );

        const legacy = Math.min(
          Math.max(0, Number(bill.total || 0) - allocated),
          legacyUnallocated
        );

        legacyUnallocated -= legacy;

        const paidAmount = allocated + legacy;

        return {
          ...bill,
          paidAmount,
          balance: Math.max(0, Number(bill.total || 0) - paidAmount),
          allocations: billAllocations
        };
      });

      const totalBilled = bills.reduce((sum, bill) => sum + Number(bill.total || 0), 0);
      const totalPaid = payments.reduce((sum, payment) => sum + Number(payment.total || 0), 0);

      const owner = await req.db.collection('users').findOne(
        { _id: shop.ownerId },
        { projection: { countryCode: 1, currency: 1, locale: 1 } }
      );

      res.json({
        shop: { id: shop.id, name: shop.name },
        bills,
        payments,
        totalBilled,
        totalPaid,
        outstanding: Math.max(0, totalBilled - totalPaid),
        inviteCode: req.user.inviteCode || (req.user.inviteCodes && req.user.inviteCodes[0]) || null,
        customerName: req.user.fullName || req.user.username,
        countryCode: owner?.countryCode || 'IN',
        currency: owner?.currency || 'INR',
        locale: owner?.locale || 'en-IN'
      });
    } catch (error) {
      console.error('Customer dashboard error:', error.message);
      res.status(500).json({ error: 'Could not load customer dashboard.' });
    }
  }
);

// -------------------- RECEIPT OCR: OCR.SPACE --------------------

// Groups OCR lines by product name, so it works when OCR splits each row
// Groups OCR lines by product name and also parses single-line "Item Qty Rate Total" rows.
// Handles cases where "₹" is misread as "*", "$" or similar.
function parseReceiptText(rawText) {
  const text = String(rawText || '');
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);

  const numbersIn = line =>
    (line.replace(/,/g, '').replace(/[^\d.]+/g, ' ').match(/\d+(?:\.\d+)?/g) || [])
      .map(Number)
      .filter(n => Number.isFinite(n));

  const hasLetters = line => /[A-Za-z]{2,}/.test(line);

  const isMetadata = line =>
    /\b(phone|mobile|mob|tel|gstin|gst|fssai|bill\s*no|invoice|receipt|customer|cust|payment|transaction|thank|visit|particulars|description|items?|rate|qty|quantity|amount|time|date|cash|upi|card|address|shop|store|welcome)\b/i.test(line);

  const isTaxOrTotal = line =>
    /^(grand\s*total|sub\s*total|net\s*(?:amount|payable|total|amt)?|total(?:\s*(?:amount|amt|due|payable))?|balance(?:\s*due)?|cgst|sgst|igst|tax|discount|round\s*off)\b/i.test(line);

  const isProductName = line => /^[A-Za-z][A-Za-z0-9 &'.()/-]{1,40}$/.test(line);

  // Only read between the "Particulars/Item" header (if present) and the "Total" line.
  const startIdx = lines.findIndex(l => /\b(particulars|item\s*name|description)\b/i.test(l));
  const endIdx = lines.findIndex((l, i) => i > startIdx && /^(grand\s*)?(total|sub\s*total|net\s*(?:amount|payable|total))\b/i.test(l));
  const body = lines.slice(startIdx + 1, endIdx === -1 ? undefined : endIdx);

  const rows = [];
  let current = null;

  for (const line of body) {
    if (hasLetters(line)) {
      if (isTaxOrTotal(line) || isMetadata(line)) {
        current = null;
        continue;
      }

      // Check for single-line item with trailing numbers, e.g. "Sugar 2 45 90" or "Milk ₹60"
      const singleLineMatch = line.match(/^([A-Za-z][A-Za-z0-9 &'.()/-]{1,35}?)\s+(?:[₹$*Rs.]*\s*)(\d[\d.,\s₹$*x×=-]*)$/i);
      if (singleLineMatch) {
        const itemName = singleLineMatch[1].trim();
        const nums = numbersIn(singleLineMatch[2]);
        if (itemName.length >= 2 && nums.length > 0 && !isMetadata(itemName)) {
          current = { name: itemName, nums };
          rows.push(current);
          continue;
        }
      }

      if (!isProductName(line)) {
        current = null;
        continue;
      }
      current = { name: line, nums: [] };
      rows.push(current);
    } else if (current) {
      current.nums.push(...numbersIn(line));
    }
  }

  const items = rows
    .filter(r => r.nums.length)
    .map(({ name, nums }) => {
      let qty = 1;
      let price = nums[0];
      let lineTotal = nums[nums.length - 1];

      if (nums.length >= 3) {
        // Support both [rate, qty, total] and [qty, rate, total]
        if (Math.abs(nums[0] * nums[1] - lineTotal) <= 1) {
          price = nums[0];
          qty = nums[1] || 1;
        } else {
          qty = nums[0] || 1;
          price = nums[1];
        }
      } else if (nums.length === 2 && price > 0) {
        if (lineTotal >= price && Math.abs(Math.round(lineTotal / price) * price - lineTotal) <= 1) {
          qty = Math.max(1, Math.round(lineTotal / price));
        } else {
          qty = Math.max(1, nums[0]);
          price = nums[1];
          lineTotal = qty * price;
        }
      } else {
        price = lineTotal;
      }

      return { name, qty, price, lineTotal };
    });

  // Extract bill total: prioritize Net Payable / Net Amount / Grand Total / Total
  let total = null;
  const totalPatterns = [
    /^(?:net\s*(?:payable|amount|total|amt)|grand\s*total)\b/i,
    /^total(?:\s*(?:amount|amt|due|payable))?\b/i,
    /^(?:balance\s*due|amount\s*payable|sub\s*total)\b/i
  ];

  for (const pattern of totalPatterns) {
    const idx = lines.findIndex(l => pattern.test(l));
    if (idx !== -1) {
      const sameLineNums = numbersIn(lines[idx]);
      if (sameLineNums.length > 0) {
        total = sameLineNums[sameLineNums.length - 1];
        break;
      }
      const nextNums = numbersIn(lines.slice(idx, idx + 3).join(' '));
      if (nextNums.length > 0) {
        total = nextNums[0];
        break;
      }
    }
  }

  const sum = Number(items.reduce((s, i) => s + (Number(i.qty) || 1) * (Number(i.price) || 0), 0).toFixed(2));
  if (total === null && sum > 0) {
    total = sum;
  }

  // If total was detected on the receipt but line items could not be separated,
  // auto-populate a line item with the scanned bill total so it adds automatically.
  if (total !== null && total > 0 && (items.length === 0 || sum === 0)) {
    items.splice(0, items.length, { name: 'Scanned Bill Total', qty: 1, price: total, lineTotal: total });
  }

  // Detect customer name if written on receipt (e.g. "Customer: Raju", "To: Ramesh")
  let detectedCustomer = null;
  for (const line of lines) {
    const custMatch = line.match(/(?:customer|cust|name|m\/s|client|shri|to)\s*[:\-]\s*([A-Za-z][A-Za-z\s]{1,30})/i);
    if (custMatch && custMatch[1] && !/phone|mobile|fssai|bill|date|invoice|cash|credit|total/i.test(custMatch[1])) {
      detectedCustomer = custMatch[1].trim();
      break;
    }
  }

  const date = normalizeDate(text);

  let notes = null;
  if (!items.length && total === null) {
    notes = 'Could not identify product rows confidently. Please review the receipt manually.';
  } else if (total !== null && sum > 0 && Math.abs(sum - total) > 1) {
    notes = `Detected bill total is ${total} (extracted items sum to ${sum}).`;
  }

  return { items, total, date, notes, detectedCustomer };
}

app.post('/api/receipts/scan', requireDB, requireAuth, async (req, res) => {
  try {
    const { image, mimeType } = req.body || {};
    const apiKey = process.env.OCR_SPACE_API_KEY;

    if (!apiKey) {
      return res.status(503).json({
        error: 'Receipt scanning is not configured. Add OCR_SPACE_API_KEY to the root .env file.'
      });
    }

    if (typeof image !== 'string' || !image.trim()) {
      return res.status(400).json({ error: 'Please upload a receipt image.' });
    }

    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    const mediaType = allowedTypes.includes(mimeType) ? mimeType : 'image/jpeg';

    const base64Image = image.startsWith('data:')
      ? image
      : `data:${mediaType};base64,${image.replace(/\s/g, '')}`;

    if (base64Image.length > 12_000_000) {
      return res.status(413).json({ error: 'Image is too large. Please upload a smaller image.' });
    }

    if (!/^data:image\/(jpeg|png|webp|gif);base64,/i.test(base64Image)) {
      return res.status(400).json({ error: 'Unsupported image format.' });
    }

    const form = new URLSearchParams({
      apikey: apiKey,
      base64Image,
      language: process.env.OCR_SPACE_LANGUAGE || 'eng',
      isOverlayRequired: 'false',
      detectOrientation: 'true',
      scale: 'true',
      OCREngine: process.env.OCR_SPACE_ENGINE || '2'
    });

    const endpoint = process.env.OCR_SPACE_ENDPOINT || 'https://api.ocr.space/parse/image';

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form,
      signal: AbortSignal.timeout(60000)
    });

    const data = await response.json().catch(() => null);

    console.log('OCR.space HTTP status:', response.status);

    if (!response.ok || !data) {
      console.error('OCR.space HTTP failure:', response.status);
      return res.status(502).json({
        error: 'OCR.space returned an invalid response. Check the API key, endpoint and connection.'
      });
    }

    if (data.IsErroredOnProcessing) {
      const detail = Array.isArray(data.ErrorMessage)
        ? data.ErrorMessage.join('; ')
        : data.ErrorMessage;

      console.error('OCR.space processing error:', { detail, errorCode: data.ErrorCode });

      return res.status(422).json({
        error: detail || data.ErrorDetails || 'OCR.space could not process this receipt.'
      });
    }

    const rawText = (data.ParsedResults || [])
      .map(result => result.ParsedText || '')
      .join('\n')
      .trim();

    if (!rawText) {
      return res.status(422).json({
        error: 'OCR.space did not detect readable text. Try a clearer, well-lit image.'
      });
    }

    console.log('========== OCR RAW TEXT ==========');
    console.log(rawText);
    console.log('========== END OCR RAW TEXT ==========');

    const parsed = parseReceiptText(rawText);

    return res.json({
      ...parsed,
      rawText,
      provider: 'ocr.space'
    });
  } catch (error) {
    console.error('OCR.space receipt scan failed:', error.message);

    if (error.name === 'TimeoutError' || error.name === 'AbortError') {
      return res.status(504).json({ error: 'OCR.space request timed out. Please try again.' });
    }

    return res.status(502).json({
      error: 'Could not connect to OCR.space. Check your internet connection and try again.'
    });
  }
});

// -------------------- SHOP / LEDGER APIs --------------------

app.use('/api/shops', requireDB, requireAuth, requireRole('merchant'));

app.get('/api/shops/:id/customers', async (req, res) => {
  try {
    const shopId = Number(req.params.id);

    const shop = await req.db.collection('shops').findOne({
      id: shopId,
      ownerId: req.user._id
    });

    if (!shop) {
      return res.status(404).json({ error: 'Shop not found.' });
    }

    const customers = await req.db.collection('users')
      .find(
        { role: 'customer', shopId },
        { projection: { fullName: 1, username: 1, email: 1, inviteCode: 1, inviteCodes: 1, createdAt: 1 } }
      )
      .sort({ fullName: 1 })
      .toArray();

    const result = customers.map(customer => {
      const transactions = (shop.transactions || []).filter(
        transaction => String(transaction.customerId || '') === String(customer._id)
      );

      const billed = transactions
        .filter(transaction => !transaction.isPayment)
        .reduce((sum, transaction) => sum + Number(transaction.total || 0), 0);

      const paid = transactions
        .filter(transaction => transaction.isPayment)
        .reduce((sum, transaction) => sum + Number(transaction.total || 0), 0);

      return {
        id: String(customer._id),
        fullName: customer.fullName,
        username: customer.username,
        email: customer.email,
        inviteCode: customer.inviteCode || (customer.inviteCodes && customer.inviteCodes[0]) || null,
        totalBilled: billed,
        totalPaid: paid,
        outstanding: Math.max(0, billed - paid)
      };
    });

    res.json({ customers: result });
  } catch (error) {
    console.error('Customer list error:', error.message);
    res.status(500).json({ error: 'Could not load customers.' });
  }
});

app.get('/api/shops', async (req, res) => {
  try {
    const shops = await req.db.collection('shops')
      .find({ ownerId: req.user._id })
      .sort({ createdAt: -1 })
      .toArray();

    res.json({ shops, isLiveDB: true });
  } catch (error) {
    console.error('Shop list error:', error.message);
    res.status(500).json({ error: 'Unable to load shops.' });
  }
});

app.post('/api/shops', async (req, res) => {
  try {
    const name = String(req.body?.name || '').trim();

    if (!name) {
      return res.status(400).json({ error: 'Shop name is required.' });
    }

    const shop = {
      id: Date.now(),
      ownerId: req.user._id,
      name,
      transactions: [],
      createdAt: new Date()
    };

    await req.db.collection('shops').insertOne(shop);

    res.status(201).json({ shop, isLiveDB: true });
  } catch (error) {
    console.error('Shop creation error:', error.message);
    res.status(500).json({ error: 'Unable to create shop.' });
  }
});

app.put('/api/shops/:id', async (req, res) => {
  try {
    const shopId = Number(req.params.id);
    const name = String(req.body?.name || '').trim();

    if (!name) {
      return res.status(400).json({ error: 'Shop name is required.' });
    }

    const result = await req.db.collection('shops').findOneAndUpdate(
      { id: shopId, ownerId: req.user._id },
      { $set: { name, updatedAt: new Date() } },
      { returnDocument: 'after' }
    );

    const updatedShop = result?.value ?? result;
    if (!updatedShop) {
      return res.status(404).json({ error: 'Shop not found.' });
    }

    await req.db.collection('users').updateMany(
      { role: 'customer', shopId },
      { $set: { shopName: name } }
    );

    await req.db.collection('invitations').updateMany(
      { shopId, ownerId: req.user._id },
      { $set: { shopName: name } }
    );

    res.json({ shop: updatedShop, isLiveDB: true });
  } catch (error) {
    console.error('Shop update error:', error.message);
    res.status(500).json({ error: 'Unable to update shop.' });
  }
});

app.delete('/api/shops/:id', async (req, res) => {
  try {
    const result = await req.db.collection('shops').deleteOne({
      id: Number(req.params.id),
      ownerId: req.user._id
    });

    if (!result.deletedCount) {
      return res.status(404).json({ error: 'Shop not found.' });
    }

    res.json({ success: true, id: Number(req.params.id) });
  } catch (error) {
    console.error('Shop deletion error:', error.message);
    res.status(500).json({ error: 'Unable to delete shop.' });
  }
});

app.post('/api/shops/:id/transactions', async (req, res) => {
  try {
    const { date, items, total, notes, isPayment, customerId } = req.body || {};

    const amount = Number(total);
    const shopId = Number(req.params.id);

    if (!Number.isFinite(amount) || amount < 0) {
      return res.status(400).json({ error: 'Enter a valid transaction amount.' });
    }

    const shopBefore = await req.db.collection('shops').findOne({
      id: shopId,
      ownerId: req.user._id
    });

    if (!shopBefore) {
      return res.status(404).json({ error: 'Shop not found.' });
    }

    let linkedCustomerId = null;
    let linkedCustomerName = null;

    if (customerId) {
      let customer = null;
      const customerIdStr = String(customerId).trim();

      if (ObjectId.isValid(customerIdStr)) {
        customer = await req.db.collection('users').findOne({
          _id: new ObjectId(customerIdStr),
          role: 'customer'
        });
      }

      if (!customer) {
        customer = await req.db.collection('users').findOne({
          role: 'customer',
          $or: [
            { username: customerIdStr.toLowerCase() },
            { email: customerIdStr.toLowerCase() },
            { inviteCode: customerIdStr.toUpperCase() },
            { inviteCodes: customerIdStr.toUpperCase() }
          ]
        });
      }

      if (!customer) {
        return res.status(400).json({ error: 'Customer was not found.' });
      }

      // Ensure customer has shopId set
      if (!customer.shopId || String(customer.shopId) !== String(shopId)) {
        await req.db.collection('users').updateOne(
          { _id: customer._id },
          { $set: { shopId, shopName: shopBefore.name } }
        );
      }

      linkedCustomerId = String(customer._id);
      linkedCustomerName = customer.fullName;
    }

    const transaction = {
      id: Date.now(),
      date: normalizeDate(date) || todayISO(), // always YYYY-MM-DD
      items: Array.isArray(items) ? items : [],
      total: amount,
      notes: notes || null,
      isPayment: Boolean(isPayment),
      customerId: linkedCustomerId,
      customerName: linkedCustomerName,
      allocations: []
    };

    // Allocate customer payments to the oldest outstanding bills first.
    if (transaction.isPayment && linkedCustomerId) {
      let remaining = amount;

      const customerBills = (shopBefore.transactions || [])
        .filter(item =>
          !item.isPayment && String(item.customerId || '') === linkedCustomerId
        )
        .sort((a, b) => dateKey(a.date).localeCompare(dateKey(b.date)));

      const customerPayments = (shopBefore.transactions || [])
        .filter(item =>
          item.isPayment && String(item.customerId || '') === linkedCustomerId
        );

      for (const bill of customerBills) {
        const alreadyAllocated = customerPayments
          .flatMap(payment => payment.allocations || [])
          .filter(allocation => String(allocation.billId) === String(bill.id))
          .reduce((sum, allocation) => sum + Number(allocation.amount || 0), 0);

        const due = Math.max(0, Number(bill.total || 0) - alreadyAllocated);
        const applied = Math.min(due, remaining);

        if (applied > 0) {
          transaction.allocations.push({
            billId: bill.id,
            amount: Number(applied.toFixed(2))
          });

          remaining = Number((remaining - applied).toFixed(2));
        }

        if (remaining <= 0.009) break;
      }

      if (remaining > 0.009) {
        return res.status(400).json({
          error: `Payment exceeds outstanding balance by ${remaining.toFixed(2)}.`
        });
      }
    }

    const result = await req.db.collection('shops').findOneAndUpdate(
      { id: shopId, ownerId: req.user._id },
      { $push: { transactions: { $each: [transaction], $position: 0 } } },
      { returnDocument: 'after' }
    );

    // Support different MongoDB driver return formats.
    const updatedShop = result?.value ?? result;

    if (!updatedShop) {
      return res.status(404).json({ error: 'Shop not found.' });
    }

    console.log(
      'TXN saved:', transaction.id,
      '| isPayment:', transaction.isPayment,
      '| customerId:', transaction.customerId
    );

    res.status(201).json({ transaction, shop: updatedShop, isLiveDB: true });
  } catch (error) {
    console.error('Transaction save error:', error.message);
    res.status(500).json({ error: 'Unable to save transaction.' });
  }
});

// Assign, change, or unassign the customer of an existing bill.
// PATCH /api/shops/:shopId/transactions/:txnId/customer   body: { "customerId": "<user id>" | "" }
app.patch('/api/shops/:shopId/transactions/:txnId/customer', async (req, res) => {
  try {
    const shopId = Number(req.params.shopId);
    const txnId = Number(req.params.txnId);
    const customerIdStr = String(req.body?.customerId || '').trim();

    const shop = await req.db.collection('shops').findOne({
      id: shopId,
      ownerId: req.user._id
    });

    if (!shop) {
      return res.status(404).json({ error: 'Shop not found.' });
    }

    const txn = (shop.transactions || []).find(t => t.id === txnId);

    if (!txn) {
      return res.status(404).json({ error: 'Bill not found.' });
    }

    if (txn.isPayment) {
      return res.status(400).json({ error: 'Payments cannot be reassigned.' });
    }

    if (!customerIdStr) {
      const unassignRes = await req.db.collection('shops').findOneAndUpdate(
        { id: shopId, ownerId: req.user._id, 'transactions.id': txnId },
        { $set: { 'transactions.$.customerId': null, 'transactions.$.customerName': null } },
        { returnDocument: 'after' }
      );
      const updatedShop = unassignRes?.value ?? unassignRes;
      return res.json({ success: true, txnId, customerId: null, customerName: null, shop: updatedShop });
    }

    let customer = null;

    if (ObjectId.isValid(customerIdStr)) {
      customer = await req.db.collection('users').findOne({
        _id: new ObjectId(customerIdStr),
        role: 'customer'
      });
    }

    if (!customer) {
      customer = await req.db.collection('users').findOne({
        role: 'customer',
        $or: [
          { username: customerIdStr.toLowerCase() },
          { email: customerIdStr.toLowerCase() },
          { inviteCode: customerIdStr.toUpperCase() }
        ]
      });
    }

    if (!customer) {
      return res.status(400).json({ error: 'Customer was not found.' });
    }

    if (!customer.shopId || String(customer.shopId) !== String(shopId)) {
      await req.db.collection('users').updateOne(
        { _id: customer._id },
        { $set: { shopId, shopName: shop.name } }
      );
    }

    const updateRes = await req.db.collection('shops').findOneAndUpdate(
      { id: shopId, ownerId: req.user._id, 'transactions.id': txnId },
      { $set: { 'transactions.$.customerId': String(customer._id), 'transactions.$.customerName': customer.fullName } },
      { returnDocument: 'after' }
    );
    const updatedShop = updateRes?.value ?? updateRes;

    res.json({ success: true, txnId, customerId: String(customer._id), customerName: customer.fullName, shop: updatedShop });
  } catch (error) {
    console.error('Assign bill error:', error.message);
    res.status(500).json({ error: 'Could not assign bill to customer.' });
  }
});

// Edit an existing non-payment transaction (items, total, date, notes, customerId).
app.put('/api/shops/:shopId/transactions/:txnId', async (req, res) => {
  try {
    const shopId = Number(req.params.shopId);
    const txnId = Number(req.params.txnId);
    const { date, items, total, notes, customerId } = req.body || {};

    const amount = Number(total);
    if (!Number.isFinite(amount) || amount < 0) {
      return res.status(400).json({ error: 'Enter a valid transaction amount.' });
    }

    const shop = await req.db.collection('shops').findOne({
      id: shopId,
      ownerId: req.user._id
    });

    if (!shop) {
      return res.status(404).json({ error: 'Shop not found.' });
    }

    const existing = (shop.transactions || []).find(t => t.id === txnId);
    if (!existing) {
      return res.status(404).json({ error: 'Transaction not found.' });
    }
    if (existing.isPayment) {
      return res.status(400).json({ error: 'Payment records cannot be edited directly.' });
    }

    let linkedCustomerId = null;
    let linkedCustomerName = null;
    if (customerId) {
      const custStr = String(customerId).trim();
      if (ObjectId.isValid(custStr)) {
        const customer = await req.db.collection('users').findOne({
          _id: new ObjectId(custStr),
          role: 'customer'
        });
        if (!customer) {
          return res.status(400).json({ error: 'Customer was not found.' });
        }
        linkedCustomerId = String(customer._id);
        linkedCustomerName = customer.fullName;
      }
    }

    const updateRes = await req.db.collection('shops').findOneAndUpdate(
      { id: shopId, ownerId: req.user._id, 'transactions.id': txnId },
      {
        $set: {
          'transactions.$.date': normalizeDate(date) || existing.date || todayISO(),
          'transactions.$.items': Array.isArray(items) ? items : existing.items,
          'transactions.$.total': amount,
          'transactions.$.notes': notes !== undefined ? (notes || null) : existing.notes,
          'transactions.$.customerId': linkedCustomerId,
          'transactions.$.customerName': linkedCustomerName
        }
      },
      { returnDocument: 'after' }
    );

    const updatedShop = updateRes?.value ?? updateRes;
    const updatedTxn = (updatedShop?.transactions || []).find(t => t.id === txnId);

    res.json({ success: true, transaction: updatedTxn, shop: updatedShop });
  } catch (error) {
    console.error('Transaction update error:', error.message);
    res.status(500).json({ error: 'Unable to update transaction.' });
  }
});

app.delete('/api/shops/:shopId/transactions/:txnId', async (req, res) => {
  try {
    const shopId = Number(req.params.shopId);
    const txnId = Number(req.params.txnId);

    const result = await req.db.collection('shops').findOneAndUpdate(
      { id: shopId, ownerId: req.user._id },
      { $pull: { transactions: { id: txnId } } },
      { returnDocument: 'after' }
    );

    const updatedShop = result?.value ?? result;

    if (!updatedShop) {
      return res.status(404).json({ error: 'Shop not found.' });
    }

    res.json({ success: true, txnId, shop: updatedShop });
  } catch (error) {
    console.error('Transaction deletion error:', error.message);
    res.status(500).json({ error: 'Unable to delete transaction.' });
  }
});

// -------------------- ERROR HANDLING --------------------

app.use((error, req, res, next) => {
  console.error('Unhandled API error:', error);
  res.status(500).json({ error: 'Unexpected server error.' });
});

// -------------------- SERVER STARTUP --------------------

async function start() {
  try {
    if (!process.env.MONGODB_URI) {
      throw new Error('MONGODB_URI is missing from the root .env file.');
    }

    const db = await connectDB(process.env.MONGODB_URI);

    if (db) {
      await db.collection('users').createIndex({ email: 1 }, { unique: true });
      await db.collection('users').createIndex({ username: 1 }, { unique: true });
    }

    console.log('OCR API key loaded:', Boolean(process.env.OCR_SPACE_API_KEY));

    app.listen(PORT, () => {
      console.log(`Khatavision API listening on http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error('Server startup failed:', error.message);
    process.exit(1);
  }
}

start();