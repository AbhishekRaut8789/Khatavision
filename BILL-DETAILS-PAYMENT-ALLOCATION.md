# Bill details, PDF receipts and payment allocation

## What changed
- Customer dashboard bill rows now expand to show saved line items, quantity, rate, notes, amount paid and remaining balance.
- Each customer bill has a **Download / Print PDF** action. It opens a print-ready receipt; choose **Save as PDF** in the browser print dialog.
- Customer payment history shows which bill IDs received the payment.
- When a shopkeeper records a customer payment, the backend allocates it to that customer's oldest outstanding bills first (FIFO).
- The customer dashboard calculates each bill's paid amount and remaining balance from stored allocations. Older payment records without allocations are treated as legacy payments and applied in date order for display.
- Payments greater than the customer's total outstanding balance are rejected.

## Important behaviour
- A payment is assigned only to bills belonging to the selected customer and shop.
- Existing bills and payments are not deleted or rewritten. Older payments without allocation metadata are displayed using a FIFO fallback.
- PDF generation uses the browser's print dialog; it does not require a PDF API key or send customer data to a third-party service.

## Verification
- `node --check server/server.js` passed.
- A production Vite build could not be completed in this environment: the installed `vite` executable returned `Permission denied`. Run `npm install` and `npm run build` locally to verify the frontend bundle.
- Live MongoDB payment allocation and browser PDF output still need testing with your own `.env` and test accounts.
