# Mobile to Desktop Integration Context

## Overview

The Mobile App (`sales_app`) does **not** write directly to the main sales/ledger tables. Instead, it submits sales to a staging table called `sales_approvals` in Supabase.

The Desktop system need to fetch these pending records and allow an Admin to approve them.

## Database Schema

**Table:** `sales_approvals`

- `id` (int, PK)
- `created_at` (timestamp)
- `status` (text) - Default: 'pending'. (Transitions to 'approved' or 'rejected').
- `customer_name` (text)
- `total_amount` (numeric)
- `sale_data` (jsonb) - **CRITICAL:** This contains the full form data.

## JSON Structure (`sale_data`)

The mobile app transforms its state to match the Desktop's `SalesPage` expectations.

```json
{
  "billNo": "String",
  "billDate": "YYYY-MM-DD",
  "customerName": "String",
  "isNewCustomer": Boolean,
  "introBalance": Number, // Opening balance if new
  "executives": ["Name1", "Name2"], // Array of strings
  "rows": [
    {
      "product_id": Number,
      "product": "String", // Product Name
      "material": "String",
      "size": "String",
      "unit": "String",
      "qty": Number,
      "rate": Number
    }
  ],
  "customerPayment": {
    "advance": Number,
    "paidNow": Number,
    "method": "Cash/UPI/Cheque",
    "advanceMethod": "Cash/UPI/Cheque" // Extra field from mobile
  },
  "payouts": [
    { "recipientName": "String", "amount": Number }
  ],
  "gst": Number,
  "hamali": Number,
  "transport": Number,
  "extraCharges": [], // Currently empty from mobile
  "discount": {
    "details": "String",
    "amount": Number
  }
}
```

## Integration Task for Desktop LLM

1.  **Create an "Approvals" Page:**

    - Fetch rows from `sales_approvals` where `status = 'pending'`.
    - Display a list (Bill No, Customer, Total, Date).

2.  **"Approve" Action:**

    - On clicking a row, **navigate to the specific Sales Page** (or open a modal).
    - **PRE-FILL** the `SalesPage` state using the `sale_data` JSON.
    - _Mapping Note:_ The JSON structure has been aligned, so you can mostly spread the object into state.
      - `setRows(data.rows)`
      - `setCustomerName(data.customerName)`
      - `setBillNo(data.billNo)`
      - etc.

3.  **Final Save:**
    - Once pre-filled, the Admin hits the existing "Save Sale" button.
    - **Crucial:** After a successful save (200 OK), update the `sales_approvals` status to `'approved'` to remove it from the pending list.
