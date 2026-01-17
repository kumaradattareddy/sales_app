export type Payout = {
  recipientName: string;
  amount: string;
};

export type CustomerLite = {
  id: number;
  name: string;
  opening_balance: number;
  balance: number;
};

export type ProductLite = {
  id: number;
  name: string;
  material?: string;
  size?: string;
  unit?: string;
  current_stock?: number;
  stock?: number;
};

export type Row = {
  _rowId: string;
  product_id: number | null;
  product_name: string;
  material: string;
  size: string;
  unit: string;
  qty: string;
  rate: string;
};

export type SaleState = {
  billNo: string;
  billDate: string;

  customerName: string;
  customer: CustomerLite | null;

  executive: string | null;
  rows: Row[];

  isNewCustomer: boolean;
  newCustomerOpeningBalance: string;

  // Charges
  gst: string;
  hamali: string;
  transport: string;
  transportDetails: string;
  discountDetails: string;
  discountAmount: string;

  // Payments
  paymentAdvance: string;
  paymentAdvanceMethod: "Cash" | "UPI" | "Cheque";
  paymentNow: string;
  paymentMethod: "Cash" | "UPI" | "Cheque";
  
  // Payouts
  payouts: Payout[];
};
