# Khatavision role-based login & customer invite portal

## Roles
- `merchant` is the shopkeeper role (manages shops, bills, payments, and customers).
- `customer` is the customer role (accesses their own Udhar balance, itemized bills, and payment records).

## Customer Onboarding & Instant Invite Code Login
1. **Generating Invite Code:**
   - A shopkeeper creates a shop and goes into the shop ledger.
   - Under the **Customers** section, the shopkeeper can click **Generate invite code** (for a new customer) or click **+ Code** / **Share Code** next to any existing customer in the list.
   - The code (e.g. `8F2A1C90`) can be copied or shared with the customer directly via WhatsApp/SMS.
2. **Instant Customer Login:**
   - On the Khatavision login screen, customers click the **👤 Customer (View Udhar)** tab.
   - The customer enters their **Shop Invitation Code** (and their full name if it's their first time with a fresh code).
   - Clicking **View My Udhar →** logs the customer in immediately without needing to remember an email or password!
   - Returning customers with the same code can simply enter their code anytime to check their balance.
3. **Seeing their Udhar:**
   - The Customer Dashboard displays:
     - Prominent **Outstanding Udhar (Pending Balance)** banner with clear alert status.
     - Summary metrics: Total Billed, Total Paid, Remaining Udhar, and Total Bills count.
     - Interactive Bill Filter: **All Bills**, **Udhar (Unpaid)**, and **Settled**.
     - Item-by-item breakdown with quantities, unit prices, and notes.
     - Print / Download PDF receipts for any bill.
     - Payment history showing date, amount, and bill allocations.
     - The customer's login code with a quick copy button for future access.

## Environment
Copy `.env.example` to `.env` in the `Seventh-sem` project root. Set `MONGODB_URI` and `OCR_SPACE_API_KEY`. Never put these keys in the React app or commit `.env`.

## Start
From the `Seventh-sem` folder:

```powershell
npm install
npm install --prefix my-react-app
npm run dev
```

Open `http://localhost:5173`.
