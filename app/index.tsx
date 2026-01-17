import { View, Text, Pressable, KeyboardAvoidingView, Platform, Keyboard, Alert } from "react-native";
import { useState, useEffect } from "react";
import * as Print from "expo-print";
import { supabase } from "../lib/supabase"; // Import Supabase
import StepBillCustomer from "../steps/StepBillCustomer";
import StepItems from "../steps/StepItems";
import StepCharges from "../steps/StepCharges";
import StepPayments from "../steps/StepPayments";
import StepReview from "../steps/StepReview";
import { SaleState } from "@/types";

const STEPS = ["Bill & Customer", "Items", "Charges", "Payments", "Review"];

export default function SalesStepper() {
  const [step, setStep] = useState(0);
  const [reservationId, setReservationId] = useState<number | null>(null);

  const [sale, setSale] = useState<SaleState>({
    billNo: "",
    billDate: new Date().toISOString().slice(0, 10),
    customerName: "",
    customer: null,
    executive: null,
    rows: [
      {
        _rowId: Math.random().toString(36).slice(2),
        product_id: null,
        product_name: "",
        material: "",
        size: "",
        unit: "",
        qty: "",
        rate: "",
      },
    ],
    isNewCustomer: false,
    newCustomerOpeningBalance: "",

    gst: "",
    hamali: "",
    transport: "",
    transportDetails: "",
    discountDetails: "Discount",
    discountAmount: "",
    paymentAdvance: "",
    paymentAdvanceMethod: "Cash",
    paymentNow: "",
    paymentMethod: "Cash",
    
    payouts: [{recipientName: "", amount: ""}],
  });

  const [isKeyboardVisible, setKeyboardVisible] = useState(false);

  useEffect(() => {
    const keyboardDidShowListener = Keyboard.addListener(
      "keyboardDidShow",
      () => {
        setKeyboardVisible(true);
      }
    );
    const keyboardDidHideListener = Keyboard.addListener(
      "keyboardDidHide",
      () => {
        setKeyboardVisible(false);
      }
    );

    return () => {
      keyboardDidHideListener.remove();
      keyboardDidShowListener.remove();
    };
  }, []);

  function incrementBillNo(prev: string): string {
    const match = prev.match(/(\d+)$/);
    if (match) {
      const numStr = match[1];
      const num = parseInt(numStr, 10) + 1;
      const padded = String(num).padStart(numStr.length, "0");
      return prev.slice(0, match.index) + padded;
    }
    return prev;
  }

  async function lockBillNumber(currentBillNo: string): Promise<string> {
      try {
          // 0. Check for collision (someone else has this billNo)
          const { data: collision } = await supabase
              .from('sales_approvals')
              .select('id')
              .eq('bill_no', currentBillNo)
              .neq('id', reservationId || -1) // Exclude our own locked ID
              .limit(1)
              .single();

          if (collision) {
              console.log(`Collision detected for ${currentBillNo} (ID: ${collision.id}). Incrementing...`);
              return lockBillNumber(incrementBillNo(currentBillNo));
          }

          // 1. REUSE: If we already have a lock, just update the number (in case user changed it)
          if (reservationId) {
              const { data, error } = await supabase
                  .from('sales_approvals')
                  .update({ 
                      bill_no: currentBillNo, 
                      created_at: new Date().toISOString() // Touch it to keep it alive
                  })
                  .eq('id', reservationId)
                  .select()
                  .single();
              
              if (!error && data) {
                  return currentBillNo; // Successfully updated our existing lock
              }
              // If update failed (e.g. deleted), fall through to create new
              setReservationId(null);
          }

          // 2. CREATE: Reserve new
          const { data, error } = await supabase
              .from('sales_approvals')
              .insert([{ 
                  bill_no: currentBillNo, 
                  status: 'draft',
                  sale_data: {}, 
              }])
              .select()
              .single();

          if (error || !data) {
              // Should rare given step 0, but handle it
              console.log(`Failed to lock ${currentBillNo}, trying next...`);
              return lockBillNumber(incrementBillNo(currentBillNo));
          }

          // Success
          setReservationId(data.id);
          return currentBillNo;

      } catch (e) {
          console.error("Locking error:", e);
          return incrementBillNo(currentBillNo);
      }
  }

  async function next() {
    // Basic validation
    if (step === 0 && (!sale.billNo || !sale.executive)) {
      Alert.alert("Error", "Please fill Bill No and Executive");
      return;
    }

    // LOCKING LOGIC FOR STEP 0 -> 1
    if (step === 0) {
        const lockedBillNo = await lockBillNumber(sale.billNo);
        if (lockedBillNo !== sale.billNo) {
            setSale(s => ({ ...s, billNo: lockedBillNo }));
            Alert.alert("Bill Number Updated", `To ensure uniqueness, Bill Number has been updated to ${lockedBillNo}`);
        }
    }

    // Step 3 (Payments) Validation
    if (step === 3) {
        const totalPayouts = sale.payouts.reduce((sum, p) => sum + (parseFloat(p.amount) || 0), 0);
        const paidNowVal = parseFloat(sale.paymentNow) || 0;
        
        if (totalPayouts > paidNowVal) {
             Alert.alert(
                 "Payment Error", 
                 `Total Payouts (₹${totalPayouts}) cannot exceed Paid Now amount (₹${paidNowVal}).`
             );
             return;
        }
    }

    setStep((s) => s + 1);
  }

  async function saveSale() {
    if (!sale.customerName) {
       Alert.alert("Error", "Customer name missing");
       return;
    }

    // Use currently locked bill number
    const finalBillNo = sale.billNo;
    
    // 1. GENERATE HTML & PRINT
    const html = generateBillHTML(sale);
    
    try {
        await Print.printAsync({ html });
    } catch (e) {
        console.error("Printing failed:", e);
        Alert.alert("Print Error", "Could not print the bill. Check printer.");
    }

    // 2. SUBMIT FOR APPROVAL
    const desktopData = {
        billNo: finalBillNo, 
        billDate: sale.billDate,
        customerName: sale.customerName,
        isNewCustomer: sale.isNewCustomer,
        newCustomerOpeningBalance: parseFloat(sale.newCustomerOpeningBalance) || 0,
        executives: sale.executive ? [sale.executive] : [],
        rows: sale.rows
            .filter((r) => r.product_name && (parseFloat(r.qty) > 0 || parseFloat(r.rate) >= 0))
            .map((r) => ({
                product_id: r.product_id,
                product: r.product_name, 
                material: r.material,
                size: r.size,
                unit: r.unit,
                qty: parseFloat(r.qty) || 0,
                rate: parseFloat(r.rate) || 0,
            })),
        customerPayment: {
            advance: parseFloat(sale.paymentAdvance) || 0,
            paidNow: parseFloat(sale.paymentNow) || 0,
            method: sale.paymentMethod, 
            advanceMethod: sale.paymentAdvanceMethod,
        },
        payouts: sale.payouts
            .filter(p => p.recipientName)
            .map(p => ({ recipientName: p.recipientName, amount: parseFloat(p.amount)||0 })),
        gst: parseFloat(sale.gst) || 0,
        hamali: parseFloat(sale.hamali) || 0,
        transport: parseFloat(sale.transport) || 0,
        extraCharges: [],
        discount: {
            details: sale.discountDetails,
            amount: parseFloat(sale.discountAmount) || 0
        }
    };

    const payload = {
        bill_date: sale.billDate,
        bill_no: finalBillNo,
        customer_name: sale.customerName,
        executive: sale.executive,
        total_amount: calculateTotal(sale),
        sale_data: desktopData, 
        status: 'pending' // Transition from 'draft' to 'pending'
    };

    try {
        let error;
        
        if (reservationId) {
            // Update the reserved draft
            const res = await supabase
                .from('sales_approvals')
                .update(payload)
                .eq('id', reservationId);
            error = res.error;
        } else {
            // Fallback: Fresh Insert
            const res = await supabase
                .from('sales_approvals')
                .insert([payload]);
            error = res.error;
        }

        if (error) throw error;

        Alert.alert(
            "Success", 
            `Sale submitted! Bill No: ${finalBillNo}`,
            [{ text: "OK", onPress: () => {
                // Optional: Reset form or go back
                // setStep(0); 
            }}]
        );

    } catch (err: any) {
        console.error("Submission Error:", err);
        Alert.alert("Error", "Could not submit sale for approval. Please try again.");
    }
  }

  function calculateTotal(s: SaleState) {
     const sub = s.rows.reduce((sum, r) => sum + (Number(r.qty)||0)*(Number(r.rate)||0), 0);
     const chg = (Number(s.gst)||0) + (Number(s.hamali)||0) + (Number(s.transport)||0);
     return sub + chg - (Number(s.discountAmount)||0);
  }

  function generateBillHTML(s: SaleState) {
     const subtotal = s.rows.reduce((sum, r) => sum + (Number(r.qty)||0)*(Number(r.rate)||0), 0);
     const gst = parseFloat(s.gst) || 0;
     const hamali = parseFloat(s.hamali) || 0;
     const transport = parseFloat(s.transport) || 0;
     const discount = Number(s.discountAmount) || 0;
     
     const total = subtotal + gst + hamali + transport - discount;

     // ROWS
     const rowsHtml = s.rows.map(r => `
        <tr style="border-bottom: 1px solid #eee;">
            <td style="padding: 8px; color: #333;">${r.product_name || "Item"}</td>
            <td style="padding: 8px; text-align: center; color: #333;">${r.qty}</td>
            <td style="padding: 8px; text-align: right; color: #333;">${r.rate}</td>
            <td style="padding: 8px; text-align: right; font-weight: bold; color: #333;">${((Number(r.qty)||0)*(Number(r.rate)||0)).toFixed(2)}</td>
        </tr>
     `).join("");

     // PAYOUTS
     const payoutsHtml = s.payouts.filter(p => p.recipientName && p.amount).map(p => `
        <div style="font-size: 14px; display: flex; justify-content: space-between; margin-bottom: 4px; border-bottom: 1px dotted #ccc; padding-bottom: 4px;">
            <span style="font-weight: 500;">${p.recipientName}</span>
            <span style="font-weight: bold;">₹${p.amount}</span>
        </div>
     `).join("");

     const [y, m, d] = s.billDate.split('-');
     const formattedDate = `${d}-${m}-${y}`;
     
     const advAmount = Number(s.paymentAdvance) || 0;
     const nowAmount = Number(s.paymentNow) || 0;
     const totalRecd = advAmount + nowAmount;
     const balance = total - totalRecd;

     return `
        <html>
          <head>
            <style>
                @page { size: A5; margin: 0; }
                * { box-sizing: border-box; }
                body { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; padding: 15px 35px 15px 15px; margin: 0; color: #333; line-height: 1.25; width: 100%; max-width: 100%; }
                
                /* COMPACT HEADER */
                .header-row { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #035C5D; padding-bottom: 8px; margin-bottom: 8px; }
                .client-info { flex: 1; }
                .bill-info { text-align: right; }
                
                .customer-name { font-size: 16px; font-weight: 800; color: #035C5D; text-transform: uppercase; margin-bottom: 2px; }
                .exec-name { font-size: 11px; color: #555; }
                .transport-line { font-size: 11px; color: #555; margin-top: 1px; }
                
                .bill-no-text { font-size: 20px; font-weight: 800; color: #035C5D; text-align: right; line-height: 1; }
                .bill-date { font-size: 11px; color: #555; font-weight: 600; margin-top: 4px; text-align: right; }

                /* TABLE */
                table { width: 100%; border-collapse: collapse; margin-bottom: 10px; table-layout: fixed; }
                th { background-color: #f1f1f1; color: #333; font-weight: bold; text-transform: uppercase; font-size: 10px; padding: 4px; border-bottom: 1px solid #ddd; text-align: left; }
                td { padding: 4px; border-bottom: 1px solid #eee; font-size: 11px; vertical-align: top; word-wrap: break-word; }
                
                /* FOOTER SECTION: Payment Info + Totals */
                .footer-section { display: flex; justify-content: space-between; margin-top: 0; }
                .payment-info-box { flex: 1; padding-right: 15px; display: flex; flex-direction: column; justify-content: flex-start; }
                .payment-rec-card { border: 1px dashed #777; padding: 6px; border-radius: 4px; background: #f9f9f9; width: 90%; }
                
                .totals-box { width: 50%; }
                .total-row { display: flex; justify-content: space-between; font-size: 11px; margin-bottom: 2px; }
                .grand-total-row { display: flex; justify-content: space-between; font-size: 14px; font-weight: 800; color: #035C5D; border-top: 1px solid #035C5D; padding-top: 4px; margin-top: 4px; }

                /* COMPACT PAYOUTS */
                .payout-compact { margin-top: 10px; border-top: 1px dotted #ccc; padding-top: 5px; }
                .payout-item { font-size: 10px; color: #555; display: flex; justify-content: space-between; margin-bottom: 1px; }
            </style>
          </head>
          <body>
            
            <!-- HEADER -->
            <div class="header-row">
                <div class="client-info">
                    <div class="customer-name">${s.customerName}</div>
                    <div class="exec-name">Exec: <strong style="color: #000;">${s.executive}</strong></div>
                    ${s.transportDetails ? `<div class="transport-line">Transport: ${s.transportDetails}</div>` : ''}
                </div>
                <div class="bill-info">
                    <div class="bill-no-text">${s.billNo}</div>
                    <div class="bill-date">Date: ${formattedDate}</div>
                </div>
            </div>
            
            <!-- ITEMS TABLE -->
            <table>
                <thead>
                    <tr>
                        <th style="width: 25%;">Item</th>
                        <th style="width: 35%; text-align: left;">Size/Desc</th>
                        <th style="width: 10%; text-align: center;">Qty</th>
                        <th style="width: 12%; text-align: right;">Rate</th>
                        <th style="width: 18%; text-align: right;">Total</th>
                    </tr>
                </thead>
                <tbody>
                     ${s.rows.map(r => {
                        const rateVal = Number(r.rate) || 0;
                        const qtyVal = Number(r.qty) || 0;
                        const rowAmt = rateVal * qtyVal;
                        return `
                        <tr>
                            <td style="color: #333;">${r.product_name || "Item"}</td>
                            <td style="text-align: left; color: #555;">${r.size || '-'}</td>
                            <td style="text-align: center; color: #333;">${r.qty}</td>
                            <td style="text-align: right; color: #333;">${rateVal > 0 ? r.rate : ''}</td>
                            <td style="text-align: right; font-weight: bold; color: #333;">${rateVal > 0 ? rowAmt.toFixed(2) : ''}</td>
                        </tr>
                     `;
                     }).join("")}
                </tbody>
            </table>

            <!-- FOOTER -->
            <div class="footer-section">
                
                <!-- LEFT: PAYMENT INFO -->
                <div class="payment-info-box">
                    ${totalRecd > 0 ? `
                        <div class="payment-rec-card">
                            <div style="font-size: 10px; font-weight: bold; color: #035C5D; text-transform: uppercase; border-bottom: 1px solid #ddd; padding-bottom: 2px; margin-bottom: 4px;">PAYMENT DETAILS</div>
                            
                            ${advAmount > 0 ? `
                            <div style="margin-bottom: 4px; padding-bottom: 4px; border-bottom: 1px dotted #ccc;">
                                <div style="font-size: 11px; font-weight: bold;">Advance: ₹${advAmount.toLocaleString("en-IN")}</div>
                                <div style="font-size: 9px; color: #666;">Via: ${s.paymentAdvanceMethod || 'Cash'}</div>
                            </div>` : ''}

                            ${nowAmount > 0 ? `
                            <div style="margin-bottom: 4px;">
                                <div style="font-size: 11px; font-weight: bold;">Paid Now: ₹${nowAmount.toLocaleString("en-IN")}</div>
                                <div style="font-size: 9px; color: #666;">Via: ${s.paymentMethod || 'Cash'}</div>
                            </div>` : ''}

                            <div style="display: flex; justify-content: space-between; margin-top: 4px; border-top: 1px solid #ddd; padding-top: 2px;">
                                <span style="font-size: 10px; font-weight: bold; color: #333;">Total Recd:</span>
                                <span style="font-size: 10px; font-weight: bold; color: #035C5D;">₹${totalRecd.toLocaleString("en-IN")}</span>
                            </div>
                        </div>
                    ` : ''}
                </div>

                <!-- RIGHT: TOTALS -->
                <div class="totals-box">
                    <div class="total-row">
                        <span>Subtotal</span>
                        <span>${subtotal > 0 ? subtotal.toFixed(2) : ''}</span>
                    </div>
                    
                    ${gst > 0 ? `
                    <div class="total-row">
                        <span>GST</span>
                        <span>${gst.toFixed(2)}</span>
                    </div>` : ''}

                    ${hamali > 0 ? `
                    <div class="total-row">
                        <span>Hamali</span>
                        <span>${hamali.toFixed(2)}</span>
                    </div>` : ''}

                    ${transport > 0 ? `
                    <div class="total-row">
                        <span>Transport</span>
                        <span>${transport.toFixed(2)}</span>
                    </div>` : ''}

                    ${discount > 0 ? `
                    <div class="total-row">
                        <span>Discount</span>
                        <span style="color: #d32f2f;">-${discount.toFixed(2)}</span>
                    </div>` : ''}

                    <div class="grand-total-row">
                        <span>GRAND TOTAL</span>
                        <span>${total > 0 ? "₹" + total.toLocaleString("en-IN") : ''}</span>
                    </div>

                    ${totalRecd > 0 ? `
                    <div class="total-row" style="margin-top: 6px; color: #666;">
                        <span>Less: Received</span>
                        <span>₹${totalRecd.toLocaleString("en-IN")}</span>
                    </div>` : ''}

                    ${balance > 0 ? `
                    <div class="total-row" style="font-size: 14px; font-weight: 800; color: #d32f2f; border-top: 1px dashed #ccc; padding-top: 4px; margin-top: 2px;">
                        <span>BALANCE DUE</span>
                        <span>₹${balance.toLocaleString("en-IN")}</span>
                    </div>` : ''}
                </div>
            </div>

            <!-- COMPACT PAYOUTS -->
            ${payoutsHtml ? `
                <div class="payout-compact">
                    ${s.payouts.filter(p => p.recipientName && p.amount).map(p => `
                        <div class="payout-item">
                            <span>Payout: <strong>${p.recipientName}</strong></span>
                            <span>₹${p.amount}</span>
                        </div>
                    `).join("")}
                </div>
            ` : ''}

          </body>
        </html>
     `;
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <View style={{ flex: 1, padding: 16 }}>
        {/* HEADER */}
        {/* HEADER */}
        <View style={{ marginBottom: 20 }}>
            <Text style={{ fontSize: 28, fontWeight: "800", color: "#1a1a1a" }}>New Sale</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 }}>
                <Text style={{ fontSize: 14, color: "#666", fontWeight: "600" }}>
                {STEPS[step]}
                </Text>
                <Text style={{ fontSize: 12, color: "#999", fontWeight: "600" }}>
                Step {step + 1} / {STEPS.length}
                </Text>
            </View>
            
            {/* Progress Bar */}
            <View style={{ height: 6, backgroundColor: "#f0f0f0", borderRadius: 3, marginTop: 12, overflow: 'hidden' }}>
                <View style={{ 
                    height: '100%', 
                    backgroundColor: "#2e7d32", 
                    width: `${((step + 1) / STEPS.length) * 100}%`,
                    borderRadius: 3 
                }} />
            </View>
        </View>

        {/* CONTENT */}
        <View style={{ flex: 1, marginTop: 16 }}>
          {step === 0 && (
            <StepBillCustomer sale={sale} setSale={setSale} reservationId={reservationId} />
          )}
          {step === 1 && <StepItems sale={sale} setSale={setSale} />}
          {step === 2 && <StepCharges sale={sale} setSale={setSale} />}
          {step === 3 && <StepPayments sale={sale} setSale={setSale} />}
          {step === 4 && <StepReview sale={sale} setSale={setSale} />}
        </View>

        {/* FOOTER BUTTONS */}
        {!isKeyboardVisible && (
          <View style={{ flexDirection: "row", gap: 12, marginTop: 10 }}>
            {/* BACK */}
            {step > 0 && (
              <Pressable
                onPress={() => setStep((s) => s - 1)}
                style={{
                  flex: 1,
                  padding: 16,
                  borderRadius: 12,
                  backgroundColor: "#eceff1",
                  alignItems: "center",
                }}
              >
                <Text style={{ color: "#37474f", fontSize: 16, fontWeight: "600" }}>
                  Back
                </Text>
              </Pressable>
            )}

            {/* NEXT (Hide on last step) */}
            {step < STEPS.length - 1 && (
              <Pressable
                onPress={next}
                style={{
                  flex: 1,
                  padding: 16,
                  borderRadius: 12,
                  backgroundColor: "#2e7d32",
                  alignItems: "center",
                }}
              >
                <Text style={{ color: "white", fontSize: 16, fontWeight: "600" }}>
                  Next
                </Text>
              </Pressable>
            )}

            {/* CONFIRM (Only on last step) */}
            {step === STEPS.length - 1 && (
              <Pressable
                onPress={saveSale}
                style={{
                  flex: 1,
                  padding: 16,
                  borderRadius: 12,
                  backgroundColor: "#1565c0",
                  alignItems: "center",
                }}
              >
                <Text style={{ color: "white", fontSize: 16, fontWeight: "600" }}>
                  Save & Print
                </Text>
              </Pressable>
            )}
          </View>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}
