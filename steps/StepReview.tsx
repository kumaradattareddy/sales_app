import { View, Text, StyleSheet, Alert, Pressable, ActivityIndicator, ScrollView, TextInput } from "react-native";
import { useState } from "react";
import { useRouter } from "expo-router";
import { supabase } from "../lib/supabase";
import { SaleState } from "@/types";

type Props = {
  sale: SaleState;
  setSale: React.Dispatch<React.SetStateAction<SaleState>>;
};

export default function StepReview({ sale, setSale }: Props) {
  /* ---------------- CALCS ---------------- */
  const subtotal = sale.rows.reduce(
    (s, r) => s + (parseFloat(r.qty) || 0) * (parseFloat(r.rate) || 0),
    0
  );
  const totalCharges =
    (parseFloat(sale.gst) || 0) +
    (parseFloat(sale.hamali) || 0) +
    (parseFloat(sale.transport) || 0);
  const discount = parseFloat(sale.discountAmount) || 0;
  const grandTotal = subtotal + totalCharges - discount;

  /* ---------------- SAVE LOGIC ---------------- */
  async function saveSale() {
    // Moved to parent
  }

  return (
    <ScrollView 
        style={{flex: 1}} 
        contentContainerStyle={[styles.container, {paddingBottom: 150}]}
    >
      <View style={styles.card}>
        <Text style={styles.title}>Sale Review</Text>
        <Text style={styles.row}>Bill No: <Text style={styles.val}>{sale.billNo}</Text></Text>
        <Text style={styles.row}>Customer: <Text style={styles.val}>{sale.customerName}</Text></Text>
        <Text style={styles.row}>Items: <Text style={styles.val}>{sale.rows.length}</Text></Text>
        
        <View style={styles.divider} />
        
        <View style={styles.flexRow}>
             <Text>Subtotal</Text>
             <Text style={styles.val}>₹{subtotal.toLocaleString("en-IN")}</Text>
        </View>
        <View style={styles.flexRow}>
             <Text>Charges</Text>
             <Text style={styles.val}>₹{totalCharges.toLocaleString("en-IN")}</Text>
        </View>
        {sale.transportDetails ? (
           <Text style={{fontSize: 12, color: '#666', textAlign: 'right', marginTop: -4}}>
               Transport: {sale.transportDetails}
           </Text>
        ) : null}
        <View style={styles.flexRow}>
             <Text>Discount</Text>
             <Text style={[styles.val, {color:'green'}]}>- ₹{discount.toLocaleString("en-IN")}</Text>
        </View>

        <View style={styles.divider} />
        
        <Text style={{fontWeight: 'bold', marginBottom: 8}}>Items List</Text>
        {sale.rows.map((row, idx) => {
           const rowAmt = (parseFloat(row.qty) || 0) * (parseFloat(row.rate) || 0);
           return (
             <View key={idx} style={{marginBottom: 8, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: '#f0f0f0'}}>
                <Text style={{fontWeight: '600'}}>{row.product_name || "Unknown Item"}</Text>
                <View style={{flexDirection: 'row', justifyContent: 'space-between'}}>
                    <Text style={{color: '#666', fontSize: 13}}>
                      {row.qty} {row.unit} x ₹{row.rate}
                    </Text>
                    <Text style={{fontWeight: 'bold'}}>₹{rowAmt.toLocaleString("en-IN")}</Text>
                </View>
             </View>
           );
        })}

        <View style={styles.divider} />
        {sale.payouts.some(p => p.recipientName && p.amount) && (
            <View>
                <Text style={{fontWeight: 'bold', marginBottom: 8}}>Recorded Payouts</Text>
                {sale.payouts.map((p, i) => {
                    if (!p.recipientName && !p.amount) return null;
                    return (
                        <View key={i} style={styles.flexRow}>
                            <Text>{p.recipientName}</Text>
                            <Text style={styles.val}>- ₹{Number(p.amount || 0).toLocaleString('en-IN')}</Text>
                        </View>
                    );
                })}
            </View>
        )}



      </View>

      <View style={styles.totalBox}>
          <Text style={styles.totalLabel}>Grand Total</Text>
          <Text style={styles.totalValue}>₹{grandTotal.toLocaleString("en-IN")}</Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { gap: 16 },
  card: {
    backgroundColor: "white", 
    padding: 16, 
    borderRadius: 12,
    gap: 8,
    borderWidth: 1, 
    borderColor: "#eee"
  },
  title: { fontSize: 18, fontWeight: "bold", marginBottom: 8 },
  row: { fontSize: 16, color: "#666" },
  val: { fontWeight: "bold", color: "#333" },
  divider: { height: 1, backgroundColor: "#eee", marginVertical: 8 },
  flexRow: { flexDirection: "row", justifyContent: "space-between" },
  totalBox: { 
     backgroundColor: "#2e7d32", 
     padding: 20, 
     borderRadius: 12, 
     alignItems: "center",
     shadowColor: "#000",
     shadowOpacity: 0.2,
     shadowOffset: {width:0, height:4}
  },
  totalLabel: { color: "white", fontSize: 16, opacity: 0.9 },
  totalValue: { color: "white", fontSize: 32, fontWeight: "bold" },
  saveBtn: {
    backgroundColor: "#1565c0",
    padding: 18,
    borderRadius: 12,
    alignItems: "center",
    marginTop: "auto"
  },
  disabled: { opacity: 0.7 },
  saveText: { color: "white", fontSize: 18, fontWeight: "bold" },
  input: { borderWidth: 1, borderColor: '#ddd', padding: 8, borderRadius: 8, backgroundColor: '#f9f9f9' }
});
