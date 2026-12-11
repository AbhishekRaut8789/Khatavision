import { useState, useRef, useEffect, useMemo } from "react";
import DashboardFeatures from "./components/DashboardFeatures.jsx";
import {
  getDBHealth,
  getShopsFromDB,
  createShopInDB,
  updateShopInDB,
  deleteShopFromDB,
  addTransactionToDB,
  updateTransactionInDB,
  assignTransactionCustomerAPI,
  deleteTransactionFromDB,
  login as loginAPI,
  signup as signupAPI,
  customerLogin as customerLoginAPI,
  getCurrentUser,
  logout as logoutAPI,
  updatePreferencesAPI,
  createInvitation,
  getCustomerDashboard,
  getShopCustomers,
  scanReceiptAPI,
} from "./services/api";

// ── Design tokens ────────────────────────────────────────────────────────────
const T = {
  base: "#F4F7FB",
  card: "#FFFFFF",
  cardUp: "#F8FAFC",
  border: "#E2E8F0",
  gold: "#2563EB",
  goldDark: "#1D4ED8",
  goldDim: "#EFF6FF",
  goldRim: "#BFDBFE",
  text: "#0F172A",
  muted: "#64748B",
  dim: "#94A3B8",
  green: "#15966A",
  greenDim: "#ECFDF5",
  red: "#DC2626",
  redDim: "#FEF2F2",
  amber: "#D97706",
  amberDim: "#FFFBEB",
};

// ── Currency settings ────────────────────────────────────────────────────────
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

const DEFAULT_COUNTRY = COUNTRIES[0];
const countryFromCode = (code) => COUNTRIES.find((c) => c.code === code) || DEFAULT_COUNTRY;

const moneyFmt = (n, currency = "INR", locale) => {
  const country = COUNTRIES.find((c) => c.currency === currency && (!locale || c.locale === locale));
  const activeLocale = locale || country?.locale || "en-IN";
  try {
    return new Intl.NumberFormat(activeLocale, {
      style: "currency",
      currency,
      currencyDisplay: "symbol",
      minimumFractionDigits: currency === "JPY" ? 0 : 2,
      maximumFractionDigits: currency === "JPY" ? 0 : 2,
    }).format(Number(n || 0));
  } catch {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(Number(n || 0));
  }
};

const dateFmt = (d) => {
  try {
    const parsed = new Date(d);
    if (Number.isNaN(parsed.getTime())) return d ?? "Today";
    return parsed.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  } catch {
    return d ?? "Today";
  }
};

const safe = (n) => Number(n) || 0;
const todayISO = () => new Date().toISOString().slice(0, 10);

