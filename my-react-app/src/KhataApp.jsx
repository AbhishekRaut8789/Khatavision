import { useState, useRef, useEffect } from "react";
import DashboardFeatures from "./components/DashboardFeatures.jsx";
import {
  getDBHealth,
  getShopsFromDB,
  createShopInDB,
  deleteShopFromDB,
  addTransactionToDB,
  login as loginAPI,
  signup as signupAPI,
  customerLogin as customerLoginAPI,
  getCurrentUser,
  logout as logoutAPI,
  updatePreferencesAPI,
  createInvitation,
  getCustomerDashboard,
  getShopCustomers,
} from "./services/api";

// ── Design tokens ────────────────────────────────────────────────────────────
const T = {
  base: "#F5F7FB",
  card: "#FFFFFF",
  cardUp: "#F8FAFC",
  border: "#E5EAF2",
  gold: "#2563EB",
  goldDim: "#2563EB12",
  goldRim: "#2563EB30",
  text: "#172033",
  muted: "#718096",
  dim: "#CBD5E1",
  green: "#15966A",
  greenDim: "#15966A12",
  red: "#DC5252",
  redDim: "#DC525212",
};

// ── Currency settings ─────────────────────────────────────────────────────────
const COUNTRIES = [
  { country: "India", code: "IN", currency: "INR", locale: "en-IN" },
  { country: "United States", code: "US", currency: "USD", locale: "en-US" },
  { country: "United Kingdom", code: "GB", currency: "GBP", locale: "en-GB" },
  { country: "Germany", code: "DE", currency: "EUR", locale: "de-DE" },
  { country: "France", code: "FR", currency: "EUR", locale: "fr-FR" },
  { country: "Italy", code: "IT", currency: "EUR", locale: "it-IT" },
  { country: "Spain", code: "ES", currency: "EUR", locale: "es-ES" },
  { country: "Japan", code: "JP", currency: "JPY", locale: "ja-JP" },
  { country: "United Arab Emirates", code: "AE", currency: "AED", locale: "en-AE" },
  { country: "Saudi Arabia", code: "SA", currency: "SAR", locale: "ar-SA" },
  { country: "Canada", code: "CA", currency: "CAD", locale: "en-CA" },
  { country: "Australia", code: "AU", currency: "AUD", locale: "en-AU" },
  { country: "Singapore", code: "SG", currency: "SGD", locale: "en-SG" },
  { country: "China", code: "CN", currency: "CNY", locale: "zh-CN" },
  { country: "South Africa", code: "ZA", currency: "ZAR", locale: "en-ZA" },
  { country: "Brazil", code: "BR", currency: "BRL", locale: "pt-BR" },
  { country: "Mexico", code: "MX", currency: "MXN", locale: "es-MX" },
  { country: "Bangladesh", code: "BD", currency: "BDT", locale: "bn-BD" },
  { country: "Nepal", code: "NP", currency: "NPR", locale: "ne-NP" },
  { country: "Pakistan", code: "PK", currency: "PKR", locale: "en-PK" },
];

// India (₹) is the default everywhere. The user can change it from the dropdown.
const DEFAULT_COUNTRY = COUNTRIES[0];
const countryFromCode = (code) => COUNTRIES.find((c) => c.code === code) || DEFAULT_COUNTRY;

const moneyFmt = (n, currency = "INR", locale) => {
  const country = COUNTRIES.find((c) => c.currency === currency && (!locale || c.locale === locale));
  const activeLocale = locale || country?.locale || "en-IN";
  try {
    return new Intl.NumberFormat(activeLocale, { style: "currency", currency, currencyDisplay: "symbol", minimumFractionDigits: currency === "JPY" ? 0 : 2, maximumFractionDigits: currency === "JPY" ? 0 : 2 }).format(Number(n || 0));
  } catch {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(Number(n || 0));
  }
};

const dateFmt = (d) => {
  try {
    const parsed = new Date(d);
    if (isNaN(parsed)) return d ?? "Today";
    return parsed.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  } catch { return d ?? "Today"; }
};

const safe = (n) => Number(n) || 0;
const todayISO = () => new Date().toISOString().slice(0, 10);

// ── Shared UI pieces (render functions, not components, to avoid re-mount issues)
const renderHeader = (title, sub, onBack) => (
  <div style={{
    background: T.card, borderBottom: `1px solid ${T.border}`,
    padding: "14px clamp(18px, 4vw, 40px)", display: "flex", alignItems: "center", gap: 12,
    position: "sticky", top: 0, zIndex: 10, width: "100%",
  }}>
    {onBack && (
      <button onClick={onBack} aria-label="Go back" style={{
        background: "none", border: "none", color: T.gold,
        fontSize: 22, cursor: "pointer", padding: "0 6px 0 0", lineHeight: 1,
      }}>←</button>
    )}
    <div>
      {sub && <div style={{ fontSize: 11, color: T.muted, marginBottom: 2, fontWeight: 500 }}>{sub}</div>}
      <div style={{ fontSize: 17, fontWeight: 700, color: T.text, letterSpacing: -0.3 }}>{title}</div>
    </div>
  </div>
);

// ── Main App ─────────────────────────────────────────────────────────────────
export default function UddhariApp() {
  const [shops, setShops] = useState([]);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [currentUser, setCurrentUser] = useState("Merchant");
  const [currentRole, setCurrentRole] = useState("merchant");
  const [customerData, setCustomerData] = useState(null);
  const [customerRefreshing, setCustomerRefreshing] = useState(false);
  const [expandedBillId, setExpandedBillId] = useState(null);
  const [generatedInvite, setGeneratedInvite] = useState("");
  const [shopCustomers, setShopCustomers] = useState([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [customerLoadError, setCustomerLoadError] = useState("");
  const [inviteMessage, setInviteMessage] = useState("");
  const [loginForm, setLoginForm] = useState({ username: "", password: "" });
  const [loginError, setLoginError] = useState("");
  const [authView, setAuthView] = useState("login"); // "login" | "signup"
  const [authRoleTab, setAuthRoleTab] = useState("merchant"); // "merchant" | "customer"
  const [customerLoginForm, setCustomerLoginForm] = useState({ inviteCode: "", fullName: "" });
  const [customerLoginError, setCustomerLoginError] = useState("");
  const [customerLoginNeedsName, setCustomerLoginNeedsName] = useState(false);
  const [customerLoginLoading, setCustomerLoginLoading] = useState(false);
  const [billFilter, setBillFilter] = useState("all"); // "all" | "unpaid" | "paid"
  const [copiedCode, setCopiedCode] = useState("");
  const [udharModal, setUdharModal] = useState({
    open: false,
    customer: null,
    amount: "",
    item: "",
    notes: "",
    date: todayISO(),
    saving: false,
    error: ""
  });
  const [signupForm, setSignupForm] = useState({ fullName: "", username: "", email: "", password: "", confirmPassword: "", role: "merchant", inviteCode: "" });
  const [signupError, setSignupError] = useState("");
  const [signupSuccess, setSignupSuccess] = useState(false);
  const [showSignupPw, setShowSignupPw] = useState(false);
  const [showLoginPw, setShowLoginPw] = useState(false);
  const [screen, setScreen] = useState("home");
  const [selId, setSelId] = useState(null);
  const [scanData, setScanData] = useState(null);
  const [error, setError] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [newName, setNewName] = useState("");
  const [processing, setProcessing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dbStatus, setDbStatus] = useState({ isConnected: false, state: "checking" });
  const [currencyCountry, setCurrencyCountry] = useState(DEFAULT_COUNTRY);
  const [currencySaving, setCurrencySaving] = useState(false);
  const [currencyMessage, setCurrencyMessage] = useState("");
  const formatMoney = (amount) => moneyFmt(amount, currencyCountry.currency, currencyCountry.locale);

  const changeCountry = async (code) => {
    const selected = COUNTRIES.find((c) => c.code === code);
    if (!selected) return;
    setCurrencyCountry(selected);
    setCurrencyMessage("");
    setCurrencySaving(true);
    try {
      await updatePreferencesAPI({ countryCode: selected.code, currency: selected.currency, locale: selected.locale });
      setCurrencyMessage("Currency preference saved");
    } catch (err) {
      setCurrencyMessage(`Could not save preference: ${err.message}`);
    } finally { setCurrencySaving(false); }
  };
  const fileRef = useRef(null);

  // Restore the authenticated server session; never trust browser-stored login flags.
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const session = await getCurrentUser();
        if (!active) return;
        const role = session.user.role || "merchant";
        setCurrentUser(session.user.fullName || session.user.username);
        setCurrentRole(role);
        // Set currency BEFORE the customer branch so customers also see the saved currency.
        setCurrencyCountry(countryFromCode(session.user.countryCode));
        setIsLoggedIn(true);

        if (role === "customer") {
          const customer = await getCustomerDashboard();
          if (active) setCustomerData(customer);
          return;
        }

        const [health, data] = await Promise.all([getDBHealth(), getShopsFromDB()]);
        if (!active) return;
        setDbStatus(health?.database || { isConnected: false, state: "offline" });
        setShops(data?.shops || []);
      } catch {
        if (active) { setIsLoggedIn(false); setShops([]); }
      }
    })();
    return () => { active = false; };
  }, []);

  // Customers see money in their shop's currency.
  useEffect(() => {
    if (customerData?.countryCode) {
      setCurrencyCountry(countryFromCode(customerData.countryCode));
    }
  }, [customerData]);

  const shop = shops.find((s) => s.id === selId);
  const shopSum = (s) => (s.transactions || []).reduce((a, t) => a + (t.isPayment ? -t.total : t.total || 0), 0);
  const grandTotal = shops.reduce((a, s) => a + shopSum(s), 0);
  const totalReceipts = shops.reduce((a, s) => a + (s.transactions ? s.transactions.length : 0), 0);
  const totalItems = shops.reduce((a, s) => a + (s.transactions || []).reduce((b, t) => b + (t.items ? t.items.length : 0), 0), 0);

  const goShop = async (id) => {
    setSelId(id); setScreen("shop"); setError(""); setSelectedCustomerId(""); setCustomerLoadError("");
    try {
      const data = await getShopCustomers(id);
      setShopCustomers(data.customers || []);
    } catch (err) {
      setShopCustomers([]);
      setCustomerLoadError(err.message);
    }
  };

  const addShop = async () => {
    if (!newName.trim()) return;
    const shopName = newName.trim();
    const tempId = Date.now();
    const tempShop = { id: tempId, name: shopName, transactions: [] };
    setShops((p) => [...p, tempShop]);
    setNewName("");
    setShowAdd(false);

    if (dbStatus.isConnected) {
      try {
        const res = await createShopInDB(shopName);
        if (res?.shop) {
          setShops((p) => p.map((s) => s.id === tempId ? res.shop : s));
        }
      } catch (err) {
        setShops((p) => p.filter((s) => s.id !== tempId));
        window.alert(err.message || "Could not create the shop.");
      }
    }
  };

  const deleteShop = async (id, e) => {
    e.stopPropagation();
    if (window.confirm("Are you sure you want to delete this shop and all its ledger history?")) {
      try {
        if (dbStatus.isConnected) await deleteShopFromDB(id);
        setShops((p) => p.filter((s) => s.id !== id));
      } catch (err) {
        window.alert(err.message || "Could not delete the shop.");
      }
    }
  };

  const handleLogout = async () => {
    try { await logoutAPI(); } finally {
      setIsLoggedIn(false); setCurrentUser("Merchant"); setCurrentRole("merchant"); setCustomerData(null); setShops([]); setScreen("home");
    }
  };

  const refreshCustomerDashboard = async () => {
    setCustomerRefreshing(true);
    try { setCustomerData(await getCustomerDashboard()); } catch (err) { window.alert(err.message || "Could not refresh."); }
    setCustomerRefreshing(false);
  };

  const handleScan = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) { setError("Please choose an image smaller than 8 MB."); return; }
    setError("");
    setProcessing(true);
    setScreen("scanning");

    try {
      const base64 = await new Promise((res, rej) => {
        const reader = new FileReader();
        reader.onload = () => res(reader.result.split(",")[1]);
        reader.onerror = rej;
        reader.readAsDataURL(file);
      });
      const imageUrl = URL.createObjectURL(file);

      const response = await fetch("/api/receipts/scan", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: base64, mimeType: file.type || "image/jpeg" }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Receipt scanning failed.");
      const parsed = result;
      console.log("OCR PARSED RESPONSE:", parsed);

      if (!parsed.items || parsed.items.length === 0) {
        parsed.items = [{ name: "", qty: 1, price: 0 }];
      }

      setScanData({ ...parsed, imageUrl });
      setScreen("confirm");
    } catch (err) {
      setError(err?.message || "Could not read the receipt. Check your connection or API key.");
      setScreen("shop");
    }

    setProcessing(false);
    if (fileRef.current) fileRef.current.value = "";
  };

  const updItem = (i, f, v) =>
    setScanData((d) => ({
      ...d,
      items: d.items.map((it, idx) =>
        idx === i ? { ...it, [f]: f === "name" ? v : parseFloat(v) || 0 } : it
      ),
    }));

  const delItem = (i) => setScanData((d) => ({ ...d, items: d.items.filter((_, idx) => idx !== i) }));
  const addItem = () => setScanData((d) => ({ ...d, items: [...(d.items ?? []), { name: "", qty: 1, price: 0 }] }));

  // Saves to the server FIRST. Errors are shown instead of being silently ignored.
  const confirmSave = async () => {
    if (!scanData || saving) return;

    const validItems = (scanData.items ?? [])
      .filter((it) => it.name && it.name.trim())
      .map((it) => ({ name: it.name.trim(), qty: safe(it.qty) || 1, price: safe(it.price) }));

    if (!validItems.length) {
      window.alert("Add at least one item with a name.");
      return;
    }

    if (shopCustomers.length > 0 && !selectedCustomerId) {
      const ok = window.confirm(
        "No customer is selected.\n\nThis bill will NOT appear in any customer's dashboard.\n\nSave it as a general sale?"
      );
      if (!ok) return;
    }

    const total = validItems.reduce((s, it) => s + it.qty * it.price, 0);

    const txn = {
      date: scanData.date || todayISO(), // the server converts it to YYYY-MM-DD
      items: validItems,
      total,
      notes: scanData.notes || null,
      isPayment: false,
      customerId: selectedCustomerId || null,
    };

    setSaving(true);
    try {
      const result = await addTransactionToDB(selId, txn);
      if (result?.shop) {
        setShops((p) => p.map((s) => (s.id === selId ? result.shop : s)));
      }
    } catch (err) {
      setSaving(false);
      window.alert(err.message || "Bill was not saved to the server.");
      return;
    }
    setSaving(false);

    setScanData(null);
    setSelectedCustomerId("");
    setScreen("shop");

    try {
      const data = await getShopCustomers(selId);
      setShopCustomers(data.customers || []);
    } catch { /* customer list refresh is optional */ }
  };

  // Assign an existing (old) bill to a customer. Uses PATCH /api/shops/:shopId/transactions/:txnId/customer
  const assignBill = async (txnId, customerId) => {
    if (!customerId) return;
    try {
      const res = await fetch(`/api/shops/${selId}/transactions/${txnId}/customer`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customerId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not assign the bill.");

      const [shopsData, custData] = await Promise.all([getShopsFromDB(), getShopCustomers(selId)]);
      setShops(shopsData?.shops || []);
      setShopCustomers(custData.customers || []);
      setError("Bill assigned to customer.");
    } catch (err) {
      setError(err.message || "Could not assign the bill.");
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    const identifier = loginForm.username.trim();
    const password = loginForm.password;
    if (!identifier || !password) { setLoginError("Please enter username/email and password."); return; }
    try {
      const result = await loginAPI(identifier, password);
      const role = result.user.role || "merchant";
      setLoginError("");
      setCurrentUser(result.user.fullName || result.user.username);
      setCurrentRole(role);
      setCurrencyCountry(countryFromCode(result.user.countryCode));
      setIsLoggedIn(true);
      setScreen("home");
      if (role === "customer") {
        setCustomerData(await getCustomerDashboard());
        setShops([]);
      } else {
        const [health, data] = await Promise.all([getDBHealth(), getShopsFromDB()]);
        setDbStatus(health?.database || { isConnected: false, state: "offline" });
        setShops(data?.shops || []);
      }
    } catch (err) { setLoginError(err.message || "Unable to sign in. Check the server and database."); }
  };

  const handleCustomerLogin = async (e) => {
    if (e) e.preventDefault();
    const code = (customerLoginForm.inviteCode || "").trim().toUpperCase();
    const name = (customerLoginForm.fullName || "").trim();
    if (!code) {
      setCustomerLoginError("Please enter your invitation code.");
      return;
    }
    setCustomerLoginLoading(true);
    setCustomerLoginError("");
    try {
      const result = await customerLoginAPI(code, name);
      const role = result.user.role || "customer";
      setCurrentUser(result.user.fullName || result.user.username);
      setCurrentRole(role);
      setCurrencyCountry(countryFromCode(result.user.countryCode));
      setIsLoggedIn(true);
      setScreen("home");
      setCustomerData(await getCustomerDashboard());
      setShops([]);
    } catch (err) {
      if (err.message && (err.message.toLowerCase().includes("enter your name") || err.message.toLowerCase().includes("activate"))) {
        setCustomerLoginNeedsName(true);
      }
      setCustomerLoginError(err.message || "Unable to sign in with invite code.");
    } finally {
      setCustomerLoginLoading(false);
    }
  };

  const handleSignup = async (e) => {
    e.preventDefault();
    const { fullName, username, email, password, confirmPassword, role, inviteCode: customerInvite } = signupForm;
    if (!fullName.trim()) { setSignupError("Please enter your full name."); return; }
    if (!username.trim() || username.trim().length < 3) { setSignupError("Username must be at least 3 characters."); return; }
    if (!email.trim() || !/^[^@]+@[^@]+\.[^@]+$/.test(email)) { setSignupError("Please enter a valid email address."); return; }
    if (password.length < 8) { setSignupError("Password must be at least 8 characters."); return; }
    if (password !== confirmPassword) { setSignupError("Passwords do not match."); return; }
    setSignupError("");
    try {
      setSignupSuccess(true);
      const initialCountry = DEFAULT_COUNTRY;
      const result = await signupAPI({ fullName, username, email, password, role, inviteCode: customerInvite, countryCode: initialCountry.code, currency: initialCountry.currency, locale: initialCountry.locale });
      const newRole = result.user.role || "merchant";
      setCurrentUser(result.user.fullName || result.user.username);
      setCurrentRole(newRole);
      setCurrencyCountry(countryFromCode(result.user.countryCode));
      setIsLoggedIn(true);
      setScreen("home");
      setSignupSuccess(false);
      if (newRole === "customer") {
        setCustomerData(await getCustomerDashboard());
        setShops([]);
      } else {
        const [health, data] = await Promise.all([getDBHealth(), getShopsFromDB()]);
        setDbStatus(health?.database || { isConnected: false, state: "offline" });
        setShops(data?.shops || []);
      }
    } catch (err) { setSignupSuccess(false); setSignupError(err.message || "Unable to create account."); }
  };

  const pwStrength = (pw) => {
    if (!pw) return 0;
    let score = 0;
    if (pw.length >= 6) score++;
    if (pw.length >= 10) score++;
    if (/[A-Z]/.test(pw)) score++;
    if (/[0-9]/.test(pw)) score++;
    if (/[^A-Za-z0-9]/.test(pw)) score++;
    return score;
  };

  // Shared input style for auth forms
  const authInputStyle = {
    width: "100%", background: T.cardUp, border: `1px solid ${T.border}`,
    borderRadius: 12, padding: "12px 14px", color: T.text,
    outline: "none", boxSizing: "border-box", fontSize: 14, transition: "border-color 0.2s",
  };

  // Shared two-panel auth background
  const authBg = {
    minHeight: "100vh", width: "100%", display: "flex", alignItems: "stretch",
    background: "radial-gradient(ellipse at top left, #eff6ff 0%, #f8fafc 52%, #eef2ff 100%)",
  };

  const authCSS = `
    @keyframes kv-fade-up { from { opacity:0; transform:translateY(18px); } to { opacity:1; transform:translateY(0); } }
    .kv-auth-card { animation: kv-fade-up 0.45s cubic-bezier(.22,.68,0,1.2) both; }
    .kv-auth-input:focus { border-color: ${T.gold} !important; box-shadow: 0 0 0 3px ${T.goldDim}; }
    .kv-btn-gold { transition: transform 0.15s, box-shadow 0.15s; }
    .kv-btn-gold:hover { transform: translateY(-1px); box-shadow: 0 8px 24px ${T.gold}40; }
    .kv-btn-ghost:hover { border-color: ${T.gold}60 !important; color: ${T.gold} !important; }
    .kv-link:hover { color: ${T.gold} !important; }
    .kv-strength-bar { height:4px; border-radius:99px; flex:1; transition:background 0.3s; }
    .kv-auth-panel { display:flex; flex:1; align-items:center; justify-content:center; padding:24px; }
    .kv-auth-brand { display:none; }
    @media(min-width:900px) {
      .kv-auth-brand { display:flex; flex:1; align-items:center; justify-content:center; border-right:1px solid ${T.border}; }
      .kv-auth-panel { flex:1; max-height:100vh; overflow-y:auto; }
    }
  `;

  const renderLogin = () => (
    <div style={authBg}>
      <style>{authCSS}</style>

      {/* Left brand panel – visible on desktop */}
      <div className="kv-auth-brand" style={{ flexDirection: "column", padding: "60px 56px", background: "#eff6ff" }}>
        <div style={{ animation: "kv-fade-up 0.5s both" }}>
          <div style={{ fontSize: 13, letterSpacing: 4, color: T.gold, fontWeight: 700, marginBottom: 20, textTransform: "uppercase" }}>✦ Khatavision</div>
          <div style={{ fontSize: "clamp(2.4rem,4vw,3.4rem)", fontWeight: 900, letterSpacing: -2, color: T.text, lineHeight: 1.1, marginBottom: 20 }}>
            Your digital<br /><span style={{ color: T.gold }}>Khata Vision</span>
          </div>
          <div style={{ fontSize: 15, color: T.muted, lineHeight: 1.7, maxWidth: 340, marginBottom: 40 }}>
            Scan bills with AI, track credit across all your shops, and never lose a receipt again.
          </div>
          {[
            { icon: "", label: "AI Receipt Scanner" },
            { icon: "", label: "Multi-shop Ledger" },
            { icon: "", label: "MongoDB Cloud Sync" },
          ].map(f => (
            <div key={f.label} style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
              <div style={{ width: 36, height: 36, borderRadius: 10, background: T.goldDim, border: `1px solid ${T.goldRim}`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16 }}>{f.icon}</div>
              <span style={{ fontSize: 14, color: T.text, fontWeight: 500 }}>{f.label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Right form panel */}
      <div className="kv-auth-panel">
        <div className="kv-auth-card" style={{ width: "100%", maxWidth: 430, background: T.card, border: `1px solid ${T.border}`, borderRadius: 22, padding: "32px 28px", boxShadow: "0 24px 64px rgba(30,64,175,0.10)" }}>
          
          {/* Tab Selector */}
          <div style={{ display: "flex", background: "#f1f5f9", padding: 4, borderRadius: 12, marginBottom: 22 }}>
            <button
              type="button"
              onClick={() => { setAuthRoleTab("merchant"); setLoginError(""); setCustomerLoginError(""); }}
              style={{
                flex: 1,
                padding: "9px 12px",
                border: 0,
                borderRadius: 9,
                fontSize: 13,
                fontWeight: 700,
                cursor: "pointer",
                background: authRoleTab === "merchant" ? "#fff" : "transparent",
                color: authRoleTab === "merchant" ? T.gold : T.muted,
                boxShadow: authRoleTab === "merchant" ? "0 2px 6px rgba(0,0,0,0.06)" : "none",
                transition: "all 0.15s ease"
              }}>
              🏪 Shopkeeper
            </button>
            <button
              type="button"
              onClick={() => { setAuthRoleTab("customer"); setLoginError(""); setCustomerLoginError(""); }}
              style={{
                flex: 1,
                padding: "9px 12px",
                border: 0,
                borderRadius: 9,
                fontSize: 13,
                fontWeight: 700,
                cursor: "pointer",
                background: authRoleTab === "customer" ? "#fff" : "transparent",
                color: authRoleTab === "customer" ? T.gold : T.muted,
                boxShadow: authRoleTab === "customer" ? "0 2px 6px rgba(0,0,0,0.06)" : "none",
                transition: "all 0.15s ease"
              }}>
              👤 Customer (View Udhar)
            </button>
          </div>

          {authRoleTab === "customer" ? (
            <div>
              <div style={{ textAlign: "center", marginBottom: 22 }}>
                <div style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 52, height: 52, borderRadius: 16, background: "#eff6ff", border: `1px solid ${T.goldRim}`, fontSize: 24, marginBottom: 12 }}>
                  📋
                </div>
                <div style={{ fontSize: 24, fontWeight: 900, letterSpacing: -0.8, color: T.text }}>Customer Portal</div>
                <div style={{ marginTop: 6, color: T.muted, fontSize: 13 }}>Enter your invite code to view your Udhar & bills</div>
              </div>

              <form onSubmit={handleCustomerLogin}>
                <div style={{ marginBottom: 14 }}>
                  <label style={{ display: "block", fontSize: 11, color: T.muted, marginBottom: 7, fontWeight: 600, letterSpacing: 0.5 }}>SHOP INVITATION CODE</label>
                  <input
                    className="kv-auth-input"
                    type="text"
                    autoComplete="off"
                    placeholder="e.g. 8F2A1C90"
                    value={customerLoginForm.inviteCode}
                    onChange={(e) => {
                      setCustomerLoginForm({ ...customerLoginForm, inviteCode: e.target.value.toUpperCase().trim() });
                      setCustomerLoginError("");
                    }}
                    style={{
                      ...authInputStyle,
                      letterSpacing: 2,
                      fontFamily: "monospace",
                      fontSize: 16,
                      fontWeight: 700,
                      textTransform: "uppercase"
                    }}
                  />
                  <div style={{ fontSize: 11, color: T.muted, marginTop: 5 }}>
                    Enter the code provided by your shopkeeper
                  </div>
                </div>

                <div style={{ marginBottom: 18 }}>
                  <label style={{ display: "block", fontSize: 11, color: customerLoginNeedsName ? T.gold : T.muted, marginBottom: 6, fontWeight: 600, letterSpacing: 0.5 }}>
                    YOUR NAME {customerLoginNeedsName ? "(REQUIRED FOR FIRST TIME)" : "(OPTIONAL FOR RETURNING CUSTOMER)"}
                  </label>
                  <input
                    className="kv-auth-input"
                    type="text"
                    autoComplete="name"
                    placeholder="e.g. Raju Sharma"
                    value={customerLoginForm.fullName}
                    onChange={(e) => setCustomerLoginForm({ ...customerLoginForm, fullName: e.target.value })}
                    style={{
                      ...authInputStyle,
                      borderColor: customerLoginNeedsName ? T.gold : T.border
                    }}
                  />
                  <div style={{ fontSize: 11, color: customerLoginNeedsName ? T.gold : T.muted, marginTop: 4 }}>
                    {customerLoginNeedsName ? "Please enter your name so the shopkeeper can recognize your account" : "Needed only on first login with an unused code"}
                  </div>
                </div>

                {customerLoginError && (
                  <div style={{ background: T.redDim, color: T.red, border: `1px solid ${T.red}45`, padding: "10px 12px", borderRadius: 10, fontSize: 12, marginBottom: 16 }}>
                    {customerLoginError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={customerLoginLoading}
                  className="kv-btn-gold"
                  style={{
                    width: "100%",
                    border: "none",
                    borderRadius: 12,
                    background: `linear-gradient(135deg, ${T.gold}, #1d4ed8)`,
                    color: "#fff",
                    padding: "14px 16px",
                    fontWeight: 800,
                    fontSize: 15,
                    cursor: customerLoginLoading ? "wait" : "pointer",
                    marginBottom: 12
                  }}>
                  {customerLoginLoading ? "Checking Code…" : "View My Udhar →"}
                </button>

                <div style={{ background: "#f8fafc", border: `1px solid ${T.border}`, borderRadius: 10, padding: "11px 13px", fontSize: 12, color: T.muted, marginBottom: 16 }}>
                  💡 <b>No password needed:</b> Customers can use their invite code anytime to check their balance, itemised bills, and payment records.
                </div>

                <div style={{ textAlign: "center", fontSize: 13, color: T.muted }}>
                  Are you a shopkeeper?{" "}
                  <button
                    type="button"
                    className="kv-link"
                    onClick={() => { setAuthRoleTab("merchant"); setCustomerLoginError(""); }}
                    style={{ background: "none", border: "none", color: T.gold, fontWeight: 700, cursor: "pointer", fontSize: 13, padding: 0 }}>
                    Switch to Shopkeeper sign in
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <div>
              <div style={{ textAlign: "center", marginBottom: 28 }}>
                <div style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 52, height: 52, borderRadius: 16, background: T.goldDim, border: `1px solid ${T.goldRim}`, fontSize: 26, marginBottom: 14 }}>🏪</div>
                <div style={{ fontSize: 26, fontWeight: 900, letterSpacing: -1, color: T.text }}>Welcome back</div>
                <div style={{ marginTop: 6, color: T.muted, fontSize: 13 }}>Sign in to your Khatavision merchant account</div>
              </div>

              <form onSubmit={handleLogin}>
                <div style={{ marginBottom: 14 }}>
                  <label style={{ display: "block", fontSize: 11, color: T.muted, marginBottom: 7, fontWeight: 600, letterSpacing: 0.5 }}>USERNAME / EMAIL</label>
                  <input className="kv-auth-input" type="text" autoComplete="username"
                    value={loginForm.username} placeholder="e.g. admin or shop@gmail.com"
                    onChange={(e) => setLoginForm({ ...loginForm, username: e.target.value })}
                    style={authInputStyle}
                  />
                </div>

                <div style={{ marginBottom: 18 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 7 }}>
                    <label style={{ fontSize: 11, color: T.muted, fontWeight: 600, letterSpacing: 0.5 }}>PASSWORD</label>
                    <button type="button" onClick={() => setShowLoginPw(p => !p)}
                      style={{ background: "none", border: "none", color: T.muted, fontSize: 11, cursor: "pointer", padding: 0 }}>
                      {showLoginPw ? "Hide" : "Show"}
                    </button>
                  </div>
                  <input className="kv-auth-input" type={showLoginPw ? "text" : "password"} autoComplete="current-password"
                    value={loginForm.password} placeholder="Your password"
                    onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                    style={authInputStyle}
                  />
                </div>

                {loginError && (
                  <div style={{ background: T.redDim, color: T.red, border: `1px solid ${T.red}45`, padding: "10px 12px", borderRadius: 10, fontSize: 12, marginBottom: 16 }}>
                    {loginError}
                  </div>
                )}

                <button type="submit" className="kv-btn-gold"
                  style={{ width: "100%", border: "none", borderRadius: 12, background: `linear-gradient(135deg, ${T.gold}, #1d4ed8)`, color: "#fff", padding: "14px 16px", fontWeight: 800, fontSize: 15, cursor: "pointer", marginBottom: 14 }}>
                  Merchant Sign In →
                </button>

                <div style={{ textAlign: "center", fontSize: 13, color: T.muted, marginBottom: 10 }}>
                  Don't have an account?{" "}
                  <button type="button" className="kv-link"
                    onClick={() => { setAuthView("signup"); setLoginError(""); }}
                    style={{ background: "none", border: "none", color: T.gold, fontWeight: 700, cursor: "pointer", fontSize: 13, padding: 0 }}>
                    Create account
                  </button>
                </div>

                <div style={{ textAlign: "center", fontSize: 13, color: T.muted, borderTop: `1px solid ${T.border}`, paddingTop: 12 }}>
                  Are you a customer?{" "}
                  <button type="button" className="kv-link"
                    onClick={() => { setAuthRoleTab("customer"); setLoginError(""); }}
                    style={{ background: "none", border: "none", color: T.gold, fontWeight: 700, cursor: "pointer", fontSize: 13, padding: 0 }}>
                    Login with Invite Code to view Udhar →
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  const renderSignup = () => {
    const strength = pwStrength(signupForm.password);
    const strengthLabels = ["", "Weak", "Fair", "Good", "Strong", "Very Strong"];
    const strengthColors = [T.border, T.red, "#e0851a", "#d4c010", T.green, T.green];
    return (
      <div style={authBg}>
        <style>{authCSS}</style>

        {/* Left brand panel */}
        <div className="kv-auth-brand" style={{ flexDirection: "column", padding: "60px 56px", background: "#eff6ff" }}>
          <div style={{ animation: "kv-fade-up 0.5s both" }}>
            <div style={{ fontSize: 13, letterSpacing: 4, color: T.gold, fontWeight: 700, marginBottom: 20, textTransform: "uppercase" }}>✦ Khatavision</div>
            <div style={{ fontSize: "clamp(2.4rem,4vw,3.4rem)", fontWeight: 900, letterSpacing: -2, color: T.text, lineHeight: 1.1, marginBottom: 20 }}>
              Start tracking<br /><span style={{ color: T.gold }}>for free</span>
            </div>
            <div style={{ fontSize: 15, color: T.muted, lineHeight: 1.7, maxWidth: 340, marginBottom: 40 }}>
              Join shopkeepers who have digitised their Khata with AI-powered receipt scanning.
            </div>
            {[
              { icon: "", label: "Secure & private — your data stays yours" },
              { icon: "", label: "Real-time credit overview across all shops" },
              { icon: "", label: "AI extracts items from  bills" },
            ].map(f => (
              <div key={f.label} style={{ display: "flex", alignItems: "flex-start", gap: 12, marginBottom: 16 }}>
                <div style={{ width: 36, height: 36, borderRadius: 10, background: T.goldDim, border: `1px solid ${T.goldRim}`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16, flexShrink: 0 }}>{f.icon}</div>
                <span style={{ fontSize: 13, color: T.muted, lineHeight: 1.5, paddingTop: 2 }}>{f.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Right form panel */}
        <div className="kv-auth-panel">
          <div className="kv-auth-card" style={{ width: "100%", maxWidth: 440, background: T.card, border: `1px solid ${T.border}`, borderRadius: 22, padding: "32px 28px", boxShadow: "0 24px 64px rgba(30,64,175,0.10)" }}>

            {signupSuccess ? (
              <div style={{ textAlign: "center", padding: "48px 0" }}>
                <div style={{ fontSize: 60, marginBottom: 16 }}></div>
                <div style={{ fontSize: 22, fontWeight: 800, color: T.text, marginBottom: 8 }}>Account created!</div>
                <div style={{ fontSize: 14, color: T.muted }}>Logging you in…</div>
              </div>
            ) : (
              <>
                <div style={{ textAlign: "center", marginBottom: 22 }}>
                  <div style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 52, height: 52, borderRadius: 16, background: T.goldDim, border: `1px solid ${T.goldRim}`, fontSize: 26, marginBottom: 12 }}>✨</div>
                  <div style={{ fontSize: 24, fontWeight: 900, letterSpacing: -0.8, color: T.text }}>Create account</div>
                  <div style={{ marginTop: 6, color: T.muted, fontSize: 13 }}>Join Khatavision — it's free</div>
                </div>

                <form onSubmit={handleSignup}>
                  <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
                    {[{ value: "merchant", label: "Shopkeeper" }, { value: "customer", label: "Customer" }].map(option =>
                      <button key={option.value} type="button" onClick={() => setSignupForm({ ...signupForm, role: option.value })}
                        style={{ flex: 1, padding: 10, borderRadius: 10, border: `1px solid ${signupForm.role === option.value ? T.gold : T.border}`, background: signupForm.role === option.value ? T.goldDim : T.card, color: T.text, fontWeight: 700, cursor: "pointer" }}>
                        {option.label}
                      </button>)}
                  </div>
                  {signupForm.role === "customer" && (
                    <div style={{ marginBottom: 14, background: "#ecfdf5", border: "1px solid #a7f3d0", padding: "10px 12px", borderRadius: 10, fontSize: 12 }}>
                      <div style={{ color: "#065f46", fontWeight: 700, marginBottom: 4 }}>💡 Instant Login Available!</div>
                      <div style={{ color: "#047857" }}>
                        Have an invite code? You can log in directly without setting a password:
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setAuthView("login");
                          setAuthRoleTab("customer");
                          if (signupForm.inviteCode) {
                            setCustomerLoginForm(prev => ({ ...prev, inviteCode: signupForm.inviteCode }));
                          }
                        }}
                        style={{ marginTop: 6, border: 0, background: "#059669", color: "#fff", padding: "5px 12px", borderRadius: 6, fontWeight: 700, cursor: "pointer", fontSize: 11 }}>
                        Go to Customer Login →
                      </button>
                    </div>
                  )}
                  {signupForm.role === "customer" && (
                    <div style={{ marginBottom: 12 }}>
                      <label style={{ display: "block", fontSize: 11, color: T.muted, marginBottom: 6, fontWeight: 600 }}>SHOP INVITATION CODE</label>
                      <input className="kv-auth-input" value={signupForm.inviteCode}
                        onChange={e => setSignupForm({ ...signupForm, inviteCode: e.target.value.toUpperCase() })}
                        placeholder="Enter code from shopkeeper" style={authInputStyle} />
                    </div>
                  )}
                  {/* Full Name */}
                  <div style={{ marginBottom: 12 }}>
                    <label style={{ display: "block", fontSize: 11, color: T.muted, marginBottom: 6, fontWeight: 600, letterSpacing: 0.5 }}>FULL NAME</label>
                    <input className="kv-auth-input" type="text" autoComplete="name" placeholder="e.g. Raju Sharma"
                      value={signupForm.fullName}
                      onChange={e => setSignupForm({ ...signupForm, fullName: e.target.value })}
                      style={authInputStyle}
                    />
                  </div>

                  {/* Username + Email row */}
                  <div style={{ display: "flex", gap: 10, marginBottom: 12 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <label style={{ display: "block", fontSize: 11, color: T.muted, marginBottom: 6, fontWeight: 600, letterSpacing: 0.5 }}>USERNAME</label>
                      <input className="kv-auth-input" type="text" autoComplete="username" placeholder="min. 3 chars"
                        value={signupForm.username}
                        onChange={e => setSignupForm({ ...signupForm, username: e.target.value.toLowerCase().replace(/\s/g, "") })}
                        style={authInputStyle}
                      />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <label style={{ display: "block", fontSize: 11, color: T.muted, marginBottom: 6, fontWeight: 600, letterSpacing: 0.5 }}>EMAIL</label>
                      <input className="kv-auth-input" type="email" autoComplete="email" placeholder="you@example.com"
                        value={signupForm.email}
                        onChange={e => setSignupForm({ ...signupForm, email: e.target.value })}
                        style={authInputStyle}
                      />
                    </div>
                  </div>

                  {/* Password */}
                  <div style={{ marginBottom: 8 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                      <label style={{ fontSize: 11, color: T.muted, fontWeight: 600, letterSpacing: 0.5 }}>PASSWORD</label>
                      <button type="button" onClick={() => setShowSignupPw(p => !p)}
                        style={{ background: "none", border: "none", color: T.muted, fontSize: 11, cursor: "pointer", padding: 0 }}>
                        {showSignupPw ? "Hide" : "Show"}
                      </button>
                    </div>
                    <input className="kv-auth-input" autoComplete="new-password" placeholder="min. 8 characters"
                      type={showSignupPw ? "text" : "password"}
                      value={signupForm.password}
                      onChange={e => setSignupForm({ ...signupForm, password: e.target.value })}
                      style={authInputStyle}
                    />
                    {signupForm.password && (
                      <div style={{ marginTop: 7 }}>
                        <div style={{ display: "flex", gap: 4, marginBottom: 4 }}>
                          {[1, 2, 3, 4, 5].map(i => (
                            <div key={i} className="kv-strength-bar"
                              style={{ background: i <= strength ? strengthColors[strength] : T.border }} />
                          ))}
                        </div>
                        <div style={{ fontSize: 11, color: strengthColors[strength] }}>{strengthLabels[strength]}</div>
                      </div>
                    )}
                  </div>

                  {/* Confirm Password */}
                  <div style={{ marginBottom: 16 }}>
                    <label style={{ display: "block", fontSize: 11, color: T.muted, marginBottom: 6, fontWeight: 600, letterSpacing: 0.5 }}>CONFIRM PASSWORD</label>
                    <input className="kv-auth-input" autoComplete="new-password" placeholder="Repeat password"
                      type={showSignupPw ? "text" : "password"}
                      value={signupForm.confirmPassword}
                      onChange={e => setSignupForm({ ...signupForm, confirmPassword: e.target.value })}
                      style={{ ...authInputStyle, borderColor: signupForm.confirmPassword ? (signupForm.confirmPassword === signupForm.password ? T.green : T.red) : T.border }}
                    />
                    {signupForm.confirmPassword && signupForm.confirmPassword === signupForm.password && (
                      <div style={{ fontSize: 11, color: T.green, marginTop: 5 }}>✓ Passwords match</div>
                    )}
                  </div>

                  {signupError && (
                    <div style={{ background: T.redDim, color: T.red, border: `1px solid ${T.red}45`, padding: "10px 12px", borderRadius: 10, fontSize: 12, marginBottom: 14 }}>
                      ⚠ {signupError}
                    </div>
                  )}

                  <button type="submit" className="kv-btn-gold"
                    style={{ width: "100%", border: "none", borderRadius: 12, background: `linear-gradient(135deg, ${T.gold}, #1d4ed8)`, color: "#fff", padding: "14px 16px", fontWeight: 800, fontSize: 15, cursor: "pointer", marginBottom: 14 }}>
                    Create Account →
                  </button>

                  <div style={{ textAlign: "center", fontSize: 13, color: T.muted }}>
                    Already have an account?{" "}
                    <button type="button" className="kv-link"
                      onClick={() => { setAuthView("login"); setSignupError(""); setSignupForm({ fullName: "", username: "", email: "", password: "", confirmPassword: "", role: "merchant", inviteCode: "" }); }}
                      style={{ background: "none", border: "none", color: T.gold, fontWeight: 700, cursor: "pointer", fontSize: 13, padding: 0 }}>
                      Sign in
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        </div>
      </div>
    );
  };

  const makeInvite = async (shopId, customerId = null) => {
    try {
      const result = await createInvitation(shopId, customerId);
      setGeneratedInvite(result.code);
      if (result.customerName) {
        setInviteMessage(`Invite code for ${result.customerName}: ${result.code}`);
      } else {
        setInviteMessage(`Code for ${result.shopName} (valid 30 days)`);
      }
      const refreshed = await getShopCustomers(shopId);
      setShopCustomers(refreshed.customers || []);
    } catch (err) { setInviteMessage(err.message); }
  };

  const copyCustomerInvite = (customer, code) => {
    const shop = shops.find(s => s.id === selId);
    const text = `Hello ${customer.fullName}, here is your invite code to view your Udhar and bills for ${shop?.name || 'the shop'} on Khatavision: ${code}`;
    navigator.clipboard?.writeText(text);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(""), 2500);
  };

  const recordCustomerPayment = async (customer) => {
    const raw = window.prompt(`Enter payment received from ${customer.fullName}. The payment will be allocated to their oldest outstanding bills first:`);
    if (raw === null) return;
    const amount = Number(raw);
    if (!Number.isFinite(amount) || amount <= 0) { setError("Enter a valid payment amount."); return; }
    try {
      const result = await addTransactionToDB(selId, { date: todayISO(), items: [], total: amount, notes: "Customer payment (allocated oldest bill first)", isPayment: true, customerId: customer.id });
      if (result.shop) setShops(prev => prev.map(item => item.id === selId ? result.shop : item));
      const refreshed = await getShopCustomers(selId);
      setShopCustomers(refreshed.customers || []);
      setError("Payment recorded and allocated to outstanding bills.");
    } catch (err) { setError(err.message || "Could not record payment."); }
  };

  const handleAddCustomerUdhar = async (e) => {
    if (e) e.preventDefault();
    if (!udharModal.customer) return;
    const amount = Number(udharModal.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setUdharModal(prev => ({ ...prev, error: "Please enter a valid Udhar amount greater than 0." }));
      return;
    }
    setUdharModal(prev => ({ ...prev, saving: true, error: "" }));
    try {
      const items = [{
        name: udharModal.item.trim() || "Udhar / Credit",
        qty: 1,
        price: amount
      }];
      const txn = {
        date: udharModal.date || todayISO(),
        items,
        total: amount,
        notes: udharModal.notes.trim() || null,
        isPayment: false,
        customerId: udharModal.customer.id
      };
      const result = await addTransactionToDB(selId, txn);
      if (result?.shop) {
        setShops(prev => prev.map(s => s.id === selId ? result.shop : s));
      }
      const refreshed = await getShopCustomers(selId);
      setShopCustomers(refreshed.customers || []);
      const custName = udharModal.customer.fullName;
      setUdharModal({ open: false, customer: null, amount: "", item: "", notes: "", date: todayISO(), saving: false, error: "" });
      setError(`✓ Added ${formatMoney(amount)} Udhar for ${custName}. Visible immediately in customer dashboard.`);
    } catch (err) {
      setUdharModal(prev => ({ ...prev, saving: false, error: err.message || "Failed to add Udhar." }));
    }
  };

  const renderCustomerDashboard = () => {
    const d = customerData || {};
    const fmt = (v) => formatMoney(v || 0);

    const allBills = d.bills || [];
    const unpaidBills = allBills.filter(b => (b.balance ?? b.total) > 0);
    const settledBills = allBills.filter(b => (b.balance ?? b.total) <= 0);
    const displayedBills = billFilter === "unpaid" ? unpaidBills : (billFilter === "paid" ? settledBills : allBills);

    const printBill = (bill) => {
      const esc = (value) => String(value ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
      const rows = (bill.items || []).map(item => `<tr><td>${esc(item.name)}</td><td>${esc(item.qty ?? 1)}</td><td>${esc(fmt(item.price ?? 0))}</td><td>${esc(fmt((Number(item.qty) || 1) * (Number(item.price) || 0)))}</td></tr>`).join("");
      const popup = window.open("", "_blank", "width=760,height=800");
      if (!popup) { window.alert("Allow pop-ups to print or save this receipt as PDF."); return; }
      popup.document.write(`<!doctype html><html><head><title>Khatavision receipt ${esc(bill.id)}</title><style>body{font:14px Arial,sans-serif;padding:32px;color:#172033}h1{margin:0 0 4px;color:#2563eb}table{width:100%;border-collapse:collapse;margin-top:24px}th,td{padding:10px;border-bottom:1px solid #ddd;text-align:left}.total{text-align:right;font-size:20px;font-weight:bold;margin-top:24px}@media print{button{display:none}}</style></head><body><h1>Khatavision</h1><p>${esc(d.shop?.name)} · Bill #${esc(bill.id)}</p><p>Date: ${esc(dateFmt(bill.date))}</p><table><thead><tr><th>Item</th><th>Qty</th><th>Rate</th><th>Amount</th></tr></thead><tbody>${rows || "<tr><td colspan='4'>Bill details unavailable</td></tr>"}</tbody></table><p class="total">Bill total: ${esc(fmt(bill.total))}</p><p>Paid: ${esc(fmt(bill.paidAmount || 0))} · Balance: ${esc(fmt(bill.balance ?? bill.total))}</p><p>Thank you.</p><button onclick="window.print()">Print / Save as PDF</button><script>setTimeout(()=>window.print(),300)</script></body></html>`);
      popup.document.close();
    };

    const smallBtn = { border: `1px solid ${T.border}`, background: "#fff", borderRadius: 7, padding: "6px 11px", cursor: "pointer", fontSize: 12, fontWeight: 600 };

    return (
      <div style={{ minHeight: "100vh", background: T.base, fontFamily: "Segoe UI,system-ui", color: T.text, padding: "24px 16px" }}>
        <div style={{ maxWidth: 1100, margin: "0 auto" }}>
          
          {/* Top Bar */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 20 }}>
            <div>
              <div style={{ fontSize: 13, letterSpacing: 2, color: T.gold, fontWeight: 800, textTransform: "uppercase" }}>✦ Khatavision Customer Portal</div>
              <div style={{ fontSize: 26, fontWeight: 900, marginTop: 2 }}>Welcome, {currentUser}</div>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button onClick={refreshCustomerDashboard} disabled={customerRefreshing}
                style={{ padding: "9px 16px", border: `1px solid ${T.border}`, borderRadius: 9, background: "#fff", color: T.text, fontWeight: 700, cursor: "pointer", fontSize: 13 }}>
                {customerRefreshing ? "Refreshing…" : "↻ Refresh"}
              </button>
              <button onClick={handleLogout}
                style={{ padding: "9px 16px", border: 0, borderRadius: 9, background: T.redDim, color: T.red, fontWeight: 700, cursor: "pointer", fontSize: 13 }}>
                Sign Out
              </button>
            </div>
          </div>

          {d.shop ? (
            <>
              {/* Prominent Udhar Summary Banner */}
              <div style={{
                background: (d.outstanding || 0) > 0 ? "linear-gradient(135deg, #fff1f2, #ffe4e6)" : "linear-gradient(135deg, #ecfdf5, #d1fae5)",
                border: `1.5px solid ${(d.outstanding || 0) > 0 ? "#f43f5e" : "#10b981"}`,
                borderRadius: 18,
                padding: "24px 28px",
                marginBottom: 24,
                boxShadow: "0 6px 24px rgba(0,0,0,0.04)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 16
              }}>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: 1.5, textTransform: "uppercase", color: (d.outstanding || 0) > 0 ? "#be123c" : "#047857" }}>
                    {(d.outstanding || 0) > 0 ? "⚠️ Outstanding Udhar (Balance Due)" : "✅ Khata Settled (No Pending Udhar)"}
                  </div>
                  <div style={{ fontSize: "clamp(2.2rem, 4vw, 3rem)", fontWeight: 900, color: (d.outstanding || 0) > 0 ? "#9f1239" : "#065f46", marginTop: 4, letterSpacing: -1 }}>
                    {fmt(d.outstanding)}
                  </div>
                  <div style={{ fontSize: 14, color: (d.outstanding || 0) > 0 ? "#881337" : "#064e3b", marginTop: 4, fontWeight: 500 }}>
                    {(d.outstanding || 0) > 0
                      ? `You have a pending credit balance of ${fmt(d.outstanding)} with ${d.shop?.name}.`
                      : `All your bills with ${d.shop?.name} are completely cleared!`}
                  </div>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 8, alignItems: "flex-end" }}>
                  <div style={{ background: "#fff", border: `1px solid ${T.border}`, borderRadius: 10, padding: "8px 14px", fontSize: 13 }}>
                    <span style={{ color: T.muted }}>Linked Shop: </span>
                    <b style={{ color: T.text }}>{d.shop.name}</b>
                  </div>
                  {d.inviteCode && (
                    <div style={{ background: "#fff", border: `1px solid ${T.border}`, borderRadius: 10, padding: "8px 14px", fontSize: 12 }}>
                      <span style={{ color: T.muted }}>Your Login Code: </span>
                      <b style={{ letterSpacing: 1.5, fontFamily: "monospace", color: T.gold }}>{d.inviteCode}</b>
                      <button
                        onClick={() => {
                          navigator.clipboard?.writeText(d.inviteCode);
                          setCopiedCode("cust_dash");
                          setTimeout(() => setCopiedCode(""), 2000);
                        }}
                        style={{ marginLeft: 8, border: 0, background: "none", color: T.gold, fontWeight: 700, cursor: "pointer", fontSize: 11 }}>
                        {copiedCode === "cust_dash" ? "✓ Copied" : "Copy"}
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Statistics Grid */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))", gap: 14, marginBottom: 24 }}>
                {[
                  ["Total Purchases (Billed)", d.totalBilled, "#eff6ff", T.gold],
                  ["Total Payments Made", d.totalPaid, "#ecfdf5", T.green],
                  ["Pending Udhar (Balance)", d.outstanding, (d.outstanding || 0) > 0 ? "#fff1f2" : "#f8fafc", (d.outstanding || 0) > 0 ? T.red : T.text],
                  ["Total Bills Count", allBills.length, "#f8fafc", T.text, true]
                ].map(([label, value, bg, textColor, isCount]) => (
                  <div key={label} style={{ background: bg, border: `1px solid ${T.border}`, padding: 18, borderRadius: 14 }}>
                    <div style={{ fontSize: 12, color: T.muted, fontWeight: 600 }}>{label}</div>
                    <div style={{ fontSize: 24, fontWeight: 900, marginTop: 6, color: textColor }}>
                      {isCount ? value : fmt(value)}
                    </div>
                  </div>
                ))}
              </div>

              {/* Main Content: Bills & Payments */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(320px,1fr))", gap: 18 }}>
                
                {/* Bills Section */}
                <section style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 16, padding: 20 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, flexWrap: "wrap", gap: 8 }}>
                    <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>My Bills</h3>
                    
                    {/* Filter Tabs */}
                    <div style={{ display: "flex", gap: 6 }}>
                      {[
                        { id: "all", label: `All (${allBills.length})` },
                        { id: "unpaid", label: `Udhar (${unpaidBills.length})` },
                        { id: "paid", label: `Settled (${settledBills.length})` }
                      ].map(f => (
                        <button
                          key={f.id}
                          onClick={() => setBillFilter(f.id)}
                          style={{
                            padding: "5px 10px",
                            borderRadius: 8,
                            border: `1px solid ${billFilter === f.id ? T.gold : T.border}`,
                            background: billFilter === f.id ? T.goldDim : "#fff",
                            color: billFilter === f.id ? T.gold : T.muted,
                            fontWeight: 700,
                            fontSize: 11,
                            cursor: "pointer"
                          }}>
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {displayedBills.length ? displayedBills.map(b => (
                    <div key={b.id} style={{ padding: "14px 0", borderBottom: `1px solid ${T.border}` }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <button onClick={() => setExpandedBillId(expandedBillId === b.id ? null : b.id)}
                            style={{ border: 0, background: "none", color: T.gold, fontWeight: 700, cursor: "pointer", padding: 0, fontSize: 14 }}>
                            Bill #{b.id}
                          </button>
                          <span style={{ fontSize: 12, color: T.muted }}>· {dateFmt(b.date)}</span>
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <span style={{
                            padding: "3px 8px",
                            borderRadius: 6,
                            fontSize: 11,
                            fontWeight: 700,
                            background: (b.balance || 0) > 0 ? T.redDim : T.greenDim,
                            color: (b.balance || 0) > 0 ? T.red : T.green
                          }}>
                            {(b.balance || 0) > 0 ? `Udhar: ${fmt(b.balance ?? b.total)}` : "✓ Paid in Full"}
                          </span>
                          <b style={{ fontSize: 15 }}>{fmt(b.total)}</b>
                        </div>
                      </div>

                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: T.muted, marginTop: 6 }}>
                        <span>Paid towards this bill: <b style={{ color: T.green }}>{fmt(b.paidAmount || 0)}</b></span>
                        <span>Remaining Balance: <b style={{ color: (b.balance || 0) > 0 ? T.red : T.green }}>{fmt(b.balance ?? b.total)}</b></span>
                      </div>

                      <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                        <button onClick={() => setExpandedBillId(expandedBillId === b.id ? null : b.id)} style={smallBtn}>
                          {expandedBillId === b.id ? "▲ Hide Items" : "▼ View Items (" + ((b.items || []).length) + ")"}
                        </button>
                        <button onClick={() => printBill(b)} style={smallBtn}>🖨️ Download / Print PDF</button>
                      </div>

                      {expandedBillId === b.id && (
                        <div style={{ marginTop: 12, background: "#f8fafc", border: `1px solid ${T.border}`, borderRadius: 10, padding: 12 }}>
                          <div style={{ fontSize: 12, fontWeight: 700, color: T.muted, marginBottom: 8, textTransform: "uppercase", letterSpacing: 0.5 }}>Purchased Items</div>
                          {(b.items || []).length ? (b.items || []).map((it, i) => (
                            <div key={i} style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 12, padding: "5px 0", borderBottom: i < b.items.length - 1 ? "1px dashed #e2e8f0" : "none" }}>
                              <span>{it.name} <span style={{ color: T.muted }}>× {it.qty ?? 1} @ {fmt(it.price ?? 0)}</span></span>
                              <b>{fmt((Number(it.qty) || 1) * (Number(it.price) || 0))}</b>
                            </div>
                          )) : <div style={{ fontSize: 12, color: T.muted }}>No individual items recorded for this bill.</div>}
                          {b.notes && <p style={{ fontSize: 12, color: T.muted, margin: "8px 0 0" }}>Notes: {b.notes}</p>}
                        </div>
                      )}
                    </div>
                  )) : (
                    <div style={{ textAlign: "center", padding: "30px 0", color: T.muted }}>
                      {billFilter === "unpaid" ? "Great news! You have no unpaid bills." : "No bills found in this view."}
                    </div>
                  )}
                </section>

                {/* Payments Section */}
                <section style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 16, padding: 20 }}>
                  <h3 style={{ margin: "0 0 16px", fontSize: 18, fontWeight: 800 }}>Payment History</h3>
                  {(d.payments || []).length ? (d.payments || []).map(b => (
                    <div key={b.id} style={{ padding: "12px 0", borderBottom: `1px solid ${T.border}` }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                        <div>
                          <div style={{ fontSize: 13, fontWeight: 700 }}>Payment Received</div>
                          <div style={{ fontSize: 12, color: T.muted, marginTop: 2 }}>{dateFmt(b.date)}</div>
                        </div>
                        <b style={{ color: T.green, fontSize: 15 }}>+ {fmt(b.total)}</b>
                      </div>
                      <div style={{ fontSize: 11, color: T.muted, marginTop: 6, background: "#f8fafc", padding: "4px 8px", borderRadius: 6 }}>
                        {(b.allocations || []).length ? `Applied to Bill(s): ${b.allocations.map(a => `#${a.billId} (${fmt(a.amount)})`).join(", ")}` : "Payment credited to account"}
                      </div>
                    </div>
                  )) : (
                    <p style={{ color: T.muted, textAlign: "center", padding: "30px 0" }}>No payments recorded yet.</p>
                  )}
                </section>
              </div>
            </>
          ) : (
            <div style={{ background: T.card, padding: 28, borderRadius: 16, border: `1px solid ${T.border}`, textAlign: "center" }}>
              <div style={{ fontSize: 32, marginBottom: 12 }}>⚠️</div>
              <div style={{ fontSize: 18, fontWeight: 800, marginBottom: 8 }}>Account not linked to a shop</div>
              <div style={{ color: T.muted, maxWidth: 500, margin: "0 auto", fontSize: 14 }}>
                Ask your shopkeeper for a valid invitation code and log in through the Customer Portal to view your Udhar and bills.
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderHome = () => (
    <div className="khata-home">
      <div style={{ background: T.card, borderBottom: `1px solid ${T.border}`, padding: "18px clamp(18px, 4vw, 40px) 16px" }}>
        {/* Top user bar & Database Status */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14, paddingBottom: 10, borderBottom: `1px solid ${T.border}`, flexWrap: "wrap", gap: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <div style={{ fontSize: 12, color: T.muted }}>
              Merchant: <span style={{ color: T.gold, fontWeight: 700 }}>{currentUser || "Admin"}</span>
            </div>
            {dbStatus.isConnected ? (
              <span style={{
                display: "inline-flex", alignItems: "center", gap: 5, fontSize: 10,
                color: T.green, background: T.greenDim, padding: "2px 7px", borderRadius: 10,
                border: `1px solid ${T.green}40`, fontWeight: 600,
              }}>
                <span style={{ width: 6, height: 6, borderRadius: "50%", background: T.green }} />
                MongoDB Atlas Synced
              </span>
            ) : (
              <span
                title={dbStatus.error || "MongoDB is not connected."}
                style={{
                  display: "inline-flex", alignItems: "center", gap: 5, fontSize: 10,
                  color: T.gold, background: T.goldDim, padding: "2px 7px", borderRadius: 10,
                  border: `1px solid ${T.goldRim}`, fontWeight: 500,
                }}
              >
                <span style={{ width: 6, height: 6, borderRadius: "50%", background: T.gold }} />
                {dbStatus.state === "checking" ? "Checking MongoDB…" : "MongoDB unavailable"}
              </span>
            )}
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", justifyContent: "flex-end" }}>
            <label style={{ display: "flex", alignItems: "center", gap: 6, color: T.muted, fontSize: 11, fontWeight: 600 }}>
              COUNTRY / CURRENCY
              <select aria-label="Country and currency" value={currencyCountry.code} onChange={(e) => changeCountry(e.target.value)} disabled={currencySaving}
                style={{ maxWidth: 190, background: T.card, color: T.text, border: `1px solid ${T.border}`, borderRadius: 8, padding: "7px 9px", fontSize: 12, outline: "none" }}>
                {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.country} · {c.currency}</option>)}
              </select>
            </label>
            {currencyMessage && <span role="status" style={{ fontSize: 10, color: currencyMessage.startsWith("Could not") ? T.red : T.green }}>{currencyMessage}</span>}
            <button
              onClick={handleLogout}
              style={{
                background: T.redDim, border: `1px solid ${T.red}40`, borderRadius: 6,
                padding: "3px 8px", fontSize: 11, color: T.red, cursor: "pointer", fontWeight: 600,
              }}
            >
              Logout
            </button>
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <div>
            <div style={{ fontSize: 26, fontWeight: 900, color: T.text, letterSpacing: -1, lineHeight: 1 }}>
              KHATAVISION
            </div>
            <div style={{ fontSize: 12, color: T.muted, marginTop: 4, letterSpacing: 0.2 }}>
              receipt scanner & credit ledger
            </div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontSize: 11, color: T.muted, marginBottom: 5 }}>Total outstanding</div>
            <div style={{
              fontSize: 28, fontWeight: 900, letterSpacing: -1, fontVariantNumeric: "tabular-nums",
              color: grandTotal > 0 ? T.gold : T.green,
            }}>
              {formatMoney(grandTotal)}
            </div>
          </div>
        </div>

        <div style={{ display: "flex", marginTop: 16, borderTop: `1px solid ${T.border}`, paddingTop: 12 }}>
          {[
            { v: shops.length, l: "shops" },
            { v: totalReceipts, l: "receipts" },
            { v: totalItems, l: "items logged" },
          ].map(({ v, l }, i) => (
            <div key={l} style={{ flex: 1, textAlign: "center", borderRight: i < 2 ? `1px solid ${T.border}` : "none" }}>
              <div style={{ fontSize: 20, fontWeight: 800, color: T.text }}>{v}</div>
              <div style={{ fontSize: 11, color: T.muted, marginTop: 2 }}>{l}</div>
            </div>
          ))}
        </div>
      </div>

      <div style={{ padding: "16px clamp(18px, 4vw, 40px)" }}>
        {generatedInvite && (
          <div style={{ background: T.greenDim, border: `1px solid ${T.green}55`, padding: 14, borderRadius: 10, marginBottom: 14 }}>
            <b>Customer invitation: {generatedInvite}</b>
            <div style={{ fontSize: 12, color: T.muted, marginTop: 4 }}>{inviteMessage}</div>
            <button onClick={() => navigator.clipboard?.writeText(generatedInvite)}
              style={{ marginTop: 8, padding: "6px 10px", border: 0, borderRadius: 7, background: T.green, color: "white", cursor: "pointer" }}>
              Copy code
            </button>
          </div>
        )}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
          <div style={{ fontSize: 14, fontWeight: 600, color: T.text }}>Your shops</div>
          <div style={{ display: "flex", gap: 8 }}>
            {shops.length > 0 && (
              <button onClick={() => makeInvite(shops[0].id)}
                style={{ background: T.green, border: 0, borderRadius: 8, padding: "7px 12px", color: "white", fontWeight: 700, fontSize: 12, cursor: "pointer" }}>
                Invite customer
              </button>
            )}
            <button
              onClick={() => setShowAdd(true)}
              style={{ background: T.gold, border: "none", borderRadius: 8, padding: "7px 14px", color: "#fff", fontWeight: 700, fontSize: 12, cursor: "pointer" }}
            >
              + Add shop
            </button>
          </div>
        </div>

        {shops.length === 0 && (
          <div style={{ textAlign: "center", padding: "50px 20px", color: T.muted }}>
            <div style={{ fontSize: 44, marginBottom: 12 }}></div>
            <div style={{ fontSize: 15, fontWeight: 600, color: T.text, marginBottom: 6 }}>No shops yet</div>
            <div style={{ fontSize: 13 }}>Add a shop to start recording credit</div>
          </div>
        )}

        {shops.map((s) => {
          const total = shopSum(s);
          const inDebt = total > 0;
          return (
            <div
              key={s.id}
              onClick={() => goShop(s.id)}
              style={{
                background: T.card, border: `1px solid ${T.border}`, borderRadius: 14,
                padding: "14px 16px", marginBottom: 10, cursor: "pointer",
                display: "flex", justifyContent: "space-between", alignItems: "center",
                transition: "border-color 0.15s",
              }}
              onMouseEnter={(e) => e.currentTarget.style.borderColor = T.gold + "60"}
              onMouseLeave={(e) => e.currentTarget.style.borderColor = T.border}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 13 }}>
                <div style={{
                  width: 42, height: 42, borderRadius: 11,
                  background: inDebt ? T.redDim : T.greenDim,
                  display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20,
                }}></div>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 14, color: T.text }}>{s.name}</div>
                  <div style={{ fontSize: 12, color: T.muted, marginTop: 2 }}>
                    {(s.transactions || []).length === 0
                      ? "No entries yet"
                      : `${s.transactions.length} receipt${s.transactions.length !== 1 ? "s" : ""}`}
                  </div>
                </div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontWeight: 900, fontSize: 17, color: inDebt ? T.red : T.green, fontVariantNumeric: "tabular-nums" }}>
                    {formatMoney(total)}
                  </div>
                  <div style={{ fontSize: 11, color: inDebt ? T.red : T.green, marginTop: 2, opacity: 0.8 }}>
                    {inDebt ? "pending" : "clear"}
                  </div>
                </div>
                <button
                  onClick={(e) => deleteShop(s.id, e)}
                  title="Delete shop"
                  aria-label={`Delete ${s.name}`}
                  style={{
                    background: "none", border: "none", color: T.muted,
                    fontSize: 14, cursor: "pointer", padding: "4px 6px", borderRadius: 6,
                    lineHeight: 1,
                  }}
                  onMouseEnter={(e) => e.currentTarget.style.color = T.red}
                  onMouseLeave={(e) => e.currentTarget.style.color = T.muted}
                >
                  ✕
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <DashboardFeatures
        shops={shops}
        formatMoney={formatMoney}
        onOpenShop={goShop}
        onScan={() => { setScanData(null); setError(""); setScreen("scanning"); }}
      />

      {showAdd && (
        <div style={{ position: "fixed", inset: 0, background: "#00000099", display: "flex", alignItems: "flex-end", zIndex: 50 }}
          onClick={(e) => e.target === e.currentTarget && setShowAdd(false)}>
          <div style={{
            background: T.card, borderRadius: "18px 18px 0 0",
            padding: 22, width: "100%", maxWidth: 480, margin: "0 auto",
            borderTop: `1px solid ${T.border}`, borderLeft: `1px solid ${T.border}`, borderRight: `1px solid ${T.border}`,
          }}>
            <div style={{ fontSize: 16, fontWeight: 700, color: T.text, marginBottom: 16 }}>Add a shop</div>
            <input
              autoFocus
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addShop()}
              placeholder="e.g. Raju Kirana Store"
              style={{
                width: "100%", background: T.cardUp, border: `1px solid ${T.border}`,
                borderRadius: 10, padding: "12px 14px", color: T.text,
                fontSize: 15, outline: "none", marginBottom: 14, boxSizing: "border-box",
              }}
            />
            <div style={{ display: "flex", gap: 10 }}>
              <button onClick={() => { setShowAdd(false); setNewName(""); }}
                style={{ flex: 1, padding: 12, background: "none", border: `1px solid ${T.border}`, borderRadius: 10, color: T.muted, cursor: "pointer", fontSize: 14, fontWeight: 600 }}>
                Cancel
              </button>
              <button onClick={addShop}
                style={{ flex: 1, padding: 12, background: T.gold, border: "none", borderRadius: 10, color: "#fff", cursor: "pointer", fontSize: 14, fontWeight: 700 }}>
                Add shop
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  const renderShop = () => {
    if (!shop) return null;
    const total = shopSum(shop);
    const inDebt = total > 0;
    const transactions = shop.transactions || [];
    const customerName = (id) => shopCustomers.find((c) => String(c.id) === String(id))?.fullName;

    return (
      <div>
        {renderHeader(shop.name, "उधारी", () => setScreen("home"))}

        <div style={{
          background: inDebt ? T.redDim : T.greenDim,
          borderBottom: `1px solid ${inDebt ? T.red + "35" : T.green + "35"}`,
          padding: "18px 18px 16px",
          display: "flex", justifyContent: "space-between", alignItems: "center",
        }}>
          <div>
            <div style={{ fontSize: 12, color: T.muted, marginBottom: 5 }}>Total outstanding</div>
            <div style={{
              fontSize: 36, fontWeight: 900, color: inDebt ? T.red : T.green,
              fontVariantNumeric: "tabular-nums", letterSpacing: -1.5, lineHeight: 1,
            }}>
              {formatMoney(total)}
            </div>
          </div>
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: inDebt ? T.red : T.green }}>
              {inDebt ? "Unpaid" : "Settled"}
            </div>
          </div>
        </div>

        <div style={{ padding: "16px 18px 0" }}>
          {error && (
            <div style={{ background: T.redDim, border: `1px solid ${T.red}40`, borderRadius: 10, padding: "10px 14px", color: T.red, fontSize: 13, marginBottom: 12 }}>
              {error}
            </div>
          )}

          <section style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 13, padding: 14, marginBottom: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <div>
                <div style={{ fontWeight: 800, fontSize: 14 }}>Customers</div>
                <div style={{ fontSize: 12, color: T.muted }}>{shopCustomers.length} linked customer(s)</div>
              </div>
              <button onClick={() => makeInvite(selId)}
                style={{ background: T.gold, color: "#fff", border: 0, borderRadius: 9, padding: "9px 12px", fontWeight: 700, cursor: "pointer" }}>
                Generate invite code
              </button>
            </div>
            {generatedInvite && (
              <div style={{ marginTop: 10, padding: 10, background: T.goldDim, borderRadius: 9, fontSize: 13 }}>
                Invitation code: <b style={{ letterSpacing: 1.5 }}>{generatedInvite}</b>
                <div style={{ fontSize: 11, color: T.muted, marginTop: 3 }}>{inviteMessage}</div>
                <button onClick={() => navigator.clipboard?.writeText(generatedInvite)}
                  style={{ marginTop: 7, border: 0, background: "transparent", color: T.gold, fontWeight: 700, cursor: "pointer" }}>
                  Copy code
                </button>
              </div>
            )}
            {customerLoadError && <div style={{ color: T.red, fontSize: 12, marginTop: 8 }}>{customerLoadError}</div>}
            {shopCustomers.length > 0 ? (
              <div style={{ marginTop: 10 }}>
                {shopCustomers.map(c => (
                  <div key={c.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, padding: "12px 0", borderTop: `1px solid ${T.border}`, fontSize: 13, flexWrap: "wrap" }}>
                    <div>
                      <div style={{ fontWeight: 700, color: T.text }}>{c.fullName}</div>
                      <div style={{ fontSize: 11, color: T.muted, display: "flex", alignItems: "center", gap: 6, marginTop: 2 }}>
                        <span>{c.email || c.username}</span>
                        {c.inviteCode && (
                          <span style={{ background: T.goldDim, color: T.gold, padding: "2px 6px", borderRadius: 4, fontFamily: "monospace", fontWeight: 700, letterSpacing: 1 }}>
                            Code: {c.inviteCode}
                          </span>
                        )}
                      </div>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <span style={{
                        fontWeight: 800,
                        fontSize: 12,
                        color: (c.outstanding || 0) > 0 ? T.red : T.green,
                        background: (c.outstanding || 0) > 0 ? T.redDim : T.greenDim,
                        padding: "4px 8px",
                        borderRadius: 6
                      }}>
                        {formatMoney(c.outstanding)} Udhar
                      </span>

                      {/* ADD UDHAR DIRECTLY FOR THIS CUSTOMER */}
                      <button
                        onClick={() => setUdharModal({
                          open: true,
                          customer: c,
                          amount: "",
                          item: "",
                          notes: "",
                          date: todayISO(),
                          saving: false,
                          error: ""
                        })}
                        title="Add Udhar (Credit entry) for this customer"
                        style={{
                          border: "none",
                          background: "#dc2626",
                          color: "#fff",
                          borderRadius: 7,
                          padding: "6px 11px",
                          fontSize: 11,
                          fontWeight: 800,
                          cursor: "pointer",
                          boxShadow: "0 2px 6px rgba(220,38,38,0.25)"
                        }}>
                        + Add Udhar
                      </button>

                      {/* RECORD PAYMENT */}
                      <button onClick={() => recordCustomerPayment(c)}
                        title="Record payment received from this customer"
                        style={{ border: `1px solid ${T.green}55`, background: T.greenDim, color: T.green, borderRadius: 7, padding: "5px 8px", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>
                        − Payment
                      </button>

                      {/* SHARE / GENERATE INVITE CODE */}
                      {c.inviteCode ? (
                        <button
                          onClick={() => copyCustomerInvite(c, c.inviteCode)}
                          title="Copy login invitation message for this customer"
                          style={{ border: `1px solid ${T.gold}55`, background: copiedCode === c.inviteCode ? T.greenDim : T.goldDim, color: copiedCode === c.inviteCode ? T.green : T.gold, borderRadius: 7, padding: "5px 8px", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>
                          {copiedCode === c.inviteCode ? "✓ Copied!" : "Share Code"}
                        </button>
                      ) : (
                        <button
                          onClick={() => makeInvite(selId, c.id)}
                          title="Generate unique login code for this customer"
                          style={{ border: `1px solid ${T.border}`, background: "#fff", color: T.text, borderRadius: 7, padding: "5px 8px", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>
                          + Code
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p style={{ fontSize: 12, color: T.muted, margin: "10px 0 0" }}>No customers linked yet. Generate an invitation code and share it with your customer.</p>
            )}
          </section>

          <button
            onClick={() => fileRef.current?.click()}
            style={{
              width: "100%", background: T.gold, border: "none", borderRadius: 13,
              padding: "15px", display: "flex", alignItems: "center", justifyContent: "center",
              gap: 10, cursor: "pointer", fontSize: 15, fontWeight: 700, color: "#fff",
            }}
          >
            Scan  receipt
          </button>

          <button
            onClick={() => {
              setScanData({
                items: [{ name: "", qty: 1, price: 0 }],
                date: null,
                notes: null,
                imageUrl: null,
              });
              setSelectedCustomerId("");
              setScreen("confirm");
              setError("");
            }}
            style={{
              width: "100%",
              background: "none",
              border: `1px solid ${T.border}`,
              borderRadius: 13,
              padding: "14px 15px",
              marginTop: 10,
              color: T.text,
              cursor: "pointer",
              fontSize: 14,
              fontWeight: 700,
            }}
          >
            + Add items manually
          </button>

          <div style={{ textAlign: "center", fontSize: 11, color: T.muted, marginTop: 6, marginBottom: 16 }}>
            Take a photo or upload an image of the bill
          </div>
          <input ref={fileRef} type="file" accept="image/*" capture="environment" onChange={handleScan} style={{ display: "none" }} />
        </div>

        <div style={{ padding: "0 18px 28px" }}>
          {transactions.length === 0 ? (
            <div style={{ textAlign: "center", padding: "44px 0", color: T.muted }}>
              <div style={{ fontSize: 14, fontWeight: 600, color: T.text }}>No receipts scanned yet</div>
              <div style={{ fontSize: 12, marginTop: 6 }}>Scan a  bill above to record credit</div>
            </div>
          ) : (
            <>
              <div style={{ fontSize: 13, fontWeight: 600, color: T.text, marginBottom: 12 }}>
                Receipts ({transactions.length})
              </div>
              {transactions.map((txn) => {
                const owner = customerName(txn.customerId);
                const items = txn.items || [];
                return (
                  <div key={txn.id} style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 13, marginBottom: 12, overflow: "hidden" }}>
                    <div style={{ padding: "11px 14px", display: "flex", justifyContent: "space-between", alignItems: "center", background: T.cardUp, borderBottom: `1px solid ${T.border}` }}>
                      <div>
                        <div style={{ fontSize: 12, color: T.muted }}>{dateFmt(txn.date)}</div>
                        <div style={{ fontSize: 11, marginTop: 2, color: txn.customerId ? T.green : T.muted, fontWeight: 600 }}>
                          {txn.isPayment ? "Payment received" : txn.customerId ? `Customer: ${owner || "linked"}` : "Not linked to a customer"}
                          {txn.isPayment && owner ? ` · ${owner}` : ""}
                        </div>
                      </div>
                      <div style={{ fontSize: 17, fontWeight: 900, color: txn.isPayment ? T.green : T.red, fontVariantNumeric: "tabular-nums" }}>
                        {txn.isPayment ? "−" : ""}{formatMoney(txn.total)}
                      </div>
                    </div>
                    <div style={{ padding: "10px 14px" }}>
                      {items.map((it, i) => (
                        <div key={i} style={{
                          display: "flex", justifyContent: "space-between", alignItems: "center",
                          padding: "5px 0",
                          borderBottom: i < items.length - 1 ? `1px solid ${T.border}` : "none",
                        }}>
                          <div style={{ fontSize: 13, color: T.text }}>
                            {it.name}
                            {it.qty > 1 && (
                              <span style={{ color: T.muted, marginLeft: 6, fontSize: 12 }}>×{it.qty}</span>
                            )}
                          </div>
                          <div style={{ fontSize: 13, color: T.muted, fontVariantNumeric: "tabular-nums" }}>
                            {formatMoney(safe(it.qty) * safe(it.price))}
                          </div>
                        </div>
                      ))}
                      {txn.notes && (
                        <div style={{ fontSize: 11, color: T.muted, marginTop: 8, fontStyle: "italic" }}>
                          {txn.notes}
                        </div>
                      )}
                      {!txn.isPayment && !txn.customerId && shopCustomers.length > 0 && (
                        <div style={{ marginTop: 10 }}>
                          <select
                            defaultValue=""
                            onChange={(e) => assignBill(txn.id, e.target.value)}
                            style={{ width: "100%", padding: 9, border: `1px solid ${T.border}`, borderRadius: 8, background: T.cardUp, color: T.text, fontSize: 12 }}
                          >
                            <option value="">Assign this bill to a customer…</option>
                            {shopCustomers.map((c) => <option key={c.id} value={c.id}>{c.fullName}</option>)}
                          </select>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </div>
      </div>
    );
  };

  const renderScanning = () => (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", minHeight: "100vh", padding: 40, textAlign: "center" }}>
      <style>{`
        @keyframes uddhari-spin { to { transform: rotate(360deg); } }
        @keyframes uddhari-pulse { 0%,100%{opacity:.35} 50%{opacity:1} }
      `}</style>

      <div style={{ position: "relative", width: 96, height: 96, marginBottom: 32 }}>
        <div style={{
          position: "absolute", inset: 0, borderRadius: "50%",
          border: `2px solid ${T.border}`, borderTopColor: T.gold,
          animation: "uddhari-spin 1s linear infinite",
        }} />
        <div style={{
          position: "absolute", inset: 8, borderRadius: "50%",
          border: `2px solid ${T.border}`, borderBottomColor: T.gold + "80",
          animation: "uddhari-spin 1.6s linear infinite reverse",
        }} />
      </div>

      <div style={{ fontSize: 18, fontWeight: 700, color: T.text, marginBottom: 8 }}>
        Reading your receipt
      </div>
      <div style={{ fontSize: 13, color: T.muted, animation: "uddhari-pulse 2s ease-in-out infinite" }}>
        Scanning your bill…
      </div>
      <div style={{ fontSize: 12, color: T.dim, marginTop: 16 }}>
        Extracting items, quantities and prices
      </div>
    </div>
  );

  const renderConfirm = () => {
    if (!scanData) return null;
    const items = scanData.items ?? [];
    const runningTotal = items.reduce((s, it) => s + safe(it.qty) * safe(it.price), 0);

    return (
      <div>
        {renderHeader("Confirm receipt", shop?.name, () => setScreen("shop"))}

        {scanData.imageUrl && (
          <div style={{ padding: "14px 18px 0" }}>
            <img
              src={scanData.imageUrl}
              alt="Scanned receipt"
              style={{ width: "100%", maxHeight: 170, objectFit: "contain", borderRadius: 12, border: `1px solid ${T.border}`, background: T.card }}
            />
            {scanData.date && (
              <div style={{ fontSize: 12, color: T.muted, marginTop: 8 }}>
                Date detected: {scanData.date}
              </div>
            )}
          </div>
        )}

        <div style={{ padding: "14px 18px 28px" }}>
          <div style={{ marginBottom: 16, padding: 14, background: selectedCustomerId ? "#f0fdf4" : T.card, border: `1.5px solid ${selectedCustomerId ? "#22c55e" : T.border}`, borderRadius: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 7, flexWrap: "wrap", gap: 6 }}>
              <label style={{ fontSize: 12, fontWeight: 800, color: selectedCustomerId ? "#15803d" : T.text }}>
                {selectedCustomerId ? "✓ LINKED AS CUSTOMER UDHAR" : "ASSIGN THIS BILL TO CUSTOMER (UDHAR)"}
              </label>
              {selectedCustomerId && (
                <span style={{ fontSize: 11, background: "#dcfce7", color: "#166534", padding: "2px 8px", borderRadius: 4, fontWeight: 700 }}>
                  Will show in customer dashboard
                </span>
              )}
            </div>
            <select value={selectedCustomerId} onChange={e => setSelectedCustomerId(e.target.value)}
              style={{ width: "100%", padding: 11, border: `1px solid ${selectedCustomerId ? "#86efac" : T.border}`, borderRadius: 8, background: T.cardUp, color: T.text, fontWeight: selectedCustomerId ? 700 : 400 }}>
              <option value="">General Shop Sale (Not linked to any customer dashboard)</option>
              {shopCustomers.map(c => <option key={c.id} value={c.id}>👤 {c.fullName} ({c.email || c.username})</option>)}
            </select>
            <div style={{ fontSize: 11, color: selectedCustomerId ? "#15803d" : T.muted, marginTop: 6 }}>
              {selectedCustomerId
                ? "✓ This bill and total will appear in this customer's portal and count toward their pending Udhar."
                : "⚠️ To show this bill in a customer's personal dashboard, select their name above."}
            </div>
          </div>

          <div style={{ background: T.goldDim, border: `1px solid ${T.goldRim}`, borderRadius: 10, padding: "10px 13px", marginBottom: 16, display: "flex", gap: 8, alignItems: "flex-start" }}>
            <span style={{ fontSize: 14 }}>✨</span>
            <div style={{ fontSize: 12, color: T.gold, lineHeight: 1.5 }}>
              Items were read from your receipt. Review and edit before saving.
            </div>
          </div>

          <div style={{ display: "flex", gap: 6, marginBottom: 8, padding: "0 2px" }}>
            <div style={{ flex: 2, fontSize: 11, color: T.muted }}>Item name</div>
            <div style={{ width: 54, fontSize: 11, color: T.muted, textAlign: "center" }}>Qty</div>
            <div style={{ width: 74, fontSize: 11, color: T.muted, textAlign: "right" }}>Rate / unit</div>
            <div style={{ width: 34 }} />
          </div>

          {items.map((it, i) => (
            <div key={i} style={{ display: "flex", gap: 6, marginBottom: 7, alignItems: "center" }}>
              <input
                value={it.name}
                onChange={(e) => updItem(i, "name", e.target.value)}
                placeholder="Item name"
                style={{
                  flex: 2, background: T.cardUp, border: `1px solid ${T.border}`,
                  borderRadius: 8, padding: "9px 10px", color: T.text,
                  fontSize: 13, outline: "none", boxSizing: "border-box",
                }}
              />
              <input
                value={it.qty}
                onChange={(e) => updItem(i, "qty", e.target.value)}
                type="number" min="0"
                style={{
                  width: 54, background: T.cardUp, border: `1px solid ${T.border}`,
                  borderRadius: 8, padding: "9px 6px", color: T.text,
                  fontSize: 13, outline: "none", textAlign: "center",
                }}
              />
              <input
                value={it.price}
                onChange={(e) => updItem(i, "price", e.target.value)}
                type="number" min="0" placeholder="0"
                style={{
                  width: 74, background: T.cardUp, border: `1px solid ${T.border}`,
                  borderRadius: 8, padding: "9px 8px", color: T.text,
                  fontSize: 13, outline: "none", textAlign: "right",
                }}
              />
              <button
                onClick={() => delItem(i)}
                style={{ width: 34, height: 34, background: T.redDim, border: "none", borderRadius: 8, color: T.red, cursor: "pointer", fontSize: 16, fontWeight: 700, flexShrink: 0 }}
              >×</button>
            </div>
          ))}

          {items.length > 0 && (
            <div style={{ marginBottom: 8 }}>
              {items.map((it, i) => {
                const lineTotal = safe(it.qty) * safe(it.price);
                if (!it.name || lineTotal === 0) return null;
                return (
                  <div key={i} style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: T.muted, padding: "1px 0" }}>
                    <span>{it.name || "—"}{it.qty > 1 ? ` ×${it.qty}` : ""}</span>
                    <span style={{ fontVariantNumeric: "tabular-nums" }}>{formatMoney(lineTotal)}</span>
                  </div>
                );
              })}
            </div>
          )}

          <button
            onClick={addItem}
            style={{
              width: "100%", background: "none", border: `1px dashed ${T.border}`,
              borderRadius: 10, padding: "9px", color: T.muted,
              cursor: "pointer", fontSize: 13, marginBottom: 20, marginTop: 4,
            }}
          >
            + Add item
          </button>

          <div style={{
            background: T.goldDim, border: `1px solid ${T.goldRim}`, borderRadius: 13,
            padding: "16px 18px", display: "flex", justifyContent: "space-between",
            alignItems: "center", marginBottom: 14,
          }}>
            <div>
              <div style={{ fontWeight: 700, color: T.text, fontSize: 15 }}>Total to add</div>
              <div style={{ fontSize: 11, color: T.muted, marginTop: 2 }}>{items.filter(it => it.name).length} item{items.filter(it => it.name).length !== 1 ? "s" : ""}</div>
            </div>
            <div style={{ fontWeight: 900, fontSize: 26, color: T.gold, fontVariantNumeric: "tabular-nums", letterSpacing: -1 }}>
              {formatMoney(runningTotal)}
            </div>
          </div>

          {scanData.notes && (
            <div style={{ fontSize: 12, color: T.muted, fontStyle: "italic", marginBottom: 14 }}>
              Note: {scanData.notes}
            </div>
          )}

          <button
            onClick={confirmSave}
            disabled={saving}
            style={{
              width: "100%", background: T.gold, border: "none", borderRadius: 13,
              padding: "15px", fontSize: 15, fontWeight: 700, color: "#fff",
              cursor: saving ? "wait" : "pointer", opacity: saving ? 0.7 : 1,
            }}
          >
            {saving ? "Saving…" : "Save to ledger"}
          </button>

          <button
            onClick={() => { setScanData(null); setScreen("shop"); }}
            style={{
              width: "100%", background: "none", border: "none",
              padding: "11px", fontSize: 13, fontWeight: 500, color: T.muted,
              cursor: "pointer", marginTop: 6,
            }}
          >
            Discard and go back
          </button>
        </div>
      </div>
    );
  };

  // ── Auth gate ────────────────────────────────────────────────────────────
  if (!isLoggedIn) {
    return authView === "signup" ? renderSignup() : renderLogin();
  }
  if (currentRole === "customer") return renderCustomerDashboard();

  return (
    <>
      <style>{`
        .khata-root {
          background: ${T.base};
          min-height: 100vh;
          width: 100%;
          font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
          color: ${T.text};
        }
        .khata-home { display: flex; flex-direction: column; }
        .khata-panel { max-width: 860px; margin: 0 auto; width: 100%; }
      `}</style>
      <div className="khata-root">
        {screen === "home" && renderHome()}
        {screen === "shop" && <div className="khata-panel">{renderShop()}</div>}
        {screen === "scanning" && renderScanning()}
        {screen === "confirm" && <div className="khata-panel">{renderConfirm()}</div>}

        {/* Add Udhar Modal */}
        {udharModal.open && udharModal.customer && (
          <div style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15,23,42,0.65)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9999,
            padding: 16
          }}>
            <div style={{
              background: "#fff",
              borderRadius: 20,
              width: "100%",
              maxWidth: 440,
              padding: "24px 22px",
              boxShadow: "0 24px 64px rgba(0,0,0,0.25)",
              border: `1px solid ${T.border}`
            }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 16 }}>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 800, color: "#dc2626", textTransform: "uppercase", letterSpacing: 1 }}>
                    ✦ Add Udhar / Credit Entry
                  </div>
                  <div style={{ fontSize: 22, fontWeight: 900, color: T.text, marginTop: 2 }}>
                    {udharModal.customer.fullName}
                  </div>
                  <div style={{ fontSize: 12, color: T.muted, marginTop: 3 }}>
                    Current Outstanding: <b style={{ color: (udharModal.customer.outstanding || 0) > 0 ? T.red : T.green }}>{formatMoney(udharModal.customer.outstanding || 0)}</b>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setUdharModal(prev => ({ ...prev, open: false, error: "" }))}
                  style={{ border: 0, background: "#f1f5f9", borderRadius: 8, width: 30, height: 30, cursor: "pointer", fontWeight: 800, fontSize: 14 }}>
                  ✕
                </button>
              </div>

              <form onSubmit={handleAddCustomerUdhar}>
                <div style={{ marginBottom: 14 }}>
                  <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: T.muted, marginBottom: 6 }}>
                    UDHAR AMOUNT (₹) *
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="1"
                    required
                    autoFocus
                    placeholder="e.g. 500"
                    value={udharModal.amount}
                    onChange={e => setUdharModal({ ...udharModal, amount: e.target.value, error: "" })}
                    style={{
                      width: "100%",
                      padding: "12px 14px",
                      borderRadius: 10,
                      border: `1.5px solid ${T.border}`,
                      fontSize: 22,
                      fontWeight: 800,
                      color: T.text,
                      boxSizing: "border-box"
                    }}
                  />
                </div>

                <div style={{ marginBottom: 14 }}>
                  <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: T.muted, marginBottom: 6 }}>
                    ITEMS / PARTICULARS (OPTIONAL)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Daily ration, grocery, milk"
                    value={udharModal.item}
                    onChange={e => setUdharModal({ ...udharModal, item: e.target.value })}
                    style={{
                      width: "100%",
                      padding: "10px 12px",
                      borderRadius: 10,
                      border: `1px solid ${T.border}`,
                      fontSize: 13,
                      boxSizing: "border-box"
                    }}
                  />
                </div>

                <div style={{ display: "flex", gap: 10, marginBottom: 16 }}>
                  <div style={{ flex: 1 }}>
                    <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: T.muted, marginBottom: 6 }}>
                      DATE
                    </label>
                    <input
                      type="date"
                      value={udharModal.date}
                      onChange={e => setUdharModal({ ...udharModal, date: e.target.value })}
                      style={{
                        width: "100%",
                        padding: "9px 11px",
                        borderRadius: 10,
                        border: `1px solid ${T.border}`,
                        fontSize: 13,
                        boxSizing: "border-box"
                      }}
                    />
                  </div>
                  <div style={{ flex: 1 }}>
                    <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: T.muted, marginBottom: 6 }}>
                      BILL / NOTE (OPTIONAL)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Bill #105"
                      value={udharModal.notes}
                      onChange={e => setUdharModal({ ...udharModal, notes: e.target.value })}
                      style={{
                        width: "100%",
                        padding: "9px 11px",
                        borderRadius: 10,
                        border: `1px solid ${T.border}`,
                        fontSize: 13,
                        boxSizing: "border-box"
                      }}
                    />
                  </div>
                </div>

                {udharModal.error && (
                  <div style={{ background: T.redDim, color: T.red, padding: "10px 12px", borderRadius: 8, fontSize: 12, marginBottom: 14 }}>
                    {udharModal.error}
                  </div>
                )}

                <div style={{ display: "flex", gap: 10 }}>
                  <button
                    type="button"
                    onClick={() => setUdharModal(prev => ({ ...prev, open: false, error: "" }))}
                    style={{
                      flex: 1,
                      padding: 12,
                      border: `1px solid ${T.border}`,
                      background: "#fff",
                      borderRadius: 10,
                      fontWeight: 700,
                      cursor: "pointer",
                      fontSize: 13
                    }}>
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={udharModal.saving}
                    style={{
                      flex: 2,
                      padding: 12,
                      border: "none",
                      background: "linear-gradient(135deg, #ef4444, #dc2626)",
                      color: "#fff",
                      borderRadius: 10,
                      fontWeight: 800,
                      cursor: udharModal.saving ? "wait" : "pointer",
                      fontSize: 14,
                      boxShadow: "0 4px 12px rgba(239,68,68,0.3)"
                    }}>
                    {udharModal.saving ? "Saving Udhar…" : `Add ₹${udharModal.amount || 0} Udhar →`}
                  </button>
                </div>

                <div style={{ textAlign: "center", marginTop: 14, paddingTop: 10, borderTop: `1px solid ${T.border}` }}>
                  <button
                    type="button"
                    onClick={() => {
                      const custId = udharModal.customer.id;
                      setUdharModal(prev => ({ ...prev, open: false }));
                      setSelectedCustomerId(custId);
                      fileRef.current?.click();
                    }}
                    style={{ background: "none", border: "none", color: T.gold, fontSize: 12, fontWeight: 700, cursor: "pointer", padding: 0 }}>
                    📷 Or scan paper receipt for {udharModal.customer.fullName}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </>
  );
}