const renderHeader = (title, sub, onBack, rightContent = null) => (
  <div
    className="no-print"
    style={{
      background: "rgba(255, 255, 255, 0.94)",
      backdropFilter: "blur(10px)",
      borderBottom: `1px solid ${T.border}`,
      padding: "14px clamp(16px, 4vw, 32px)",
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
      position: "sticky",
      top: 0,
      zIndex: 20,
      width: "100%",
    }}
  >
    <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          aria-label="Go back"
          className="kv-btn-soft"
          style={{
            background: T.cardUp,
            border: `1px solid ${T.border}`,
            borderRadius: 10,
            color: T.gold,
            fontSize: 18,
            fontWeight: 800,
            cursor: "pointer",
            width: 36,
            height: 36,
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          ←
        </button>
      )}
      <div style={{ minWidth: 0 }}>
        {sub && (
          <div style={{ fontSize: 11, color: T.muted, marginBottom: 1, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5 }}>
            {sub}
          </div>
        )}
        <div style={{ fontSize: 18, fontWeight: 800, color: T.text, letterSpacing: -0.3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {title}
        </div>
      </div>
    </div>
    {rightContent}
  </div>
);

// ── Main App ─────────────────────────────────────────────────────────────────
export default function UddhariApp() {
  const [authChecking, setAuthChecking] = useState(true);
  const [shops, setShops] = useState([]);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [currentUser, setCurrentUser] = useState("Merchant");
  const [currentRole, setCurrentRole] = useState("merchant");

  // Customer portal state
  const [customerData, setCustomerData] = useState(null);
  const [customerRefreshing, setCustomerRefreshing] = useState(false);
  const [expandedBillId, setExpandedBillId] = useState(null);
  const [billFilter, setBillFilter] = useState("all"); // "all" | "unpaid" | "paid"
  const [customerBillSearch, setCustomerBillSearch] = useState("");

  // Merchant shop & customer state
  const [generatedInvite, setGeneratedInvite] = useState("");
  const [shopCustomers, setShopCustomers] = useState([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [autoAddAfterScan, setAutoAddAfterScan] = useState(true);
  const [customerLoadError, setCustomerLoadError] = useState("");
  const [inviteMessage, setInviteMessage] = useState("");
  const [copiedCode, setCopiedCode] = useState("");

  // Auth forms state
  const [loginForm, setLoginForm] = useState({ username: "", password: "" });
  const [loginError, setLoginError] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);
  const [authView, setAuthView] = useState("login"); // "login" | "signup"
  const [authRoleTab, setAuthRoleTab] = useState("merchant"); // "merchant" | "customer"
  const [customerLoginForm, setCustomerLoginForm] = useState({ inviteCode: "", fullName: "" });
  const [customerLoginError, setCustomerLoginError] = useState("");
  const [customerLoginNeedsName, setCustomerLoginNeedsName] = useState(false);
  const [customerLoginLoading, setCustomerLoginLoading] = useState(false);
  const [signupForm, setSignupForm] = useState({
    fullName: "",
    username: "",
    email: "",
    password: "",
    confirmPassword: "",
    role: "merchant",
    inviteCode: "",
  });
  const [signupError, setSignupError] = useState("");
  const [signupSuccess, setSignupSuccess] = useState(false);
  const [signupLoading, setSignupLoading] = useState(false);
  const [showSignupPw, setShowSignupPw] = useState(false);
  const [showLoginPw, setShowLoginPw] = useState(false);

  // App navigation & UI state
  const [screen, setScreen] = useState("home"); // "home" | "shop" | "scanning" | "confirm"
  const [selId, setSelId] = useState(null);
  const [scanData, setScanData] = useState(null);
  const [editingTxnId, setEditingTxnId] = useState(null);
  const [toast, setToast] = useState(null); // { type: "success" | "error" | "info", text: string }
  const [saving, setSaving] = useState(false);

  // Search & filter state
  const [homeShopSearch, setHomeShopSearch] = useState("");
  const [homeShopFilter, setHomeShopFilter] = useState("all"); // "all" | "pending" | "settled"
  const [txnSearch, setTxnSearch] = useState("");
  const [txnFilter, setTxnFilter] = useState("all"); // "all" | "bills" | "payments" | "unassigned"
  const [activeCustomerFilter, setActiveCustomerFilter] = useState("");

  // Modals state
  const [showAddShopModal, setShowAddShopModal] = useState(false);
  const [newName, setNewName] = useState("");
  const [addingShop, setAddingShop] = useState(false);

  const [editShopModal, setEditShopModal] = useState({ open: false, shop: null, name: "", saving: false });
  const [paymentModal, setPaymentModal] = useState({ open: false, customer: null, amount: "", notes: "", saving: false, error: "" });
  const [confirmDialog, setConfirmDialog] = useState({ open: false, title: "", message: "", confirmLabel: "Confirm", danger: true, loading: false, onConfirm: null });
  const [scanShopPickerOpen, setScanShopPickerOpen] = useState(false);
  const [inviteShopId, setInviteShopId] = useState("");

  // DB & Currency
  const [dbStatus, setDbStatus] = useState({ isConnected: false, state: "checking" });
  const [currencyCountry, setCurrencyCountry] = useState(DEFAULT_COUNTRY);
  const [currencySaving, setCurrencySaving] = useState(false);
  const [currencyMessage, setCurrencyMessage] = useState("");

  const fileRef = useRef(null);
  const scanTargetShopRef = useRef(null);
  const toastTimerRef = useRef(null);

  const showToast = (text, type = "info") => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ text, type });
    toastTimerRef.current = setTimeout(() => setToast(null), 4500);
  };

  const formatMoney = (amount) => moneyFmt(amount, currencyCountry.currency, currencyCountry.locale);

  const changeCountry = async (code) => {
    const selected = COUNTRIES.find((c) => c.code === code);
    if (!selected) return;
    setCurrencyCountry(selected);
    setCurrencyMessage("");
    setCurrencySaving(true);
    try {
      await updatePreferencesAPI({
        countryCode: selected.code,
        currency: selected.currency,
        locale: selected.locale,
      });
      setCurrencyMessage("Saved");
      setTimeout(() => setCurrencyMessage(""), 2000);
    } catch (err) {
      setCurrencyMessage(`Error: ${err.message}`);
    } finally {
      setCurrencySaving(false);
    }
  };

  // Restore the authenticated server session on startup
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const session = await getCurrentUser();
        if (!active) return;
        const role = session.user.role || "merchant";
        setCurrentUser(session.user.fullName || session.user.username);
        setCurrentRole(role);
        setCurrencyCountry(countryFromCode(session.user.countryCode));
        setIsLoggedIn(true);

        if (role === "customer") {
          const customer = await getCustomerDashboard();
          if (active) {
            setCustomerData(customer);
            if (customer?.countryCode) {
              setCurrencyCountry(countryFromCode(customer.countryCode));
            }
          }
          return;
        }

        const [health, data] = await Promise.all([getDBHealth(), getShopsFromDB()]);
        if (!active) return;
        setDbStatus(health?.database || { isConnected: false, state: "offline" });
        setShops(data?.shops || []);
      } catch {
        if (active) {
          setIsLoggedIn(false);
          setShops([]);
        }
      } finally {
        if (active) setAuthChecking(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const shop = useMemo(() => shops.find((s) => s.id === selId) || null, [shops, selId]);
  const shopSum = (s) => (s?.transactions || []).reduce((a, t) => a + (t.isPayment ? -(Number(t.total) || 0) : Number(t.total) || 0), 0);
  const grandTotal = useMemo(() => shops.reduce((a, s) => a + shopSum(s), 0), [shops]);
  const totalReceipts = useMemo(() => shops.reduce((a, s) => a + (s.transactions ? s.transactions.length : 0), 0), [shops]);
  const totalItems = useMemo(
    () => shops.reduce((a, s) => a + (s.transactions || []).reduce((b, t) => b + (t.items ? t.items.length : 0), 0), 0),
    [shops]
  );

  const filteredHomeShops = useMemo(() => {
    const q = homeShopSearch.trim().toLowerCase();
    return shops.filter((s) => {
      if (q && !(s.name || "").toLowerCase().includes(q)) return false;
      const bal = shopSum(s);
      if (homeShopFilter === "pending") return bal > 0;
      if (homeShopFilter === "settled") return bal <= 0;
      return true;
    });
  }, [shops, homeShopSearch, homeShopFilter]);

  const goShop = async (id) => {
    setSelId(id);
    scanTargetShopRef.current = id;
    setScreen("shop");
    setSelectedCustomerId("");
    setActiveCustomerFilter("");
    setTxnSearch("");
    setTxnFilter("all");
    setCustomerLoadError("");
    setGeneratedInvite("");
    try {
      const data = await getShopCustomers(id);
      setShopCustomers(data.customers || []);
    } catch (err) {
      setShopCustomers([]);
      setCustomerLoadError(err.message);
    }
  };

  const addShop = async (e) => {
    if (e) e.preventDefault();
    const shopName = newName.trim();
    if (!shopName) {
      showToast("Please enter a shop name.", "error");
      return;
    }
    setAddingShop(true);
    try {
      const res = await createShopInDB(shopName);
      if (res?.shop) {
        setShops((p) => [res.shop, ...p]);
      }
      setNewName("");
      setShowAddShopModal(false);
      showToast(`Shop "${shopName}" created.`, "success");
    } catch (err) {
      showToast(err.message || "Could not create the shop.", "error");
    } finally {
      setAddingShop(false);
    }
  };

  const handleEditShop = async (e) => {
    if (e) e.preventDefault();
    const name = editShopModal.name.trim();
    if (!name || !editShopModal.shop) {
      showToast("Shop name cannot be empty.", "error");
      return;
    }
    setEditShopModal((prev) => ({ ...prev, saving: true }));
    try {
      const res = await updateShopInDB(editShopModal.shop.id, name);
      if (res?.shop) {
        setShops((prev) => prev.map((s) => (s.id === editShopModal.shop.id ? res.shop : s)));
      }
      setEditShopModal({ open: false, shop: null, name: "", saving: false });
      showToast(`Shop renamed to "${name}".`, "success");
    } catch (err) {
      setEditShopModal((prev) => ({ ...prev, saving: false }));
      showToast(err.message || "Could not rename shop.", "error");
    }
  };

  const requestDeleteShop = (s, e) => {
    if (e) e.stopPropagation();
    setConfirmDialog({
      open: true,
      title: "Delete Shop Ledger",
      message: `Are you sure you want to permanently delete "${s.name}" and all ${(s.transactions || []).length} ledger entries?`,
      confirmLabel: "Delete Shop",
      danger: true,
      loading: false,
      onConfirm: async () => {
        setConfirmDialog((prev) => ({ ...prev, loading: true }));
        try {
          await deleteShopFromDB(s.id);
          setShops((p) => p.filter((item) => item.id !== s.id));
          if (selId === s.id) {
            setSelId(null);
            setScreen("home");
          }
          setConfirmDialog((prev) => ({ ...prev, open: false, loading: false }));
          showToast(`Shop "${s.name}" deleted.`, "success");
        } catch (err) {
          setConfirmDialog((prev) => ({ ...prev, loading: false }));
          showToast(err.message || "Could not delete the shop.", "error");
        }
      },
    });
  };

  const handleLogout = async () => {
    try {
      await logoutAPI();
    } finally {
      setIsLoggedIn(false);
      setCurrentUser("Merchant");
      setCurrentRole("merchant");
      setCustomerData(null);
      setShops([]);
      setSelId(null);
      setScanData(null);
      setEditingTxnId(null);
      setScreen("home");
      setToast(null);
    }
  };

  const refreshCustomerDashboard = async () => {
    setCustomerRefreshing(true);
    try {
      const data = await getCustomerDashboard();
      setCustomerData(data);
      if (data?.countryCode) {
        setCurrencyCountry(countryFromCode(data.countryCode));
      }
      showToast("Udhar dashboard updated.", "success");
    } catch (err) {
      showToast(err.message || "Could not refresh dashboard.", "error");
    } finally {
      setCustomerRefreshing(false);
    }
  };

  // Trigger receipt file picker for a specific shop
  const triggerScanForShop = async (shopId) => {
    if (!shopId) {
      if (shops.length === 0) {
        showToast("Create a shop first before scanning a receipt.", "info");
        setShowAddShopModal(true);
        return;
      }
      if (shops.length === 1) {
        await goShop(shops[0].id);
        scanTargetShopRef.current = shops[0].id;
        setTimeout(() => fileRef.current?.click(), 50);
        return;
      }
      setScanShopPickerOpen(true);
      return;
    }
    scanTargetShopRef.current = shopId;
    fileRef.current?.click();
  };

  const handleScan = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const targetShopId = scanTargetShopRef.current || selId;
    if (!targetShopId) {
      showToast("Please select a shop before scanning.", "error");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      showToast("Please choose an image smaller than 8 MB.", "error");
      if (fileRef.current) fileRef.current.value = "";
      return;
    }

    setEditingTxnId(null);
    setScreen("scanning");

    try {
      const base64 = await new Promise((res, rej) => {
        const reader = new FileReader();
        reader.onload = () => res(reader.result.split(",")[1]);
        reader.onerror = rej;
        reader.readAsDataURL(file);
      });
      const imageUrl = URL.createObjectURL(file);

      const parsed = await scanReceiptAPI(base64, file.type || "image/jpeg");

      // Normalize extracted items & automatically ensure scanned bill total is preserved
      let items = Array.isArray(parsed.items)
        ? parsed.items.map((it) => ({
          name: String(it.name || "").trim(),
          qty: safe(it.qty) || 1,
          price: safe(it.price),
        }))
        : [];

      const extractedTotal = Number(parsed.total);
      const hasExtractedTotal = Number.isFinite(extractedTotal) && extractedTotal > 0;
      const itemsSum = items.reduce((s, it) => s + safe(it.qty) * safe(it.price), 0);

      if (hasExtractedTotal && (items.length === 0 || itemsSum === 0)) {
        items = [{ name: "Scanned Bill Total", qty: 1, price: extractedTotal }];
      } else if (hasExtractedTotal && Math.abs(extractedTotal - itemsSum) > 0.5 && extractedTotal > itemsSum) {
        items.push({
          name: "Tax / Other Charges",
          qty: 1,
          price: Number((extractedTotal - itemsSum).toFixed(2)),
        });
      } else if (!items.length) {
        items = [{ name: "", qty: 1, price: 0 }];
      }

      // Auto-match customer if OCR detected a customer name on the bill
      let resolvedCustomerId = selectedCustomerId || "";
      if (!resolvedCustomerId && parsed.detectedCustomer && shopCustomers.length > 0) {
        const hint = parsed.detectedCustomer.toLowerCase();
        const matched = shopCustomers.find((c) => {
          const full = (c.fullName || "").toLowerCase();
          return full === hint || full.includes(hint) || hint.includes(full);
        });
        if (matched) {
          resolvedCustomerId = matched.id;
          setSelectedCustomerId(matched.id);
        }
      }

      const finalSum = Number(
        items.reduce((s, it) => s + safe(it.qty) * safe(it.price), 0).toFixed(2)
      );
      const validAutoItems = items.filter((it) => it.name && it.name.trim());

      // Automatic addition after bill scanning when total > 0 and auto-add is enabled with a known target (or general sale if triggered directly with pre-selected customer)
      if (autoAddAfterScan && finalSum > 0 && validAutoItems.length > 0 && resolvedCustomerId) {
        setSaving(true);
        try {
          const txn = {
            date: parsed.date || todayISO(),
            items: validAutoItems,
            total: finalSum,
            notes: parsed.notes || "Scanned bill",
            isPayment: false,
            customerId: resolvedCustomerId,
          };
          const saveRes = await addTransactionToDB(targetShopId, txn);
          if (saveRes?.shop) {
            setShops((p) => p.map((s) => (s.id === targetShopId ? saveRes.shop : s)));
          }
          const custData = await getShopCustomers(targetShopId);
          setShopCustomers(custData.customers || []);
          const custObj = (custData.customers || []).find((c) => c.id === resolvedCustomerId);
          setScanData(null);
          setScreen("shop");
          showToast(
            `Scanned bill total ${formatMoney(finalSum)} automatically added to ${custObj?.fullName || "customer"}'s Udhar!`,
            "success"
          );
          return;
        } finally {
          setSaving(false);
        }
      }

      setScanData({
        ...parsed,
        items,
        date: parsed.date || todayISO(),
        imageUrl,
        scannedTotal: hasExtractedTotal ? extractedTotal : null,
      });
      setScreen("confirm");
      if (hasExtractedTotal) {
        showToast(`Bill scanned! Detected total: ${formatMoney(extractedTotal)}`, "success");
      } else {
        showToast("Receipt scanned. Review items and save.", "info");
      }
    } catch (err) {
      showToast(err?.message || "Could not read the receipt. Check your connection or API key.", "error");
      setScreen(targetShopId ? "shop" : "home");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const updItem = (i, f, v) =>
    setScanData((d) => ({
      ...d,
      items: d.items.map((it, idx) =>
        idx === i ? { ...it, [f]: f === "name" ? v : v === "" ? "" : parseFloat(v) || 0 } : it
      ),
    }));

  const delItem = (i) =>
    setScanData((d) => ({ ...d, items: d.items.filter((_, idx) => idx !== i) }));

  const addItem = () =>
    setScanData((d) => ({ ...d, items: [...(d.items ?? []), { name: "", qty: 1, price: 0 }] }));

  const confirmSave = async () => {
    if (!scanData || saving) return;

    const validItems = (scanData.items ?? [])
      .filter((it) => it.name && it.name.trim())
      .map((it) => ({ name: it.name.trim(), qty: safe(it.qty) || 1, price: safe(it.price) }));

    if (!validItems.length) {
      showToast("Add at least one item with a name.", "error");
      return;
    }

    const total = Number(validItems.reduce((s, it) => s + it.qty * it.price, 0).toFixed(2));
    if (total <= 0) {
      showToast("Total amount must be greater than 0.", "error");
      return;
    }

    const txnPayload = {
      date: scanData.date || todayISO(),
      items: validItems,
      total,
      notes: scanData.notes?.trim() || null,
      isPayment: false,
      customerId: selectedCustomerId || null,
    };

    setSaving(true);
    try {
      let result;
      if (editingTxnId) {
        result = await updateTransactionInDB(selId, editingTxnId, txnPayload);
      } else {
        result = await addTransactionToDB(selId, txnPayload);
      }
      if (result?.shop) {
        setShops((p) => p.map((s) => (s.id === selId ? result.shop : s)));
      }
      const data = await getShopCustomers(selId);
      setShopCustomers(data.customers || []);

      const assignedCustomer = (data.customers || []).find((c) => c.id === selectedCustomerId);
      setScanData(null);
      setEditingTxnId(null);
      setSelectedCustomerId("");
      setScreen("shop");

      showToast(
        editingTxnId
          ? `Bill updated (${formatMoney(total)}).`
          : assignedCustomer
            ? `Added ${formatMoney(total)} to ${assignedCustomer.fullName}'s Udhar.`
            : `Saved bill of ${formatMoney(total)} to shop ledger.`,
        "success"
      );
    } catch (err) {
      showToast(err.message || "Bill was not saved to the server.", "error");
    } finally {
      setSaving(false);
    }
  };

  const assignBill = async (txnId, customerId) => {
    try {
      const data = await assignTransactionCustomerAPI(selId, txnId, customerId);
      if (data?.shop) {
        setShops((prev) => prev.map((s) => (s.id === selId ? data.shop : s)));
      } else {
        const shopsData = await getShopsFromDB();
        setShops(shopsData?.shops || []);
      }
      const custData = await getShopCustomers(selId);
      setShopCustomers(custData.customers || []);
      showToast(
        customerId ? `Bill assigned to ${data.customerName || "customer"}.` : "Customer unassigned from bill.",
        "success"
      );
    } catch (err) {
      showToast(err.message || "Could not assign the bill.", "error");
    }
  };

  const startEditTransaction = (txn) => {
    setEditingTxnId(txn.id);
    setSelectedCustomerId(txn.customerId || "");
    setScanData({
      items: (txn.items && txn.items.length > 0)
        ? txn.items.map((it) => ({ name: it.name, qty: it.qty ?? 1, price: it.price ?? 0 }))
        : [{ name: "Bill Total", qty: 1, price: txn.total ?? 0 }],
      date: txn.date || todayISO(),
      notes: txn.notes || "",
      imageUrl: null,
      scannedTotal: txn.total ?? null,
    });
    setScreen("confirm");
  };

  const requestDeleteTransaction = (txn) => {
    setConfirmDialog({
      open: true,
      title: txn.isPayment ? "Delete Payment Record" : "Delete Bill",
      message: `Remove this ${txn.isPayment ? "payment" : "bill"} of ${formatMoney(txn.total)} from ${dateFmt(txn.date)}? This will immediately recalculate balances.`,
      confirmLabel: "Delete Entry",
      danger: true,
      loading: false,
      onConfirm: async () => {
        setConfirmDialog((prev) => ({ ...prev, loading: true }));
        try {
          const res = await deleteTransactionFromDB(selId, txn.id);
          if (res?.shop) {
            setShops((prev) => prev.map((s) => (s.id === selId ? res.shop : s)));
          }
          const custData = await getShopCustomers(selId);
          setShopCustomers(custData.customers || []);
          setConfirmDialog((prev) => ({ ...prev, open: false, loading: false }));
          showToast("Transaction deleted.", "success");
        } catch (err) {
          setConfirmDialog((prev) => ({ ...prev, loading: false }));
          showToast(err.message || "Unable to delete transaction.", "error");
        }
      },
    });
  };

  // Auth handlers
  const handleLogin = async (e) => {
    e.preventDefault();
    const identifier = loginForm.username.trim();
    const password = loginForm.password;
    if (!identifier || !password) {
      setLoginError("Please enter username/email and password.");
      return;
    }
    setLoginLoading(true);
    setLoginError("");
    try {
      const result = await loginAPI(identifier, password);
      const role = result.user.role || "merchant";
      setCurrentUser(result.user.fullName || result.user.username);
      setCurrentRole(role);
      setCurrencyCountry(countryFromCode(result.user.countryCode));
      setIsLoggedIn(true);
      setScreen("home");
      if (role === "customer") {
        const custDash = await getCustomerDashboard();
        setCustomerData(custDash);
        if (custDash?.countryCode) setCurrencyCountry(countryFromCode(custDash.countryCode));
        setShops([]);
      } else {
        const [health, data] = await Promise.all([getDBHealth(), getShopsFromDB()]);
        setDbStatus(health?.database || { isConnected: false, state: "offline" });
        setShops(data?.shops || []);
      }
    } catch (err) {
      setLoginError(err.message || "Unable to sign in. Check the server and database.");
    } finally {
      setLoginLoading(false);
    }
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
      const custDash = await getCustomerDashboard();
      setCustomerData(custDash);
      if (custDash?.countryCode) setCurrencyCountry(countryFromCode(custDash.countryCode));
      setShops([]);
      setCustomerLoginNeedsName(false);
    } catch (err) {
      if (
        err.message &&
        (err.message.toLowerCase().includes("enter your name") ||
          err.message.toLowerCase().includes("activate"))
      ) {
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
    if (!fullName.trim()) {
      setSignupError("Please enter your full name.");
      return;
    }
    if (!username.trim() || username.trim().length < 3) {
      setSignupError("Username must be at least 3 characters.");
      return;
    }
    if (!email.trim() || !/^[^@]+@[^@]+\.[^@]+$/.test(email)) {
      setSignupError("Please enter a valid email address.");
      return;
    }
    if (password.length < 8) {
      setSignupError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setSignupError("Passwords do not match.");
      return;
    }
    setSignupError("");
    setSignupLoading(true);
    try {
      const initialCountry = DEFAULT_COUNTRY;
      const result = await signupAPI({
        fullName,
        username,
        email,
        password,
        role,
        inviteCode: customerInvite,
        countryCode: initialCountry.code,
        currency: initialCountry.currency,
        locale: initialCountry.locale,
      });
      setSignupSuccess(true);
      const newRole = result.user.role || "merchant";
      setCurrentUser(result.user.fullName || result.user.username);
      setCurrentRole(newRole);
      setCurrencyCountry(countryFromCode(result.user.countryCode));
      setIsLoggedIn(true);
      setScreen("home");
      setSignupSuccess(false);
      if (newRole === "customer") {
        const custDash = await getCustomerDashboard();
        setCustomerData(custDash);
        if (custDash?.countryCode) setCurrencyCountry(countryFromCode(custDash.countryCode));
        setShops([]);
      } else {
        const [health, data] = await Promise.all([getDBHealth(), getShopsFromDB()]);
        setDbStatus(health?.database || { isConnected: false, state: "offline" });
        setShops(data?.shops || []);
      }
    } catch (err) {
      setSignupSuccess(false);
      setSignupError(err.message || "Could not create account.");
    } finally {
      setSignupLoading(false);
    }
  };

  const makeInvite = async (shopId, customerId = null) => {
    try {
      const result = await createInvitation(Number(shopId), customerId);
      setGeneratedInvite(result.code);
      if (result.customerName) {
        setInviteMessage(`Invite code for ${result.customerName}: ${result.code}`);
      } else {
        setInviteMessage(`Code for ${result.shopName} (valid 30 days)`);
      }
      if (selId && Number(shopId) === selId) {
        const refreshed = await getShopCustomers(selId);
        setShopCustomers(refreshed.customers || []);
      }
      showToast(`Invite code ${result.code} generated!`, "success");
    } catch (err) {
      setInviteMessage(err.message);
      showToast(err.message || "Could not generate invite code.", "error");
    }
  };

  const copyText = (text, key, toastMsg = "Copied to clipboard!") => {
    navigator.clipboard?.writeText(text);
    setCopiedCode(key);
    showToast(toastMsg, "success");
    setTimeout(() => setCopiedCode(""), 2200);
  };

  const copyCustomerInvite = (customer, code) => {
    const targetShop = shops.find((s) => s.id === selId);
    const text = `Hello ${customer.fullName}, here is your invite code to view your Udhar and bills for ${targetShop?.name || "the shop"} on Khatavision: ${code}`;
    copyText(text, code, `Invite message for ${customer.fullName} copied!`);
  };

  const handleRecordPaymentSubmit = async (e) => {
    if (e) e.preventDefault();
    if (!paymentModal.customer) return;
    const amount = Number(paymentModal.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setPaymentModal((prev) => ({ ...prev, error: "Enter a valid payment amount greater than 0." }));
      return;
    }
    setPaymentModal((prev) => ({ ...prev, saving: true, error: "" }));
    try {
      const result = await addTransactionToDB(selId, {
        date: todayISO(),
        items: [],
        total: amount,
        notes: paymentModal.notes.trim() || "Customer payment (allocated oldest bill first)",
        isPayment: true,
        customerId: paymentModal.customer.id,
      });
      if (result.shop) setShops((prev) => prev.map((item) => (item.id === selId ? result.shop : item)));
      const refreshed = await getShopCustomers(selId);
      setShopCustomers(refreshed.customers || []);
      const custName = paymentModal.customer.fullName;
      setPaymentModal({ open: false, customer: null, amount: "", notes: "", saving: false, error: "" });
      showToast(`Payment of ${formatMoney(amount)} recorded for ${custName}!`, "success");
    } catch (err) {
      setPaymentModal((prev) => ({ ...prev, saving: false, error: err.message || "Could not record payment." }));
    }
  };

  const exportShopCSV = () => {
    if (!shop) return;
    const txns = shop.transactions || [];
    const header = ["Date", "Type", "Customer", "Items", "Amount", "Notes"];
    const lines = [
      header,
      ...txns.map((t) => [
        t.date || "",
        t.isPayment ? "Payment" : "Bill",
        t.customerName || shopCustomers.find((c) => String(c.id) === String(t.customerId))?.fullName || "General",
        (t.items || []).map((x) => `${x.name} x${x.qty || 1}`).join("; "),
        t.total ?? 0,
        t.notes || "",
      ]),
    ].map((r) => r.map((v) => '"' + String(v ?? "").replaceAll('"', '""') + '"').join(","));
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${shop.name.replace(/\s+/g, "-").toLowerCase()}-ledger.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Shop ledger CSV downloaded.", "success");
  };

  const pwStrength = (pw) => {
    if (!pw) return 0;
    let score = 0;
    if (pw.length >= 6) score++;
    if (pw.length >= 8) score++;
    if (/[A-Z]/.test(pw)) score++;
    if (/[0-9]/.test(pw)) score++;
    if (/[^A-Za-z0-9]/.test(pw)) score++;
    return score;
  };

  const authBg = {
    minHeight: "100vh",
    background: `linear-gradient(135deg, #f8fafc 0%, #eff6ff 100%)`,
    display: "flex",
    alignItems: "stretch",
    fontFamily: "'DM Sans', system-ui, sans-serif",
  };

  const authInputStyle = {
    width: "100%",
    background: "#f8fafc",
    border: `1.5px solid ${T.border}`,
    borderRadius: 11,
    padding: "12px 14px",
    color: T.text,
    fontSize: 14,
    outline: "none",
    boxSizing: "border-box",
    transition: "border-color 0.2s, box-shadow 0.2s",
  };

  const authCSS = `
    .kv-auth-input:focus { border-color: ${T.gold} !important; background: #fff !important; box-shadow: 0 0 0 3px ${T.gold}20 !important; }
    .kv-btn-gold { transition: transform 0.15s, box-shadow 0.15s; }
    .kv-btn-gold:hover:not(:disabled) { transform: translateY(-1px); box-shadow: 0 8px 24px ${T.gold}40; }
    .kv-link:hover { color: ${T.goldDark} !important; text-decoration: underline; }
    .kv-strength-bar { height:4px; border-radius:99px; flex:1; transition:background 0.3s; }
    .kv-auth-panel { display:flex; flex:1; align-items:center; justify-content:center; padding:24px; }
    .kv-auth-brand { display:none; }
    @media(min-width:900px) {
      .kv-auth-brand { display:flex; flex:1; align-items:center; justify-content:center; border-right:1px solid ${T.border}; }
      .kv-auth-panel { flex:1; max-height:100vh; overflow-y:auto; }
    }
  `;

  // ── Toast Banner ───────────────────────────────────────────────────────────
  const renderToast = () => {
    if (!toast) return null;
    const palette =
      toast.type === "error"
        ? { bg: "#FEF2F2", border: "#FECACA", color: "#B91C1C", icon: "⚠" }
        : toast.type === "success"
          ? { bg: "#ECFDF5", border: "#A7F3D0", color: "#047857", icon: "✓" }
          : { bg: "#EFF6FF", border: "#BFDBFE", color: "#1D4ED8", icon: "ℹ" };
    return (
      <div
        role="status"
        className="kv-toast no-print"
        style={{
          position: "fixed",
          top: 18,
          right: 18,
          zIndex: 10000,
          maxWidth: 420,
          background: palette.bg,
          border: `1.5px solid ${palette.border}`,
          color: palette.color,
          padding: "12px 16px",
          borderRadius: 12,
          boxShadow: "0 12px 32px rgba(15, 23, 42, 0.14)",
          display: "flex",
          alignItems: "center",
          gap: 10,
          fontSize: 13,
          fontWeight: 700,
        }}
      >
        <span>{palette.icon}</span>
        <span style={{ flex: 1 }}>{toast.text}</span>
        <button
          type="button"
          aria-label="Dismiss notification"
          onClick={() => setToast(null)}
          style={{ border: 0, background: "transparent", color: palette.color, cursor: "pointer", fontWeight: 900, padding: 2 }}
        >
          ✕
        </button>
      </div>
    );
  };

  // ── Auth Checking Splash ───────────────────────────────────────────────────
  if (authChecking) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: T.base, gap: 14 }}>
        <div
          style={{
            width: 44,
            height: 44,
            borderRadius: "50%",
            border: `3px solid ${T.border}`,
            borderTopColor: T.gold,
            animation: "kvSpin 0.8s linear infinite",
          }}
        />
        <div style={{ fontSize: 14, fontWeight: 700, color: T.muted }}>Loading Khatavision…</div>
      </div>
    );
  }

  // ── Login View ─────────────────────────────────────────────────────────────
  const renderLogin = () => (
    <div style={authBg}>
      <style>{authCSS}</style>

      <div className="kv-auth-brand" style={{ flexDirection: "column", padding: "60px 56px", background: "linear-gradient(160deg, #eff6ff 0%, #dbeafe 100%)" }}>
        <div className="kv-animate-in">
          <div style={{ fontSize: 13, letterSpacing: 3, color: T.gold, fontWeight: 800, marginBottom: 18, textTransform: "uppercase" }}>
            ✦ Khatavision
          </div>
          <div style={{ fontSize: "clamp(2.4rem,4vw,3.4rem)", fontWeight: 900, letterSpacing: -2, color: T.text, lineHeight: 1.08, marginBottom: 18 }}>
            Your digital<br /><span style={{ color: T.gold }}>Khata Vision</span>
          </div>
          <div style={{ fontSize: 15, color: T.muted, lineHeight: 1.7, maxWidth: 360, marginBottom: 36 }}>
            Scan bills with OCR, automatically add totals to your shop ledger, and share live Udhar tracking with customers.
          </div>
          {[
            { icon: "📷", label: "Auto-Total Bill Scanner" },
            { icon: "📒", label: "Multi-Shop Credit Ledger" },
            { icon: "🔑", label: "Instant Customer Invite Portal" },
          ].map((f) => (
            <div key={f.label} style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
              <div
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 10,
                  background: "#fff",
                  border: `1px solid ${T.goldRim}`,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 16,
                  boxShadow: "0 2px 8px rgba(37,99,235,0.08)",
                }}
              >
                {f.icon}
              </div>
              <span style={{ fontSize: 14, color: T.text, fontWeight: 600 }}>{f.label}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="kv-auth-panel">
        <div
          className="kv-animate-in"
          style={{
            width: "100%",
            maxWidth: 430,
            background: T.card,
            border: `1px solid ${T.border}`,
            borderRadius: 22,
            padding: "30px 26px",
            boxShadow: "0 20px 56px rgba(15,23,42,0.08)",
          }}
        >
          <div style={{ display: "flex", background: "#f1f5f9", padding: 4, borderRadius: 12, marginBottom: 22 }}>
            <button
              type="button"
              onClick={() => {
                setAuthRoleTab("merchant");
                setLoginError("");
                setCustomerLoginError("");
              }}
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
              }}
            >
              🏪 Shopkeeper
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthRoleTab("customer");
                setLoginError("");
                setCustomerLoginError("");
              }}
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
              }}
            >
              👤 Customer (View Udhar)
            </button>
          </div>

          {authRoleTab === "customer" ? (
            <div>
              <div style={{ textAlign: "center", marginBottom: 22 }}>
                <div
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    width: 52,
                    height: 52,
                    borderRadius: 16,
                    background: T.goldDim,
                    border: `1px solid ${T.goldRim}`,
                    fontSize: 24,
                    marginBottom: 12,
                  }}
                >
                  📋
                </div>
                <div style={{ fontSize: 24, fontWeight: 900, letterSpacing: -0.8, color: T.text }}>Customer Portal</div>
                <div style={{ marginTop: 5, color: T.muted, fontSize: 13 }}>
                  Enter your invite code to view your Udhar &amp; bills
                </div>
              </div>

              <form onSubmit={handleCustomerLogin}>
                <div style={{ marginBottom: 14 }}>
                  <label style={{ display: "block", fontSize: 11, color: T.muted, marginBottom: 6, fontWeight: 700, letterSpacing: 0.5 }}>
                    SHOP INVITATION CODE
                  </label>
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
                      fontWeight: 800,
                      textTransform: "uppercase",
                    }}
                  />
                  <div style={{ fontSize: 11, color: T.muted, marginTop: 5 }}>
                    Enter the code shared by your shopkeeper
                  </div>
                </div>

                <div style={{ marginBottom: 18 }}>
                  <label
                    style={{
                      display: "block",
                      fontSize: 11,
                      color: customerLoginNeedsName ? T.gold : T.muted,
                      marginBottom: 6,
                      fontWeight: 700,
                      letterSpacing: 0.5,
                    }}
                  >
                    YOUR NAME {customerLoginNeedsName ? "(REQUIRED TO ACTIVATE)" : "(OPTIONAL FOR RETURNING)"}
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
                      borderColor: customerLoginNeedsName ? T.gold : T.border,
                    }}
                  />
                  <div style={{ fontSize: 11, color: customerLoginNeedsName ? T.gold : T.muted, marginTop: 4 }}>
                    {customerLoginNeedsName
                      ? "Enter your name once so your shopkeeper recognizes your account"
                      : "Only needed on your first login with a brand-new code"}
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
                    background: `linear-gradient(135deg, ${T.gold}, ${T.goldDark})`,
                    color: "#fff",
                    padding: "14px 16px",
                    fontWeight: 800,
                    fontSize: 15,
                    cursor: "pointer",
                    marginBottom: 12,
                  }}
                >
                  {customerLoginLoading ? "Checking Code…" : "View My Udhar →"}
                </button>

                <div style={{ background: "#f8fafc", border: `1px solid ${T.border}`, borderRadius: 10, padding: "11px 13px", fontSize: 12, color: T.muted, marginBottom: 14 }}>
                  💡 <b>No password needed:</b> Enter your invite code anytime to check your pending balance, itemized bills, and payments.
                </div>

                <div style={{ textAlign: "center", fontSize: 13, color: T.muted }}>
                  Are you a shopkeeper?{" "}
                  <button
                    type="button"
                    className="kv-link"
                    onClick={() => {
                      setAuthRoleTab("merchant");
                      setCustomerLoginError("");
                    }}
                    style={{ background: "none", border: "none", color: T.gold, fontWeight: 700, cursor: "pointer", fontSize: 13, padding: 0 }}
                  >
                    Switch to Shopkeeper sign in
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <div>
              <div style={{ textAlign: "center", marginBottom: 24 }}>
                <div
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    width: 52,
                    height: 52,
                    borderRadius: 16,
                    background: T.goldDim,
                    border: `1px solid ${T.goldRim}`,
                    fontSize: 24,
                    marginBottom: 12,
                  }}
                >
                  🏪
                </div>
                <div style={{ fontSize: 25, fontWeight: 900, letterSpacing: -0.8, color: T.text }}>Welcome back</div>
                <div style={{ marginTop: 5, color: T.muted, fontSize: 13 }}>Sign in to your Khatavision merchant account</div>
              </div>

              <form onSubmit={handleLogin}>
                <div style={{ marginBottom: 14 }}>
                  <label style={{ display: "block", fontSize: 11, color: T.muted, marginBottom: 6, fontWeight: 700, letterSpacing: 0.5 }}>
                    USERNAME / EMAIL
                  </label>
                  <input
                    className="kv-auth-input"
                    type="text"
                    autoComplete="username"
                    value={loginForm.username}
                    placeholder="e.g. admin or shop@gmail.com"
                    onChange={(e) => setLoginForm({ ...loginForm, username: e.target.value })}
                    style={authInputStyle}
                  />
                </div>

                <div style={{ marginBottom: 18 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                    <label style={{ fontSize: 11, color: T.muted, fontWeight: 700, letterSpacing: 0.5 }}>PASSWORD</label>
                    <button
                      type="button"
                      onClick={() => setShowLoginPw((p) => !p)}
                      style={{ background: "none", border: "none", color: T.muted, fontSize: 11, fontWeight: 600, cursor: "pointer", padding: 0 }}
                    >
                      {showLoginPw ? "Hide" : "Show"}
                    </button>
                  </div>
                  <input
                    className="kv-auth-input"
                    type={showLoginPw ? "text" : "password"}
                    autoComplete="current-password"
                    value={loginForm.password}
                    placeholder="Your password"
                    onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                    style={authInputStyle}
                  />
                </div>

                {loginError && (
                  <div style={{ background: T.redDim, color: T.red, border: `1px solid ${T.red}45`, padding: "10px 12px", borderRadius: 10, fontSize: 12, marginBottom: 16 }}>
                    {loginError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loginLoading}
                  className="kv-btn-gold"
                  style={{
                    width: "100%",
                    border: "none",
                    borderRadius: 12,
                    background: `linear-gradient(135deg, ${T.gold}, ${T.goldDark})`,
                    color: "#fff",
                    padding: "14px 16px",
                    fontWeight: 800,
                    fontSize: 15,
                    cursor: "pointer",
                    marginBottom: 14,
                  }}
                >
                  {loginLoading ? "Signing In…" : "Merchant Sign In →"}
                </button>

                <div style={{ textAlign: "center", fontSize: 13, color: T.muted, marginBottom: 12 }}>
                  Don&apos;t have an account?{" "}
                  <button
                    type="button"
                    className="kv-link"
                    onClick={() => {
                      setAuthView("signup");
                      setLoginError("");
                    }}
                    style={{ background: "none", border: "none", color: T.gold, fontWeight: 700, cursor: "pointer", fontSize: 13, padding: 0 }}
                  >
                    Create account
                  </button>
                </div>

                <div style={{ textAlign: "center", fontSize: 13, color: T.muted, borderTop: `1px solid ${T.border}`, paddingTop: 12 }}>
                  Are you a customer?{" "}
                  <button
                    type="button"
                    className="kv-link"
                    onClick={() => {
                      setAuthRoleTab("customer");
                      setLoginError("");
                    }}
                    style={{ background: "none", border: "none", color: T.gold, fontWeight: 700, cursor: "pointer", fontSize: 13, padding: 0 }}
                  >
                    Login with Invite Code →
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  // ── Signup View ────────────────────────────────────────────────────────────
  const renderSignup = () => {
    const strength = pwStrength(signupForm.password);
    const strengthLabels = ["", "Weak", "Fair", "Good", "Strong", "Very Strong"];
    const strengthColors = [T.border, T.red, "#e0851a", "#ca8a04", T.green, T.green];

    return (
      <div style={authBg}>
        <style>{authCSS}</style>

        <div className="kv-auth-brand" style={{ flexDirection: "column", padding: "60px 56px", background: "linear-gradient(160deg, #eff6ff 0%, #dbeafe 100%)" }}>
          <div className="kv-animate-in">
            <div style={{ fontSize: 13, letterSpacing: 3, color: T.gold, fontWeight: 800, marginBottom: 18, textTransform: "uppercase" }}>
              ✦ Khatavision
            </div>
            <div style={{ fontSize: "clamp(2.4rem,4vw,3.4rem)", fontWeight: 900, letterSpacing: -2, color: T.text, lineHeight: 1.08, marginBottom: 18 }}>
              Start tracking<br /><span style={{ color: T.gold }}>for free</span>
            </div>
            <div style={{ fontSize: 15, color: T.muted, lineHeight: 1.7, maxWidth: 360, marginBottom: 36 }}>
              Join shopkeepers who digitize their Khata with automatic OCR bill total extraction.
            </div>
            {[
              { icon: "🔒", label: "Private & secure MongoDB ledger sync" },
              { icon: "📊", label: "Real-time overview across all shops" },
              { icon: "🧾", label: "Automatic receipt scanning & item extraction" },
            ].map((f) => (
              <div key={f.label} style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
                <div style={{ width: 38, height: 38, borderRadius: 10, background: "#fff", border: `1px solid ${T.goldRim}`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16 }}>
                  {f.icon}
                </div>
                <span style={{ fontSize: 14, color: T.text, fontWeight: 600 }}>{f.label}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="kv-auth-panel">
          <div
            className="kv-animate-in"
            style={{
              width: "100%",
              maxWidth: 440,
              background: T.card,
              border: `1px solid ${T.border}`,
              borderRadius: 22,
              padding: "30px 26px",
              boxShadow: "0 20px 56px rgba(15,23,42,0.08)",
            }}
          >
            {signupSuccess ? (
              <div style={{ textAlign: "center", padding: "48px 0" }}>
                <div style={{ fontSize: 48, marginBottom: 12 }}>🎉</div>
                <div style={{ fontSize: 22, fontWeight: 800, color: T.text, marginBottom: 8 }}>Account created!</div>
                <div style={{ fontSize: 14, color: T.muted }}>Logging you in…</div>
              </div>
            ) : (
              <>
                <div style={{ textAlign: "center", marginBottom: 20 }}>
                  <div style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 48, height: 48, borderRadius: 14, background: T.goldDim, border: `1px solid ${T.goldRim}`, fontSize: 22, marginBottom: 10 }}>
                    ✨
                  </div>
                  <div style={{ fontSize: 24, fontWeight: 900, letterSpacing: -0.8, color: T.text }}>Create account</div>
                  <div style={{ marginTop: 4, color: T.muted, fontSize: 13 }}>Join Khatavision — it&apos;s free</div>
                </div>

                <form onSubmit={handleSignup}>
                  <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
                    {[
                      { value: "merchant", label: "🏪 Shopkeeper" },
                      { value: "customer", label: "👤 Customer" },
                    ].map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => setSignupForm({ ...signupForm, role: option.value })}
                        style={{
                          flex: 1,
                          padding: 10,
                          borderRadius: 10,
                          border: `1.5px solid ${signupForm.role === option.value ? T.gold : T.border}`,
                          background: signupForm.role === option.value ? T.goldDim : T.card,
                          color: signupForm.role === option.value ? T.gold : T.text,
                          fontWeight: 700,
                          cursor: "pointer",
                          fontSize: 13,
                        }}
                      >
                        {option.label}
                      </button>
                    ))}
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
                            setCustomerLoginForm((prev) => ({ ...prev, inviteCode: signupForm.inviteCode }));
                          }
                        }}
                        style={{ marginTop: 6, border: 0, background: "#059669", color: "#fff", padding: "5px 12px", borderRadius: 6, fontWeight: 700, cursor: "pointer", fontSize: 11 }}
                      >
                        Go to Customer Login →
                      </button>
                    </div>
                  )}

                  {signupForm.role === "customer" && (
                    <div style={{ marginBottom: 12 }}>
                      <label style={{ display: "block", fontSize: 11, color: T.muted, marginBottom: 6, fontWeight: 700 }}>
                        SHOP INVITATION CODE
                      </label>
                      <input
                        className="kv-auth-input"
                        value={signupForm.inviteCode}
                        onChange={(e) => setSignupForm({ ...signupForm, inviteCode: e.target.value.toUpperCase() })}
                        placeholder="Enter code from shopkeeper"
                        style={authInputStyle}
                      />
                    </div>
                  )}

                  <div style={{ marginBottom: 12 }}>
                    <label style={{ display: "block", fontSize: 11, color: T.muted, marginBottom: 6, fontWeight: 700, letterSpacing: 0.5 }}>
                      FULL NAME
                    </label>
                    <input
                      className="kv-auth-input"
                      type="text"
                      autoComplete="name"
                      placeholder="e.g. Raju Sharma"
                      value={signupForm.fullName}
                      onChange={(e) => setSignupForm({ ...signupForm, fullName: e.target.value })}
                      style={authInputStyle}
                    />
                  </div>

                  <div style={{ display: "flex", gap: 10, marginBottom: 12 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <label style={{ display: "block", fontSize: 11, color: T.muted, marginBottom: 6, fontWeight: 700, letterSpacing: 0.5 }}>
                        USERNAME
                      </label>
                      <input
                        className="kv-auth-input"
                        type="text"
                        autoComplete="username"
                        placeholder="min. 3 chars"
                        value={signupForm.username}
                        onChange={(e) => setSignupForm({ ...signupForm, username: e.target.value.toLowerCase().replace(/\s/g, "") })}
                        style={authInputStyle}
                      />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <label style={{ display: "block", fontSize: 11, color: T.muted, marginBottom: 6, fontWeight: 700, letterSpacing: 0.5 }}>
                        EMAIL
                      </label>
                      <input
                        className="kv-auth-input"
                        type="email"
                        autoComplete="email"
                        placeholder="you@example.com"
                        value={signupForm.email}
                        onChange={(e) => setSignupForm({ ...signupForm, email: e.target.value })}
                        style={authInputStyle}
                      />
                    </div>
                  </div>

                  <div style={{ marginBottom: 10 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                      <label style={{ fontSize: 11, color: T.muted, fontWeight: 700, letterSpacing: 0.5 }}>PASSWORD</label>
                      <button
                        type="button"
                        onClick={() => setShowSignupPw((p) => !p)}
                        style={{ background: "none", border: "none", color: T.muted, fontSize: 11, fontWeight: 600, cursor: "pointer", padding: 0 }}
                      >
                        {showSignupPw ? "Hide" : "Show"}
                      </button>
                    </div>
                    <input
                      className="kv-auth-input"
                      autoComplete="new-password"
                      placeholder="min. 8 characters"
                      type={showSignupPw ? "text" : "password"}
                      value={signupForm.password}
                      onChange={(e) => setSignupForm({ ...signupForm, password: e.target.value })}
                      style={authInputStyle}
                    />
                    {signupForm.password && (
                      <div style={{ marginTop: 7 }}>
                        <div style={{ display: "flex", gap: 4, marginBottom: 4 }}>
                          {[1, 2, 3, 4, 5].map((i) => (
                            <div key={i} className="kv-strength-bar" style={{ background: i <= strength ? strengthColors[strength] : T.border }} />
                          ))}
                        </div>
                        <div style={{ fontSize: 11, color: strengthColors[strength], fontWeight: 600 }}>{strengthLabels[strength]}</div>
                      </div>
                    )}
                  </div>

                  <div style={{ marginBottom: 16 }}>
                    <label style={{ display: "block", fontSize: 11, color: T.muted, marginBottom: 6, fontWeight: 700, letterSpacing: 0.5 }}>
                      CONFIRM PASSWORD
                    </label>
                    <input
                      className="kv-auth-input"
                      autoComplete="new-password"
                      placeholder="Repeat password"
                      type={showSignupPw ? "text" : "password"}
                      value={signupForm.confirmPassword}
                      onChange={(e) => setSignupForm({ ...signupForm, confirmPassword: e.target.value })}
                      style={{
                        ...authInputStyle,
                        borderColor: signupForm.confirmPassword
                          ? signupForm.confirmPassword === signupForm.password
                            ? T.green
                            : T.red
                          : T.border,
                      }}
                    />
                    {signupForm.confirmPassword && signupForm.confirmPassword === signupForm.password && (
                      <div style={{ fontSize: 11, color: T.green, marginTop: 5, fontWeight: 600 }}>✓ Passwords match</div>
                    )}
                  </div>

                  {signupError && (
                    <div style={{ background: T.redDim, color: T.red, border: `1px solid ${T.red}45`, padding: "10px 12px", borderRadius: 10, fontSize: 12, marginBottom: 14 }}>
                      ⚠ {signupError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={signupLoading}
                    className="kv-btn-gold"
                    style={{
                      width: "100%",
                      border: "none",
                      borderRadius: 12,
                      background: `linear-gradient(135deg, ${T.gold}, ${T.goldDark})`,
                      color: "#fff",
                      padding: "14px 16px",
                      fontWeight: 800,
                      fontSize: 15,
                      cursor: "pointer",
                      marginBottom: 14,
                    }}
                  >
                    {signupLoading ? "Creating Account…" : "Create Account →"}
                  </button>

                  <div style={{ textAlign: "center", fontSize: 13, color: T.muted }}>
                    Already have an account?{" "}
                    <button
                      type="button"
                      className="kv-link"
                      onClick={() => {
                        setAuthView("login");
                        setSignupError("");
                        setSignupForm({ fullName: "", username: "", email: "", password: "", confirmPassword: "", role: "merchant", inviteCode: "" });
                      }}
                      style={{ background: "none", border: "none", color: T.gold, fontWeight: 700, cursor: "pointer", fontSize: 13, padding: 0 }}
                    >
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

  // ── Customer Dashboard ─────────────────────────────────────────────────────
  const renderCustomerDashboard = () => {
    const d = customerData || {};
    const fmt = (v) => formatMoney(v || 0);

    const allBills = d.bills || [];
    const unpaidBills = allBills.filter((b) => (b.balance ?? b.total) > 0);
    const settledBills = allBills.filter((b) => (b.balance ?? b.total) <= 0);
    const statusFilteredBills = billFilter === "unpaid" ? unpaidBills : billFilter === "paid" ? settledBills : allBills;
    const q = customerBillSearch.trim().toLowerCase();
    const displayedBills = q
      ? statusFilteredBills.filter((b) => {
        const itemStr = (b.items || []).map((i) => i.name).join(" ").toLowerCase();
        return (
          String(b.id).includes(q) ||
          (b.date || "").toLowerCase().includes(q) ||
          (b.notes || "").toLowerCase().includes(q) ||
          itemStr.includes(q)
        );
      })
      : statusFilteredBills;

    const printBill = (bill) => {
      const esc = (value) =>
        String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
      const rows = (bill.items || [])
        .map(
          (item) =>
            `<tr><td>${esc(item.name)}</td><td>${esc(item.qty ?? 1)}</td><td>${esc(fmt(item.price ?? 0))}</td><td>${esc(
              fmt((Number(item.qty) || 1) * (Number(item.price) || 0))
            )}</td></tr>`
        )
        .join("");
      const popup = window.open("", "_blank", "width=760,height=800");
      if (!popup) {
        showToast("Allow pop-ups to print or save this receipt as PDF.", "error");
        return;
      }
      popup.document.write(
        `<!doctype html><html><head><title>Khatavision receipt ${esc(bill.id)}</title><style>body{font:14px Arial,sans-serif;padding:32px;color:#172033}h1{margin:0 0 4px;color:#2563eb}table{width:100%;border-collapse:collapse;margin-top:24px}th,td{padding:10px;border-bottom:1px solid #ddd;text-align:left}.total{text-align:right;font-size:20px;font-weight:bold;margin-top:24px}@media print{button{display:none}}</style></head><body><h1>Khatavision</h1><p>${esc(
          d.shop?.name
        )} · Bill #${esc(bill.id)}</p><p>Date: ${esc(dateFmt(bill.date))}</p><table><thead><tr><th>Item</th><th>Qty</th><th>Rate</th><th>Amount</th></tr></thead><tbody>${rows || "<tr><td colspan='4'>Bill details unavailable</td></tr>"
        }</tbody></table><p class="total">Bill total: ${esc(fmt(bill.total))}</p><p>Paid: ${esc(
          fmt(bill.paidAmount || 0)
        )} · Balance: ${esc(fmt(bill.balance ?? bill.total))}</p><p>Thank you.</p><button onclick="window.print()">Print / Save as PDF</button><script>setTimeout(()=>window.print(),300)</script></body></html>`
      );
      popup.document.close();
    };

    const exportCustomerCSV = () => {
      const header = ["Date", "Type", "Bill #", "Items", "Total", "Paid", "Balance", "Notes"];
      const billRows = allBills.map((b) => [
        b.date || "",
        "Bill",
        b.id,
        (b.items || []).map((i) => `${i.name} x${i.qty ?? 1}`).join("; "),
        b.total ?? 0,
        b.paidAmount ?? 0,
        b.balance ?? b.total ?? 0,
        b.notes || "",
      ]);
      const paymentRows = (d.payments || []).map((p) => [
        p.date || "",
        "Payment",
        p.id,
        "",
        p.total ?? 0,
        p.total ?? 0,
        0,
        p.notes || "",
      ]);
      const lines = [header, ...billRows, ...paymentRows].map((r) =>
        r.map((v) => '"' + String(v ?? "").replaceAll('"', '""') + '"').join(",")
      );
      const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `khatavision-udhar-${(d.shop?.name || "statement").toLowerCase().replace(/\s+/g, "-")}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      showToast("Customer statement CSV downloaded.", "success");
    };

    const smallBtn = {
      border: `1px solid ${T.border}`,
      background: "#fff",
      borderRadius: 8,
      padding: "6px 11px",
      cursor: "pointer",
      fontSize: 12,
      fontWeight: 600,
      color: T.text,
    };

    return (
      <div className="kv-animate-in" style={{ minHeight: "100vh", background: T.base, color: T.text, padding: "24px 16px" }}>
        {renderToast()}
        <div style={{ maxWidth: 1100, margin: "0 auto" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 20 }}>
            <div>
              <div style={{ fontSize: 12, letterSpacing: 2, color: T.gold, fontWeight: 800, textTransform: "uppercase" }}>
                ✦ Khatavision Customer Portal
              </div>
              <div style={{ fontSize: 26, fontWeight: 900, marginTop: 2 }}>Welcome, {currentUser}</div>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {d.shop && (
                <button type="button" className="kv-btn-soft" onClick={exportCustomerCSV} style={{ padding: "9px 14px", border: `1px solid ${T.border}`, borderRadius: 10, background: "#fff", color: T.text, fontWeight: 700, cursor: "pointer", fontSize: 13 }}>
                  ↓ Download CSV
                </button>
              )}
              <button
                type="button"
                className="kv-btn-soft"
                onClick={refreshCustomerDashboard}
                disabled={customerRefreshing}
                style={{ padding: "9px 16px", border: `1px solid ${T.border}`, borderRadius: 10, background: "#fff", color: T.text, fontWeight: 700, cursor: "pointer", fontSize: 13 }}
              >
                {customerRefreshing ? "Refreshing…" : "↻ Refresh"}
              </button>
              <button
                type="button"
                onClick={handleLogout}
                style={{ padding: "9px 16px", border: 0, borderRadius: 10, background: T.redDim, color: T.red, fontWeight: 700, cursor: "pointer", fontSize: 13 }}
              >
                Sign Out
              </button>
            </div>
          </div>

          {d.shop ? (
            <>
              <div
                style={{
                  background: (d.outstanding || 0) > 0 ? "linear-gradient(135deg, #fff1f2, #ffe4e6)" : "linear-gradient(135deg, #ecfdf5, #d1fae5)",
                  border: `1.5px solid ${(d.outstanding || 0) > 0 ? "#f43f5e" : "#10b981"}`,
                  borderRadius: 18,
                  padding: "24px 26px",
                  marginBottom: 22,
                  boxShadow: "0 6px 24px rgba(15,23,42,0.05)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 16,
                }}
              >
                <div>
                  <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: 1.4, textTransform: "uppercase", color: (d.outstanding || 0) > 0 ? "#be123c" : "#047857" }}>
                    {(d.outstanding || 0) > 0 ? "⚠ Outstanding Udhar (Balance Due)" : "✅ Khata Settled (No Pending Udhar)"}
                  </div>
                  <div style={{ fontSize: "clamp(2.2rem, 4vw, 3rem)", fontWeight: 900, color: (d.outstanding || 0) > 0 ? "#9f1239" : "#065f46", marginTop: 4, letterSpacing: -1, fontVariantNumeric: "tabular-nums" }}>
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
                        type="button"
                        onClick={() => copyText(d.inviteCode, "cust_dash", "Login code copied!")}
                        style={{ marginLeft: 8, border: 0, background: "none", color: T.gold, fontWeight: 700, cursor: "pointer", fontSize: 11 }}
                      >
                        {copiedCode === "cust_dash" ? "✓ Copied" : "Copy"}
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))", gap: 14, marginBottom: 24 }}>
                {[
                  ["Total Purchases (Billed)", d.totalBilled, "#eff6ff", T.gold, false],
                  ["Total Payments Made", d.totalPaid, "#ecfdf5", T.green, false],
                  ["Pending Udhar (Balance)", d.outstanding, (d.outstanding || 0) > 0 ? "#fff1f2" : "#f8fafc", (d.outstanding || 0) > 0 ? T.red : T.text, false],
                  ["Total Bills Count", allBills.length, "#f8fafc", T.text, true],
                ].map(([label, value, bg, textColor, isCount]) => (
                  <div key={label} className="kv-card-hover" style={{ background: bg, border: `1px solid ${T.border}`, padding: 18, borderRadius: 14 }}>
                    <div style={{ fontSize: 12, color: T.muted, fontWeight: 600 }}>{label}</div>
                    <div style={{ fontSize: 24, fontWeight: 900, marginTop: 6, color: textColor, fontVariantNumeric: "tabular-nums" }}>
                      {isCount ? value : fmt(value)}
                    </div>
                  </div>
                ))}
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(320px,1fr))", gap: 18 }}>
                <section style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 16, padding: 20 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, flexWrap: "wrap", gap: 8 }}>
                    <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>My Bills</h3>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {[
                        { id: "all", label: `All (${allBills.length})` },
                        { id: "unpaid", label: `Udhar (${unpaidBills.length})` },
                        { id: "paid", label: `Settled (${settledBills.length})` },
                      ].map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setBillFilter(f.id)}
                          style={{
                            padding: "5px 10px",
                            borderRadius: 8,
                            border: `1px solid ${billFilter === f.id ? T.gold : T.border}`,
                            background: billFilter === f.id ? T.goldDim : "#fff",
                            color: billFilter === f.id ? T.gold : T.muted,
                            fontWeight: 700,
                            fontSize: 11,
                            cursor: "pointer",
                          }}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <input
                    value={customerBillSearch}
                    onChange={(e) => setCustomerBillSearch(e.target.value)}
                    placeholder="Search bills by item, #ID, or date..."
                    style={{
                      width: "100%",
                      padding: "9px 12px",
                      borderRadius: 9,
                      border: `1px solid ${T.border}`,
                      background: T.cardUp,
                      fontSize: 13,
                      marginBottom: 12,
                    }}
                  />

                  {displayedBills.length ? (
                    displayedBills.map((b) => (
                      <div key={b.id} style={{ padding: "14px 0", borderBottom: `1px solid ${T.border}` }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <button
                              type="button"
                              onClick={() => setExpandedBillId(expandedBillId === b.id ? null : b.id)}
                              style={{ border: 0, background: "none", color: T.gold, fontWeight: 700, cursor: "pointer", padding: 0, fontSize: 14 }}
                            >
                              Bill #{b.id}
                            </button>
                            <span style={{ fontSize: 12, color: T.muted }}>· {dateFmt(b.date)}</span>
                          </div>
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <span
                              style={{
                                padding: "3px 8px",
                                borderRadius: 6,
                                fontSize: 11,
                                fontWeight: 700,
                                background: (b.balance || 0) > 0 ? T.redDim : T.greenDim,
                                color: (b.balance || 0) > 0 ? T.red : T.green,
                              }}
                            >
                              {(b.balance || 0) > 0 ? `Udhar: ${fmt(b.balance ?? b.total)}` : "✓ Paid in Full"}
                            </span>
                            <b style={{ fontSize: 15, fontVariantNumeric: "tabular-nums" }}>{fmt(b.total)}</b>
                          </div>
                        </div>

                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: T.muted, marginTop: 6 }}>
                          <span>
                            Paid towards bill: <b style={{ color: T.green }}>{fmt(b.paidAmount || 0)}</b>
                          </span>
                          <span>
                            Remaining: <b style={{ color: (b.balance || 0) > 0 ? T.red : T.green }}>{fmt(b.balance ?? b.total)}</b>
                          </span>
                        </div>

                        <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
                          <button type="button" className="kv-btn-soft" onClick={() => setExpandedBillId(expandedBillId === b.id ? null : b.id)} style={smallBtn}>
                            {expandedBillId === b.id ? "▲ Hide Items" : `▼ View Items (${(b.items || []).length})`}
                          </button>
                          <button type="button" className="kv-btn-soft" onClick={() => printBill(b)} style={smallBtn}>
                            🖨️ Print / Save PDF
                          </button>
                        </div>

                        {expandedBillId === b.id && (
                          <div style={{ marginTop: 12, background: "#f8fafc", border: `1px solid ${T.border}`, borderRadius: 10, padding: 12 }}>
                            <div style={{ fontSize: 11, fontWeight: 700, color: T.muted, marginBottom: 8, textTransform: "uppercase", letterSpacing: 0.5 }}>
                              Purchased Items
                            </div>
                            {(b.items || []).length ? (
                              (b.items || []).map((it, i) => (
                                <div
                                  key={i}
                                  style={{
                                    display: "flex",
                                    justifyContent: "space-between",
                                    gap: 8,
                                    fontSize: 12,
                                    padding: "5px 0",
                                    borderBottom: i < b.items.length - 1 ? "1px dashed #e2e8f0" : "none",
                                  }}
                                >
                                  <span>
                                    {it.name} <span style={{ color: T.muted }}>× {it.qty ?? 1} @ {fmt(it.price ?? 0)}</span>
                                  </span>
                                  <b>{fmt((Number(it.qty) || 1) * (Number(it.price) || 0))}</b>
                                </div>
                              ))
                            ) : (
                              <div style={{ fontSize: 12, color: T.muted }}>No individual items recorded for this bill.</div>
                            )}
                            {b.notes && <p style={{ fontSize: 12, color: T.muted, margin: "8px 0 0" }}>Notes: {b.notes}</p>}
                          </div>
                        )}
                      </div>
                    ))
                  ) : (
                    <div style={{ textAlign: "center", padding: "30px 0", color: T.muted, fontSize: 13 }}>
                      {billFilter === "unpaid" ? "Great news! You have no unpaid bills." : "No bills found matching your filter."}
                    </div>
                  )}
                </section>

                <section style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 16, padding: 20 }}>
                  <h3 style={{ margin: "0 0 16px", fontSize: 18, fontWeight: 800 }}>Payment History</h3>
                  {(d.payments || []).length ? (
                    (d.payments || []).map((b) => (
                      <div key={b.id} style={{ padding: "12px 0", borderBottom: `1px solid ${T.border}` }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                          <div>
                            <div style={{ fontSize: 13, fontWeight: 700 }}>Payment Received</div>
                            <div style={{ fontSize: 12, color: T.muted, marginTop: 2 }}>{dateFmt(b.date)}</div>
                          </div>
                          <b style={{ color: T.green, fontSize: 15, fontVariantNumeric: "tabular-nums" }}>+ {fmt(b.total)}</b>
                        </div>
                        <div style={{ fontSize: 11, color: T.muted, marginTop: 6, background: "#f8fafc", padding: "5px 8px", borderRadius: 6 }}>
                          {(b.allocations || []).length
                            ? `Applied to Bill(s): ${b.allocations.map((a) => `#${a.billId} (${fmt(a.amount)})`).join(", ")}`
                            : "Payment credited to account"}
                        </div>
                      </div>
                    ))
                  ) : (
                    <p style={{ color: T.muted, textAlign: "center", padding: "30px 0", fontSize: 13 }}>No payments recorded yet.</p>
                  )}
                </section>
              </div>
            </>
          ) : (
            <div style={{ background: T.card, padding: 28, borderRadius: 16, border: `1px solid ${T.border}`, textAlign: "center" }}>
              <div style={{ fontSize: 32, marginBottom: 12 }}>⚠</div>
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

  // ── Merchant Home View ─────────────────────────────────────────────────────
  const renderHome = () => (
    <div className="khata-home kv-animate-in">
      <div style={{ background: T.card, borderBottom: `1px solid ${T.border}`, padding: "18px clamp(16px, 4vw, 40px) 18px" }}>
        <div
          className="no-print"
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 16,
            paddingBottom: 12,
            borderBottom: `1px solid ${T.border}`,
            flexWrap: "wrap",
            gap: 10,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <div style={{ fontSize: 12, color: T.muted }}>
              Merchant: <span style={{ color: T.gold, fontWeight: 700 }}>{currentUser || "Admin"}</span>
            </div>
            {dbStatus.isConnected ? (
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5,
                  fontSize: 11,
                  color: T.green,
                  background: T.greenDim,
                  padding: "3px 9px",
                  borderRadius: 99,
                  border: `1px solid ${T.green}40`,
                  fontWeight: 700,
                }}
              >
                <span style={{ width: 6, height: 6, borderRadius: "50%", background: T.green }} />
               
              </span>
            ) : (
              <span
                title={dbStatus.error || "MongoDB is not connected."}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5,
                  fontSize: 11,
                  color: T.amber,
                  background: T.amberDim,
                  padding: "3px 9px",
                  borderRadius: 99,
                  border: `1px solid ${T.amber}40`,
                  fontWeight: 600,
                }}
              >
                <span style={{ width: 6, height: 6, borderRadius: "50%", background: T.amber }} />
                {dbStatus.state === "checking" ? "Checking DB…" : "DB Offline"}
              </span>
            )}
          </div>

          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", justifyContent: "flex-end" }}>
            <label style={{ display: "flex", alignItems: "center", gap: 6, color: T.muted, fontSize: 11, fontWeight: 700 }}>
              CURRENCY
              <select
                aria-label="Country and currency"
                value={currencyCountry.code}
                onChange={(e) => changeCountry(e.target.value)}
                disabled={currencySaving}
                style={{ maxWidth: 185, background: T.cardUp, color: T.text, border: `1px solid ${T.border}`, borderRadius: 8, padding: "6px 9px", fontSize: 12, fontWeight: 600 }}
              >
                {COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.country} · {c.currency}
                  </option>
                ))}
              </select>
            </label>
            {currencyMessage && (
              <span role="status" style={{ fontSize: 11, fontWeight: 700, color: currencyMessage.startsWith("Error") ? T.red : T.green }}>
                {currencyMessage}
              </span>
            )}
            <button
              type="button"
              onClick={handleLogout}
              style={{
                background: T.redDim,
                border: `1px solid ${T.red}35`,
                borderRadius: 8,
                padding: "6px 12px",
                fontSize: 12,
                color: T.red,
                cursor: "pointer",
                fontWeight: 700,
              }}
            >
              Sign Out
            </button>
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16, flexWrap: "wrap" }}>
          <div>
            <div style={{ fontSize: 28, fontWeight: 900, color: T.text, letterSpacing: -1, lineHeight: 1 }}>
              KHATAVISION
            </div>
            <div style={{ fontSize: 13, color: T.muted, marginTop: 4 }}>
              Smart Receipt Scanner &amp; Digital Credit Ledger
            </div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontSize: 11, color: T.muted, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 4 }}>
              Total Outstanding
            </div>
            <div style={{ fontSize: 30, fontWeight: 900, letterSpacing: -1, fontVariantNumeric: "tabular-nums", color: grandTotal > 0 ? T.gold : T.green }}>
              {formatMoney(grandTotal)}
            </div>
          </div>
        </div>

        <div style={{ display: "flex", marginTop: 18, borderTop: `1px solid ${T.border}`, paddingTop: 14 }}>
          {[
            { v: shops.length, l: "Shops" },
            { v: totalReceipts, l: "Transactions" },
            { v: totalItems, l: "Items Logged" },
          ].map(({ v, l }, i) => (
            <div key={l} style={{ flex: 1, textAlign: "center", borderRight: i < 2 ? `1px solid ${T.border}` : "none" }}>
              <div style={{ fontSize: 20, fontWeight: 800, color: T.text }}>{v}</div>
              <div style={{ fontSize: 11, color: T.muted, marginTop: 2, fontWeight: 600 }}>{l}</div>
            </div>
          ))}
        </div>
      </div>

      <div style={{ padding: "18px clamp(16px, 4vw, 40px)" }}>
        {generatedInvite && (
          <div style={{ background: T.greenDim, border: `1px solid ${T.green}55`, padding: 14, borderRadius: 12, marginBottom: 16, display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
            <div>
              <b style={{ color: "#065f46" }}>Customer invitation: <span style={{ fontFamily: "monospace", letterSpacing: 1.5 }}>{generatedInvite}</span></b>
              <div style={{ fontSize: 12, color: "#047857", marginTop: 3 }}>{inviteMessage}</div>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                type="button"
                onClick={() => copyText(generatedInvite, "home_inv", "Invite code copied!")}
                style={{ padding: "7px 12px", border: 0, borderRadius: 8, background: T.green, color: "white", fontWeight: 700, fontSize: 12, cursor: "pointer" }}
              >
                {copiedCode === "home_inv" ? "✓ Copied" : "Copy code"}
              </button>
              <button
                type="button"
                onClick={() => setGeneratedInvite("")}
                style={{ padding: "7px 10px", border: `1px solid ${T.green}40`, borderRadius: 8, background: "#fff", color: "#065f46", fontWeight: 700, fontSize: 12, cursor: "pointer" }}
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 14 }}>
          <div style={{ fontSize: 16, fontWeight: 800, color: T.text }}>Your Shops ({filteredHomeShops.length})</div>
          <div className="no-print" style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <input
              value={homeShopSearch}
              onChange={(e) => setHomeShopSearch(e.target.value)}
              placeholder="Search shops..."
              style={{ border: `1px solid ${T.border}`, borderRadius: 9, padding: "8px 12px", fontSize: 13, background: "#fff", minWidth: 160 }}
            />
            <select
              aria-label="Filter shops by balance"
              value={homeShopFilter}
              onChange={(e) => setHomeShopFilter(e.target.value)}
              style={{ border: `1px solid ${T.border}`, borderRadius: 9, padding: "8px 10px", fontSize: 13, background: "#fff", fontWeight: 600 }}
            >
              <option value="all">All Shops</option>
              <option value="pending">Pending Balance</option>
              <option value="settled">Settled</option>
            </select>
            {shops.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (shops.length === 1) {
                    makeInvite(shops[0].id);
                  } else {
                    setInviteShopId(String(shops[0].id));
                  }
                }}
                style={{ background: T.green, border: 0, borderRadius: 9, padding: "8px 13px", color: "white", fontWeight: 700, fontSize: 12, cursor: "pointer" }}
              >
                + Invite Customer
              </button>
            )}
            <button
              type="button"
              className="kv-btn-primary"
              onClick={() => setShowAddShopModal(true)}
              style={{ background: T.gold, border: "none", borderRadius: 9, padding: "8px 15px", color: "#fff", fontWeight: 700, fontSize: 12, cursor: "pointer" }}
            >
              + Add Shop
            </button>
          </div>
        </div>

        {shops.length === 0 ? (
          <div style={{ textAlign: "center", padding: "50px 20px", background: T.card, borderRadius: 16, border: `1px dashed ${T.border}`, color: T.muted }}>
            <div style={{ fontSize: 36, marginBottom: 10 }}>🏪</div>
            <div style={{ fontSize: 16, fontWeight: 700, color: T.text, marginBottom: 6 }}>No shops yet</div>
            <div style={{ fontSize: 13, marginBottom: 16 }}>Create your first shop ledger to start scanning receipts and tracking credit.</div>
            <button
              type="button"
              className="kv-btn-primary"
              onClick={() => setShowAddShopModal(true)}
              style={{ background: T.gold, border: 0, borderRadius: 10, padding: "10px 18px", color: "#fff", fontWeight: 700, cursor: "pointer" }}
            >
              + Create First Shop
            </button>
          </div>
        ) : filteredHomeShops.length === 0 ? (
          <div style={{ textAlign: "center", padding: "32px 20px", background: T.card, borderRadius: 14, border: `1px solid ${T.border}`, color: T.muted, fontSize: 13 }}>
            No shops match your search or filter.
          </div>
        ) : (
          <div style={{ display: "grid", gap: 10 }}>
            {filteredHomeShops.map((s) => {
              const total = shopSum(s);
              const inDebt = total > 0;
              return (
                <div
                  key={s.id}
                  onClick={() => goShop(s.id)}
                  className="kv-card-hover"
                  style={{
                    background: T.card,
                    border: `1px solid ${T.border}`,
                    borderRadius: 14,
                    padding: "14px 16px",
                    cursor: "pointer",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 12,
                    flexWrap: "wrap",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 13 }}>
                    <div
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 12,
                        background: inDebt ? T.redDim : T.greenDim,
                        color: inDebt ? T.red : T.green,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: 18,
                        fontWeight: 800,
                      }}
                    >
                      {(s.name || "S")[0].toUpperCase()}
                    </div>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 15, color: T.text }}>{s.name}</div>
                      <div style={{ fontSize: 12, color: T.muted, marginTop: 2 }}>
                        {(s.transactions || []).length === 0
                          ? "No entries yet"
                          : `${s.transactions.length} ledger entr${s.transactions.length !== 1 ? "ies" : "y"}`}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <div style={{ textAlign: "right", marginRight: 6 }}>
                      <div style={{ fontWeight: 900, fontSize: 17, color: inDebt ? T.red : T.green, fontVariantNumeric: "tabular-nums" }}>
                        {formatMoney(total)}
                      </div>
                      <div style={{ fontSize: 11, color: inDebt ? T.red : T.green, fontWeight: 600 }}>
                        {inDebt ? "Pending" : "Clear"}
                      </div>
                    </div>
                    <button
                      type="button"
                      title="Rename shop"
                      aria-label={`Rename ${s.name}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditShopModal({ open: true, shop: s, name: s.name, saving: false });
                      }}
                      style={{
                        background: T.cardUp,
                        border: `1px solid ${T.border}`,
                        color: T.muted,
                        fontSize: 13,
                        cursor: "pointer",
                        padding: "6px 9px",
                        borderRadius: 8,
                      }}
                    >
                      ✎
                    </button>
                    <button
                      type="button"
                      title="Delete shop"
                      aria-label={`Delete ${s.name}`}
                      onClick={(e) => requestDeleteShop(s, e)}
                      style={{
                        background: T.redDim,
                        border: `1px solid ${T.red}25`,
                        color: T.red,
                        fontSize: 13,
                        cursor: "pointer",
                        padding: "6px 9px",
                        borderRadius: 8,
                        fontWeight: 700,
                      }}
                    >
                      ✕
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <DashboardFeatures
        shops={shops}
        formatMoney={formatMoney}
        onOpenShop={goShop}
        onScan={() => triggerScanForShop(null)}
      />

      {/* Pick Shop for Invite Modal */}
      {inviteShopId && (
        <div
          style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.55)", backdropFilter: "blur(4px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 60, padding: 16 }}
          onClick={(e) => e.target === e.currentTarget && setInviteShopId("")}
        >
          <div className="kv-animate-in" style={{ background: T.card, borderRadius: 18, padding: 22, width: "100%", maxWidth: 420, boxShadow: "0 20px 50px rgba(15,23,42,0.2)" }}>
            <div style={{ fontSize: 17, fontWeight: 800, marginBottom: 6 }}>Invite Customer to Shop</div>
            <div style={{ fontSize: 13, color: T.muted, marginBottom: 14 }}>Choose which shop this invitation code links to:</div>
            <select
              value={inviteShopId}
              onChange={(e) => setInviteShopId(e.target.value)}
              style={{ width: "100%", padding: 11, borderRadius: 10, border: `1px solid ${T.border}`, marginBottom: 16, fontSize: 14 }}
            >
              {shops.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <div style={{ display: "flex", gap: 10 }}>
              <button type="button" onClick={() => setInviteShopId("")} style={{ flex: 1, padding: 11, background: "#fff", border: `1px solid ${T.border}`, borderRadius: 10, fontWeight: 700, cursor: "pointer" }}>
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const chosen = inviteShopId;
                  setInviteShopId("");
                  makeInvite(chosen);
                }}
                style={{ flex: 1, padding: 11, background: T.green, border: 0, borderRadius: 10, color: "#fff", fontWeight: 700, cursor: "pointer" }}
              >
                Generate Code
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pick Shop to Scan Receipt Modal */}
      {scanShopPickerOpen && (
        <div
          style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.55)", backdropFilter: "blur(4px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 60, padding: 16 }}
          onClick={(e) => e.target === e.currentTarget && setScanShopPickerOpen(false)}
        >
          <div className="kv-animate-in" style={{ background: T.card, borderRadius: 18, padding: 22, width: "100%", maxWidth: 420, boxShadow: "0 20px 50px rgba(15,23,42,0.2)" }}>
            <div style={{ fontSize: 17, fontWeight: 800, marginBottom: 6 }}>Select Shop for Receipt Scan</div>
            <div style={{ fontSize: 13, color: T.muted, marginBottom: 14 }}>Which shop ledger should this scanned bill be added to?</div>
            <div style={{ display: "grid", gap: 8, marginBottom: 14 }}>
              {shops.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className="kv-btn-soft"
                  onClick={async () => {
                    setScanShopPickerOpen(false);
                    await goShop(s.id);
                    scanTargetShopRef.current = s.id;
                    setTimeout(() => fileRef.current?.click(), 80);
                  }}
                  style={{ padding: "12px 14px", borderRadius: 10, border: `1px solid ${T.border}`, background: T.cardUp, textAlign: "left", fontWeight: 700, cursor: "pointer", display: "flex", justifyContent: "space-between" }}
                >
                  <span>{s.name}</span>
                  <span style={{ color: T.gold }}>Scan →</span>
                </button>
              ))}
            </div>
            <button type="button" onClick={() => setScanShopPickerOpen(false)} style={{ width: "100%", padding: 10, background: "#fff", border: `1px solid ${T.border}`, borderRadius: 10, fontWeight: 700, cursor: "pointer" }}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Add Shop Modal */}
      {showAddShopModal && (
        <div
          style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.55)", backdropFilter: "blur(4px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 60, padding: 16 }}
          onClick={(e) => e.target === e.currentTarget && setShowAddShopModal(false)}
        >
          <form
            onSubmit={addShop}
            className="kv-animate-in"
            style={{ background: T.card, borderRadius: 18, padding: 24, width: "100%", maxWidth: 440, border: `1px solid ${T.border}`, boxShadow: "0 20px 50px rgba(15,23,42,0.2)" }}
          >
            <div style={{ fontSize: 18, fontWeight: 800, color: T.text, marginBottom: 6 }}>Create New Shop</div>
            <div style={{ fontSize: 13, color: T.muted, marginBottom: 16 }}>Enter the name of your shop or business ledger.</div>
            <input
              autoFocus
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. Raju Kirana Store"
              style={{ width: "100%", background: T.cardUp, border: `1.5px solid ${T.border}`, borderRadius: 10, padding: "12px 14px", color: T.text, fontSize: 15, outline: "none", marginBottom: 16 }}
            />
            <div style={{ display: "flex", gap: 10 }}>
              <button
                type="button"
                onClick={() => {
                  setShowAddShopModal(false);
                  setNewName("");
                }}
                style={{ flex: 1, padding: 12, background: "#fff", border: `1px solid ${T.border}`, borderRadius: 10, color: T.muted, cursor: "pointer", fontSize: 14, fontWeight: 700 }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={addingShop}
                style={{ flex: 1, padding: 12, background: T.gold, border: "none", borderRadius: 10, color: "#fff", cursor: "pointer", fontSize: 14, fontWeight: 700 }}
              >
                {addingShop ? "Creating…" : "Create Shop"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );

  // ── Shop Ledger View ───────────────────────────────────────────────────────
  const renderShop = () => {
    if (!shop) return null;
    const total = shopSum(shop);
    const inDebt = total > 0;
    const allTransactions = shop.transactions || [];
    const customerName = (id) => shopCustomers.find((c) => String(c.id) === String(id))?.fullName;

    const filteredTransactions = allTransactions.filter((txn) => {
      if (activeCustomerFilter && String(txn.customerId || "") !== activeCustomerFilter) return false;
      if (txnFilter === "bills" && txn.isPayment) return false;
      if (txnFilter === "payments" && !txn.isPayment) return false;
      if (txnFilter === "unassigned" && (txn.isPayment || txn.customerId)) return false;

      const q = txnSearch.trim().toLowerCase();
      if (!q) return true;
      const owner = customerName(txn.customerId) || txn.customerName || "";
      const itemNames = (txn.items || []).map((i) => i.name).join(" ").toLowerCase();
      return (
        owner.toLowerCase().includes(q) ||
        itemNames.includes(q) ||
        (txn.notes || "").toLowerCase().includes(q) ||
        (txn.date || "").toLowerCase().includes(q) ||
        String(txn.id).includes(q)
      );
    });

    return (
      <div className="kv-animate-in">
        {renderHeader(
          shop.name,
          "Shop Credit Ledger",
          () => setScreen("home"),
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="kv-btn-soft"
              onClick={() => setEditShopModal({ open: true, shop, name: shop.name, saving: false })}
              style={{ border: `1px solid ${T.border}`, background: "#fff", borderRadius: 9, padding: "7px 11px", fontSize: 12, fontWeight: 700, cursor: "pointer", color: T.text }}
            >
              ✎ Rename
            </button>
            <button
              type="button"
              className="kv-btn-soft"
              onClick={exportShopCSV}
              style={{ border: `1px solid ${T.border}`, background: "#fff", borderRadius: 9, padding: "7px 11px", fontSize: 12, fontWeight: 700, cursor: "pointer", color: T.text }}
            >
              ↓ CSV
            </button>
          </div>
        )}

        <div
          style={{
            background: inDebt ? T.redDim : T.greenDim,
            borderBottom: `1px solid ${inDebt ? T.red + "35" : T.green + "35"}`,
            padding: "18px 20px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div>
            <div style={{ fontSize: 12, color: T.muted, fontWeight: 700, marginBottom: 4 }}>Total Shop Outstanding</div>
            <div style={{ fontSize: 34, fontWeight: 900, color: inDebt ? T.red : T.green, fontVariantNumeric: "tabular-nums", letterSpacing: -1.2, lineHeight: 1 }}>
              {formatMoney(total)}
            </div>
          </div>
          <div style={{ textAlign: "right" }}>
            <span
              style={{
                padding: "5px 12px",
                borderRadius: 99,
                fontSize: 12,
                fontWeight: 800,
                background: "#fff",
                color: inDebt ? T.red : T.green,
                border: `1px solid ${inDebt ? T.red + "40" : T.green + "40"}`,
              }}
            >
              {inDebt ? "Pending Balance" : "Settled"}
            </span>
          </div>
        </div>

        <div style={{ padding: "18px 18px 0" }}>
          {/* Linked Customers Section */}
          <section style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 16, padding: 16, marginBottom: 16 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <div>
                <div style={{ fontWeight: 800, fontSize: 15 }}>Customers</div>
                <div style={{ fontSize: 12, color: T.muted }}>{shopCustomers.length} linked customer(s)</div>
              </div>
              <button
                type="button"
                className="kv-btn-primary"
                onClick={() => makeInvite(selId)}
                style={{ background: T.gold, color: "#fff", border: 0, borderRadius: 9, padding: "9px 13px", fontSize: 12, fontWeight: 700, cursor: "pointer" }}
              >
                + Generate Invite Code
              </button>
            </div>

            {generatedInvite && (
              <div style={{ marginTop: 12, padding: 12, background: T.goldDim, border: `1px solid ${T.goldRim}`, borderRadius: 10, fontSize: 13, display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                <div>
                  Invitation code: <b style={{ letterSpacing: 1.5, fontFamily: "monospace" }}>{generatedInvite}</b>
                  <div style={{ fontSize: 11, color: T.muted, marginTop: 2 }}>{inviteMessage}</div>
                </div>
                <button
                  type="button"
                  onClick={() => copyText(generatedInvite, "shop_inv", "Invite code copied!")}
                  style={{ border: 0, background: T.gold, color: "#fff", borderRadius: 8, padding: "6px 12px", fontWeight: 700, fontSize: 12, cursor: "pointer" }}
                >
                  {copiedCode === "shop_inv" ? "✓ Copied" : "Copy code"}
                </button>
              </div>
            )}

            {customerLoadError && <div style={{ color: T.red, fontSize: 12, marginTop: 8 }}>{customerLoadError}</div>}

            {shopCustomers.length > 0 ? (
              <div style={{ marginTop: 12 }}>
                {shopCustomers.map((c) => {
                  const isFiltered = activeCustomerFilter === c.id;
                  return (
                    <div
                      key={c.id}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 10,
                        padding: "12px 8px",
                        borderTop: `1px solid ${T.border}`,
                        background: isFiltered ? "#eff6ff" : "transparent",
                        borderRadius: isFiltered ? 10 : 0,
                        fontSize: 13,
                        flexWrap: "wrap",
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700, color: T.text }}>{c.fullName}</div>
                        <div style={{ fontSize: 11, color: T.muted, display: "flex", alignItems: "center", gap: 6, marginTop: 3, flexWrap: "wrap" }}>
                          <span>{c.email || c.username}</span>
                          {c.inviteCode && (
                            <span style={{ background: T.goldDim, color: T.gold, padding: "2px 6px", borderRadius: 4, fontFamily: "monospace", fontWeight: 700, letterSpacing: 1 }}>
                              Code: {c.inviteCode}
                            </span>
                          )}
                        </div>
                      </div>

                      <div style={{ display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
                        <span
                          style={{
                            fontWeight: 800,
                            fontSize: 12,
                            color: (c.outstanding || 0) > 0 ? T.red : T.green,
                            background: (c.outstanding || 0) > 0 ? T.redDim : T.greenDim,
                            padding: "4px 9px",
                            borderRadius: 7,
                            fontVariantNumeric: "tabular-nums",
                          }}
                        >
                          {formatMoney(c.outstanding)} Udhar
                        </span>

                        <button
                          type="button"
                          onClick={() => setActiveCustomerFilter(isFiltered ? "" : c.id)}
                          title="Filter ledger entries for this customer"
                          style={{
                            border: `1px solid ${isFiltered ? T.gold : T.border}`,
                            background: isFiltered ? T.gold : "#fff",
                            color: isFiltered ? "#fff" : T.text,
                            borderRadius: 7,
                            padding: "5px 9px",
                            fontSize: 11,
                            fontWeight: 700,
                            cursor: "pointer",
                          }}
                        >
                          {isFiltered ? "Showing Bills ✕" : "View Bills"}
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setPaymentModal({
                              open: true,
                              customer: c,
                              amount: c.outstanding > 0 ? String(c.outstanding) : "",
                              notes: "",
                              saving: false,
                              error: "",
                            })
                          }
                          title="Record payment received from this customer"
                          style={{ border: `1px solid ${T.green}55`, background: T.greenDim, color: T.green, borderRadius: 7, padding: "5px 9px", fontSize: 11, fontWeight: 700, cursor: "pointer" }}
                        >
                          − Payment
                        </button>

                        {c.inviteCode ? (
                          <button
                            type="button"
                            onClick={() => copyCustomerInvite(c, c.inviteCode)}
                            title="Copy login invitation message for this customer"
                            style={{
                              border: `1px solid ${T.gold}55`,
                              background: copiedCode === c.inviteCode ? T.greenDim : T.goldDim,
                              color: copiedCode === c.inviteCode ? T.green : T.gold,
                              borderRadius: 7,
                              padding: "5px 9px",
                              fontSize: 11,
                              fontWeight: 700,
                              cursor: "pointer",
                            }}
                          >
                            {copiedCode === c.inviteCode ? "✓ Copied!" : "Share Code"}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => makeInvite(selId, c.id)}
                            title="Generate unique login code for this customer"
                            style={{ border: `1px solid ${T.border}`, background: "#fff", color: T.text, borderRadius: 7, padding: "5px 9px", fontSize: 11, fontWeight: 700, cursor: "pointer" }}
                          >
                            + Code
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p style={{ fontSize: 12, color: T.muted, margin: "10px 0 0" }}>
                No customers linked yet. Generate an invitation code and share it with your customer so they can view their Udhar.
              </p>
            )}
          </section>

          {/* Bill Scanning & Auto-Total Card */}
          <section style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 16, padding: 16, marginBottom: 16 }}>
            <div style={{ fontWeight: 800, fontSize: 14, marginBottom: 10 }}>Scan Bill / Add Ledger Entry</div>

            {shopCustomers.length > 0 && (
              <div style={{ marginBottom: 12 }}>
                <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: T.muted, marginBottom: 6 }}>
                  ASSIGN SCANNED BILL TO CUSTOMER (OPTIONAL)
                </label>
                <select
                  value={selectedCustomerId}
                  onChange={(e) => setSelectedCustomerId(e.target.value)}
                  style={{ width: "100%", padding: "10px 12px", borderRadius: 10, border: `1px solid ${T.border}`, background: T.cardUp, fontSize: 13, fontWeight: 600 }}
                >
                  <option value="">General Sale (Or choose customer after scan)</option>
                  {shopCustomers.map((c) => (
                    <option key={c.id} value={c.id}>
                      👤 {c.fullName} (Current Udhar: {formatMoney(c.outstanding)})
                    </option>
                  ))}
                </select>
                <label style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8, fontSize: 12, color: T.muted, cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={autoAddAfterScan}
                    onChange={(e) => setAutoAddAfterScan(e.target.checked)}
                  />
                  <span>
                    Automatically add scanned total to selected customer&apos;s Udhar immediately after scan
                  </span>
                </label>
              </div>
            )}

            <button
              type="button"
              className="kv-btn-primary"
              onClick={() => triggerScanForShop(selId)}
              style={{
                width: "100%",
                background: `linear-gradient(135deg, ${T.gold}, ${T.goldDark})`,
                border: "none",
                borderRadius: 12,
                padding: "14px 16px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                cursor: "pointer",
                fontSize: 15,
                fontWeight: 800,
                color: "#fff",
              }}
            >
              📷 Scan Bill Receipt (Auto-adds Total)
            </button>

            <button
              type="button"
              className="kv-btn-soft"
              onClick={() => {
                setEditingTxnId(null);
                setScanData({
                  items: [{ name: "", qty: 1, price: 0 }],
                  date: todayISO(),
                  notes: "",
                  imageUrl: null,
                  scannedTotal: null,
                });
                setScreen("confirm");
              }}
              style={{
                width: "100%",
                background: "#fff",
                border: `1px solid ${T.border}`,
                borderRadius: 12,
                padding: "12px 15px",
                marginTop: 10,
                color: T.text,
                cursor: "pointer",
                fontSize: 14,
                fontWeight: 700,
              }}
            >
              + Enter Bill Items Manually
            </button>

            <div style={{ textAlign: "center", fontSize: 11, color: T.muted, marginTop: 8 }}>
              Upload a photo of a handwritten or printed bill — total amount is extracted &amp; added automatically
            </div>
          </section>
        </div>

        {/* Receipts / Transactions List */}
        <div style={{ padding: "0 18px 32px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 12 }}>
            <div style={{ fontSize: 14, fontWeight: 800, color: T.text }}>
              Ledger Entries ({filteredTransactions.length})
              {activeCustomerFilter && (
                <span style={{ marginLeft: 8, fontSize: 12, color: T.gold }}>
                  · Filtered: {customerName(activeCustomerFilter)}
                </span>
              )}
            </div>

            {allTransactions.length > 0 && (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <input
                  value={txnSearch}
                  onChange={(e) => setTxnSearch(e.target.value)}
                  placeholder="Search items, customer, date..."
                  style={{ border: `1px solid ${T.border}`, borderRadius: 8, padding: "7px 11px", fontSize: 12, background: "#fff", minWidth: 180 }}
                />
                <select
                  aria-label="Filter transactions"
                  value={txnFilter}
                  onChange={(e) => setTxnFilter(e.target.value)}
                  style={{ border: `1px solid ${T.border}`, borderRadius: 8, padding: "7px 10px", fontSize: 12, background: "#fff", fontWeight: 600 }}
                >
                  <option value="all">All Entries</option>
                  <option value="bills">Bills Only</option>
                  <option value="payments">Payments Only</option>
                  <option value="unassigned">Unassigned Bills</option>
                </select>
              </div>
            )}
          </div>

          {allTransactions.length === 0 ? (
            <div style={{ textAlign: "center", padding: "44px 16px", background: T.card, borderRadius: 16, border: `1px dashed ${T.border}`, color: T.muted }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: T.text }}>No bills recorded yet</div>
              <div style={{ fontSize: 13, marginTop: 6 }}>Scan a bill above to automatically extract &amp; record the total</div>
            </div>
          ) : filteredTransactions.length === 0 ? (
            <div style={{ textAlign: "center", padding: "32px 16px", background: T.card, borderRadius: 14, border: `1px solid ${T.border}`, color: T.muted, fontSize: 13 }}>
              No transactions match your search or filter.
            </div>
          ) : (
            filteredTransactions.map((txn) => {
              const owner = customerName(txn.customerId) || txn.customerName;
              const items = txn.items || [];
              return (
                <div key={txn.id} style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 14, marginBottom: 12, overflow: "hidden" }}>
                  <div style={{ padding: "12px 15px", display: "flex", justifyContent: "space-between", alignItems: "center", background: T.cardUp, borderBottom: `1px solid ${T.border}`, flexWrap: "wrap", gap: 8 }}>
                    <div>
                      <div style={{ fontSize: 12, color: T.muted, fontWeight: 600 }}>
                        {dateFmt(txn.date)} · #{txn.id}
                      </div>
                      <div style={{ fontSize: 12, marginTop: 2, color: txn.isPayment ? T.green : txn.customerId ? T.gold : T.muted, fontWeight: 700 }}>
                        {txn.isPayment
                          ? `Payment received${owner ? ` · ${owner}` : ""}`
                          : txn.customerId
                            ? `Customer Udhar: ${owner || "Linked customer"}`
                            : "General sale (not linked to a customer)"}
                      </div>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <div style={{ fontSize: 18, fontWeight: 900, color: txn.isPayment ? T.green : T.red, fontVariantNumeric: "tabular-nums" }}>
                        {txn.isPayment ? "−" : ""}
                        {formatMoney(txn.total)}
                      </div>
                      {!txn.isPayment && (
                        <button
                          type="button"
                          title="Edit bill"
                          onClick={() => startEditTransaction(txn)}
                          style={{ border: `1px solid ${T.border}`, background: "#fff", borderRadius: 7, padding: "5px 9px", fontSize: 11, fontWeight: 700, cursor: "pointer", color: T.text }}
                        >
                          ✎ Edit
                        </button>
                      )}
                      <button
                        type="button"
                        title="Delete entry"
                        onClick={() => requestDeleteTransaction(txn)}
                        style={{ border: `1px solid ${T.red}30`, background: T.redDim, borderRadius: 7, padding: "5px 9px", fontSize: 11, fontWeight: 700, cursor: "pointer", color: T.red }}
                      >
                        Delete
                      </button>
                    </div>
                  </div>

                  <div style={{ padding: "10px 15px" }}>
                    {items.map((it, i) => (
                      <div
                        key={i}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          padding: "5px 0",
                          borderBottom: i < items.length - 1 ? `1px solid ${T.border}` : "none",
                        }}
                      >
                        <div style={{ fontSize: 13, color: T.text }}>
                          {it.name}
                          {it.qty > 1 && <span style={{ color: T.muted, marginLeft: 6, fontSize: 12 }}>×{it.qty}</span>}
                        </div>
                        <div style={{ fontSize: 13, color: T.muted, fontVariantNumeric: "tabular-nums", fontWeight: 600 }}>
                          {formatMoney(safe(it.qty) * safe(it.price))}
                        </div>
                      </div>
                    ))}
                    {txn.notes && (
                      <div style={{ fontSize: 11, color: T.muted, marginTop: 8, fontStyle: "italic" }}>{txn.notes}</div>
                    )}
                    {!txn.isPayment && shopCustomers.length > 0 && (
                      <div style={{ marginTop: 10 }}>
                        <select
                          aria-label="Assign or change customer for bill"
                          value={txn.customerId || ""}
                          onChange={(e) => assignBill(txn.id, e.target.value)}
                          style={{ width: "100%", padding: "8px 10px", border: `1px solid ${T.border}`, borderRadius: 8, background: T.cardUp, color: T.text, fontSize: 12, fontWeight: 600 }}
                        >
                          <option value="">Not assigned to a customer (General sale)</option>
                          {shopCustomers.map((c) => (
                            <option key={c.id} value={c.id}>
                              Assign to: {c.fullName}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  };

  // ── Scanning Spinner View ──────────────────────────────────────────────────
  const renderScanning = () => (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", minHeight: "100vh", padding: 40, textAlign: "center" }}>
      <div style={{ position: "relative", width: 96, height: 96, marginBottom: 28 }}>
        <div style={{ position: "absolute", inset: 0, borderRadius: "50%", border: `3px solid ${T.border}`, borderTopColor: T.gold, animation: "kvSpin 1s linear infinite" }} />
        <div style={{ position: "absolute", inset: 10, borderRadius: "50%", border: `3px solid ${T.border}`, borderBottomColor: T.gold + "80", animation: "kvSpin 1.6s linear infinite reverse" }} />
      </div>
      <div style={{ fontSize: 20, fontWeight: 800, color: T.text, marginBottom: 8 }}>Reading your receipt</div>
      <div style={{ fontSize: 14, color: T.muted, animation: "kvPulse 2s ease-in-out infinite" }}>
        Extracting items and calculating total amount automatically…
      </div>
      <button
        type="button"
        onClick={() => setScreen(selId ? "shop" : "home")}
        style={{ marginTop: 28, border: `1px solid ${T.border}`, background: "#fff", borderRadius: 10, padding: "9px 18px", fontSize: 13, fontWeight: 700, color: T.muted, cursor: "pointer" }}
      >
        Cancel
      </button>
    </div>
  );

  // ── Confirm / Edit Bill View ───────────────────────────────────────────────
  const renderConfirm = () => {
    if (!scanData) return null;
    const items = scanData.items ?? [];
    const runningTotal = items.reduce((s, it) => s + safe(it.qty) * safe(it.price), 0);

    return (
      <div className="kv-animate-in">
        {renderHeader(editingTxnId ? "Edit Bill" : "Confirm Scanned Bill", shop?.name, () => {
          setScanData(null);
          setEditingTxnId(null);
          setScreen("shop");
        })}

        {scanData.imageUrl && (
          <div style={{ padding: "14px 18px 0" }}>
            <img
              src={scanData.imageUrl}
              alt="Scanned receipt"
              style={{ width: "100%", maxHeight: 190, objectFit: "contain", borderRadius: 12, border: `1px solid ${T.border}`, background: T.card }}
            />
          </div>
        )}

        <div style={{ padding: "16px 18px 32px" }}>
          <div style={{ marginBottom: 14, padding: 14, background: selectedCustomerId ? "#f0fdf4" : T.card, border: `1.5px solid ${selectedCustomerId ? "#22c55e" : T.border}`, borderRadius: 12 }}>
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
            <select
              value={selectedCustomerId}
              onChange={(e) => setSelectedCustomerId(e.target.value)}
              style={{ width: "100%", padding: 11, border: `1px solid ${selectedCustomerId ? "#86efac" : T.border}`, borderRadius: 8, background: T.cardUp, color: T.text, fontWeight: selectedCustomerId ? 700 : 400 }}
            >
              <option value="">General Shop Sale (Not linked to any customer dashboard)</option>
              {shopCustomers.map((c) => (
                <option key={c.id} value={c.id}>
                  👤 {c.fullName} ({c.email || c.username})
                </option>
              ))}
            </select>
            <div style={{ fontSize: 11, color: selectedCustomerId ? "#15803d" : T.muted, marginTop: 6 }}>
              {selectedCustomerId
                ? "✓ This bill total will be added to this customer's pending Udhar and shown in their portal."
                : "Select a customer above if this is an Udhar bill for their account."}
            </div>
          </div>

          <div style={{ display: "flex", gap: 10, marginBottom: 14, flexWrap: "wrap" }}>
            <div style={{ flex: 1, minWidth: 150 }}>
              <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: T.muted, marginBottom: 5 }}>BILL DATE</label>
              <input
                type="date"
                value={scanData.date || todayISO()}
                onChange={(e) => setScanData((d) => ({ ...d, date: e.target.value }))}
                style={{ width: "100%", background: T.card, border: `1px solid ${T.border}`, borderRadius: 9, padding: "9px 11px", fontSize: 13 }}
              />
            </div>
            <div style={{ flex: 2, minWidth: 200 }}>
              <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: T.muted, marginBottom: 5 }}>NOTES (OPTIONAL)</label>
              <input
                type="text"
                placeholder="e.g. Bill #104 or remarks"
                value={scanData.notes || ""}
                onChange={(e) => setScanData((d) => ({ ...d, notes: e.target.value }))}
                style={{ width: "100%", background: T.card, border: `1px solid ${T.border}`, borderRadius: 9, padding: "9px 11px", fontSize: 13 }}
              />
            </div>
          </div>

          {scanData.scannedTotal && (
            <div style={{ background: T.goldDim, border: `1px solid ${T.goldRim}`, borderRadius: 10, padding: "10px 13px", marginBottom: 14, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <div style={{ fontSize: 12, color: T.gold, fontWeight: 600 }}>
                ✨ Scanned bill total detected: <b>{formatMoney(scanData.scannedTotal)}</b>
              </div>
              {Math.abs(runningTotal - scanData.scannedTotal) > 0.5 && (
                <button
                  type="button"
                  onClick={() =>
                    setScanData((d) => ({
                      ...d,
                      items: [{ name: "Scanned Bill Total", qty: 1, price: d.scannedTotal }],
                    }))
                  }
                  style={{ border: 0, background: T.gold, color: "#fff", borderRadius: 7, padding: "5px 10px", fontSize: 11, fontWeight: 700, cursor: "pointer" }}
                >
                  Apply {formatMoney(scanData.scannedTotal)}
                </button>
              )}
            </div>
          )}

          <div style={{ display: "flex", gap: 6, marginBottom: 8, padding: "0 2px" }}>
            <div style={{ flex: 2, fontSize: 11, color: T.muted, fontWeight: 700 }}>Item name</div>
            <div style={{ width: 60, fontSize: 11, color: T.muted, fontWeight: 700, textAlign: "center" }}>Qty</div>
            <div style={{ width: 84, fontSize: 11, color: T.muted, fontWeight: 700, textAlign: "right" }}>Rate</div>
            <div style={{ width: 34 }} />
          </div>

          {items.map((it, i) => (
            <div key={i} style={{ display: "flex", gap: 6, marginBottom: 8, alignItems: "center" }}>
              <input
                value={it.name}
                onChange={(e) => updItem(i, "name", e.target.value)}
                placeholder="Item name"
                style={{ flex: 2, background: T.card, border: `1px solid ${T.border}`, borderRadius: 8, padding: "9px 10px", color: T.text, fontSize: 13 }}
              />
              <input
                value={it.qty}
                onChange={(e) => updItem(i, "qty", e.target.value)}
                type="number"
                min="0"
                step="any"
                style={{ width: 60, background: T.card, border: `1px solid ${T.border}`, borderRadius: 8, padding: "9px 6px", color: T.text, fontSize: 13, textAlign: "center" }}
              />
              <input
                value={it.price}
                onChange={(e) => updItem(i, "price", e.target.value)}
                type="number"
                min="0"
                step="any"
                placeholder="0"
                style={{ width: 84, background: T.card, border: `1px solid ${T.border}`, borderRadius: 8, padding: "9px 8px", color: T.text, fontSize: 13, textAlign: "right" }}
              />
              <button
                type="button"
                aria-label="Remove item"
                onClick={() => delItem(i)}
                style={{ width: 34, height: 34, background: T.redDim, border: "none", borderRadius: 8, color: T.red, cursor: "pointer", fontSize: 16, fontWeight: 700, flexShrink: 0 }}
              >
                ×
              </button>
            </div>
          ))}

          <button
            type="button"
            onClick={addItem}
            style={{ width: "100%", background: "#fff", border: `1px dashed ${T.border}`, borderRadius: 10, padding: "9px", color: T.muted, cursor: "pointer", fontSize: 13, fontWeight: 700, marginBottom: 18, marginTop: 4 }}
          >
            + Add item row
          </button>

          <div
            style={{
              background: T.goldDim,
              border: `1px solid ${T.goldRim}`,
              borderRadius: 14,
              padding: "16px 18px",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: 16,
            }}
          >
            <div>
              <div style={{ fontWeight: 800, color: T.text, fontSize: 15 }}>Total amount to add</div>
              <div style={{ fontSize: 11, color: T.muted, marginTop: 2 }}>
                {items.filter((it) => it.name).length} item{items.filter((it) => it.name).length !== 1 ? "s" : ""}
              </div>
            </div>
            <div style={{ fontWeight: 900, fontSize: 28, color: T.gold, fontVariantNumeric: "tabular-nums", letterSpacing: -1 }}>
              {formatMoney(runningTotal)}
            </div>
          </div>

          <button
            type="button"
            className="kv-btn-primary"
            onClick={confirmSave}
            disabled={saving}
            style={{ width: "100%", background: T.gold, border: "none", borderRadius: 13, padding: "15px", fontSize: 15, fontWeight: 800, color: "#fff", cursor: "pointer" }}
          >
            {saving ? "Saving…" : editingTxnId ? "Save Changes" : "Save to Ledger →"}
          </button>

          <button
            type="button"
            onClick={() => {
              setScanData(null);
              setEditingTxnId(null);
              setScreen("shop");
            }}
            style={{ width: "100%", background: "none", border: "none", padding: "12px", fontSize: 13, fontWeight: 600, color: T.muted, cursor: "pointer", marginTop: 4 }}
          >
            Discard and go back
          </button>
        </div>
      </div>
    );
  };

  // ── Auth Gate ──────────────────────────────────────────────────────────────
  if (!isLoggedIn) {
    return (
      <>
        {renderToast()}
        {authView === "signup" ? renderSignup() : renderLogin()}
      </>
    );
  }

  if (currentRole === "customer") return renderCustomerDashboard();

  return (
    <>
      <style>{`
        .khata-root {
          background: ${T.base};
          min-height: 100vh;
          width: 100%;
          color: ${T.text};
        }
        .khata-home { display: flex; flex-direction: column; }
        .khata-panel { max-width: 880px; margin: 0 auto; width: 100%; }
      `}</style>

      {renderToast()}
      <input ref={fileRef} type="file" accept="image/*" capture="environment" onChange={handleScan} style={{ display: "none" }} />

      <div className="khata-root">
        {screen === "home" && renderHome()}
        {screen === "shop" && <div className="khata-panel">{renderShop()}</div>}
        {screen === "scanning" && renderScanning()}
        {screen === "confirm" && <div className="khata-panel">{renderConfirm()}</div>}

        {/* Edit Shop Name Modal */}
        {editShopModal.open && editShopModal.shop && (
          <div
            style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.55)", backdropFilter: "blur(4px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 9999, padding: 16 }}
            onClick={(e) => e.target === e.currentTarget && setEditShopModal({ open: false, shop: null, name: "", saving: false })}
          >
            <form
              onSubmit={handleEditShop}
              className="kv-animate-in"
              style={{ background: T.card, borderRadius: 18, padding: 24, width: "100%", maxWidth: 420, border: `1px solid ${T.border}`, boxShadow: "0 20px 50px rgba(15,23,42,0.2)" }}
            >
              <div style={{ fontSize: 18, fontWeight: 800, marginBottom: 6 }}>Rename Shop</div>
              <div style={{ fontSize: 13, color: T.muted, marginBottom: 14 }}>Update the display name for this shop ledger.</div>
              <input
                autoFocus
                value={editShopModal.name}
                onChange={(e) => setEditShopModal((prev) => ({ ...prev, name: e.target.value }))}
                placeholder="Shop name"
                style={{ width: "100%", padding: "11px 13px", borderRadius: 10, border: `1.5px solid ${T.border}`, fontSize: 15, marginBottom: 16 }}
              />
              <div style={{ display: "flex", gap: 10 }}>
                <button
                  type="button"
                  onClick={() => setEditShopModal({ open: false, shop: null, name: "", saving: false })}
                  style={{ flex: 1, padding: 11, background: "#fff", border: `1px solid ${T.border}`, borderRadius: 10, fontWeight: 700, cursor: "pointer" }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editShopModal.saving}
                  style={{ flex: 1, padding: 11, background: T.gold, border: 0, borderRadius: 10, color: "#fff", fontWeight: 700, cursor: "pointer" }}
                >
                  {editShopModal.saving ? "Saving…" : "Save Name"}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Record Customer Payment Modal */}
        {paymentModal.open && paymentModal.customer && (
          <div
            style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.6)", backdropFilter: "blur(4px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 9999, padding: 16 }}
            onClick={(e) => e.target === e.currentTarget && setPaymentModal((prev) => ({ ...prev, open: false, error: "" }))}
          >
            <div className="kv-animate-in" style={{ background: T.card, borderRadius: 20, width: "100%", maxWidth: 430, padding: "24px 22px", boxShadow: "0 24px 64px rgba(15,23,42,0.22)", border: `1px solid ${T.border}` }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 16 }}>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 800, color: T.green, textTransform: "uppercase", letterSpacing: 1 }}>
                    ✦ Record Customer Payment
                  </div>
                  <div style={{ fontSize: 21, fontWeight: 900, color: T.text, marginTop: 2 }}>{paymentModal.customer.fullName}</div>
                  <div style={{ fontSize: 12, color: T.muted, marginTop: 3 }}>
                    Pending Udhar:{" "}
                    <b style={{ color: (paymentModal.customer.outstanding || 0) > 0 ? T.red : T.green }}>
                      {formatMoney(paymentModal.customer.outstanding || 0)}
                    </b>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPaymentModal((prev) => ({ ...prev, open: false, error: "" }))}
                  style={{ border: 0, background: "#f1f5f9", borderRadius: 8, width: 30, height: 30, cursor: "pointer", fontWeight: 800 }}
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleRecordPaymentSubmit}>
                <div style={{ marginBottom: 14 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                    <label style={{ fontSize: 11, fontWeight: 700, color: T.muted }}>PAYMENT AMOUNT *</label>
                    {paymentModal.customer.outstanding > 0 && (
                      <button
                        type="button"
                        onClick={() => setPaymentModal((prev) => ({ ...prev, amount: String(prev.customer.outstanding), error: "" }))}
                        style={{ border: 0, background: "none", color: T.gold, fontSize: 11, fontWeight: 700, cursor: "pointer", padding: 0 }}
                      >
                        Settle full ({formatMoney(paymentModal.customer.outstanding)})
                      </button>
                    )}
                  </div>
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    required
                    autoFocus
                    placeholder="e.g. 250"
                    value={paymentModal.amount}
                    onChange={(e) => setPaymentModal((prev) => ({ ...prev, amount: e.target.value, error: "" }))}
                    style={{ width: "100%", padding: "12px 14px", borderRadius: 10, border: `1.5px solid ${T.border}`, fontSize: 22, fontWeight: 800 }}
                  />
                </div>

                <div style={{ marginBottom: 16 }}>
                  <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: T.muted, marginBottom: 6 }}>NOTES (OPTIONAL)</label>
                  <input
                    type="text"
                    placeholder="e.g. Cash / UPI payment"
                    value={paymentModal.notes}
                    onChange={(e) => setPaymentModal((prev) => ({ ...prev, notes: e.target.value }))}
                    style={{ width: "100%", padding: "10px 12px", borderRadius: 10, border: `1px solid ${T.border}`, fontSize: 13 }}
                  />
                </div>

                {paymentModal.error && (
                  <div style={{ background: T.redDim, color: T.red, padding: "10px 12px", borderRadius: 8, fontSize: 12, marginBottom: 14 }}>
                    {paymentModal.error}
                  </div>
                )}

                <div style={{ display: "flex", gap: 10 }}>
                  <button
                    type="button"
                    onClick={() => setPaymentModal((prev) => ({ ...prev, open: false, error: "" }))}
                    style={{ flex: 1, padding: 12, border: `1px solid ${T.border}`, background: "#fff", borderRadius: 10, fontWeight: 700, cursor: "pointer" }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={paymentModal.saving}
                    style={{ flex: 2, padding: 12, border: 0, background: T.green, color: "#fff", borderRadius: 10, fontWeight: 800, cursor: "pointer" }}
                  >
                    {paymentModal.saving ? "Recording…" : "Record Payment ✓"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Generic Confirmation Modal */}
        {confirmDialog.open && (
          <div
            style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.6)", backdropFilter: "blur(4px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 10000, padding: 16 }}
            onClick={(e) => !confirmDialog.loading && e.target === e.currentTarget && setConfirmDialog((prev) => ({ ...prev, open: false }))}
          >
            <div className="kv-animate-in" style={{ background: T.card, borderRadius: 18, padding: 24, width: "100%", maxWidth: 420, boxShadow: "0 24px 64px rgba(15,23,42,0.22)", border: `1px solid ${T.border}` }}>
              <div style={{ fontSize: 18, fontWeight: 800, color: T.text, marginBottom: 8 }}>{confirmDialog.title}</div>
              <div style={{ fontSize: 13, color: T.muted, lineHeight: 1.5, marginBottom: 20 }}>{confirmDialog.message}</div>
              <div style={{ display: "flex", gap: 10 }}>
                <button
                  type="button"
                  disabled={confirmDialog.loading}
                  onClick={() => setConfirmDialog((prev) => ({ ...prev, open: false }))}
                  style={{ flex: 1, padding: 11, border: `1px solid ${T.border}`, background: "#fff", borderRadius: 10, fontWeight: 700, cursor: "pointer" }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={confirmDialog.loading}
                  onClick={confirmDialog.onConfirm}
                  style={{
                    flex: 1,
                    padding: 11,
                    border: 0,
                    background: confirmDialog.danger ? T.red : T.gold,
                    color: "#fff",
                    borderRadius: 10,
                    fontWeight: 800,
                    cursor: "pointer",
                  }}
                >
                  {confirmDialog.loading ? "Working…" : confirmDialog.confirmLabel}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}