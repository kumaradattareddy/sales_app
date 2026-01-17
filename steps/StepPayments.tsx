import { View, Text, TextInput, StyleSheet, Pressable, ScrollView } from "react-native";
import { AutocompleteInput } from "../components/AutocompleteInput";
import { supabase } from "../lib/supabase";
import { SaleState } from "@/types";

type Props = {
  sale: SaleState;
  setSale: React.Dispatch<React.SetStateAction<SaleState>>;
};

const METHODS = ["Cash", "UPI", "Cheque"] as const;

export default function StepPayments({ sale, setSale }: Props) {
  function handleNum(key: keyof SaleState, val: string) {
    if (val === "" || /^\d*\.?\d*$/.test(val)) {
      setSale((prev) => ({ ...prev, [key]: val }));
    }
  }

  // Calculate totals to show context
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

  const paid =
    (parseFloat(sale.paymentAdvance) || 0) + (parseFloat(sale.paymentNow) || 0);
  const balance = grandTotal - paid;

  return (
    <ScrollView contentContainerStyle={[styles.container, {paddingBottom: 200}]} keyboardShouldPersistTaps="handled">
      <View style={styles.summaryCard}>
        <View style={styles.row}>
          <Text style={styles.sumLabel}>Grand Total</Text>
          <Text style={styles.sumValue}>₹{grandTotal.toLocaleString("en-IN")}</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.row}>
            <Text style={styles.balanceLabel}>Balance Due</Text>
            <Text style={[styles.balanceValue, { color: balance <= 0 ? "green" : "red" }]}>
                ₹{balance.toLocaleString("en-IN")}
            </Text>
        </View>
      </View>

      <Text style={styles.header}>Record Payment</Text>

      {/* Advance Payment Block */}
      <View style={[styles.card, {marginBottom: 16}]}>
          <Text style={styles.groupHeader}>1. Advance Payment (Previously Received)</Text>
          <View style={styles.group}>
            <Text style={styles.label}>Amount</Text>
            <TextInput
              style={styles.input}
              keyboardType="numeric"
              value={sale.paymentAdvance}
              onChangeText={(t) => handleNum("paymentAdvance", t)}
              placeholder="0"
            />
          </View>
          <Text style={[styles.label, {marginTop: 8}]}>Method</Text>
          <View style={styles.methodRow}>
            {METHODS.map((m) => (
              <Pressable
                key={m}
                onPress={() => setSale((s) => ({ ...s, paymentAdvanceMethod: m }))}
                style={[
                  styles.methodBtn,
                  sale.paymentAdvanceMethod === m && styles.methodBtnActive,
                ]}
              >
                <Text
                  style={[
                    styles.methodText,
                    sale.paymentAdvanceMethod === m && styles.methodTextActive,
                  ]}
                >
                  {m}
                </Text>
              </Pressable>
            ))}
          </View>
      </View>

      {/* Payment Now Block */}
      <View style={styles.card}>
          <Text style={styles.groupHeader}>2. Payment Now (Received Today)</Text>
          <View style={styles.group}>
            <Text style={styles.label}>Amount</Text>
            <TextInput
              style={styles.input}
              keyboardType="numeric"
              value={sale.paymentNow}
              onChangeText={(t) => handleNum("paymentNow", t)}
              placeholder="0"
            />
          </View>
          <Text style={[styles.label, {marginTop: 8}]}>Method</Text>
          <View style={styles.methodRow}>
            {METHODS.map((m) => (
              <Pressable
                key={m}
                onPress={() => setSale((s) => ({ ...s, paymentMethod: m }))}
                style={[
                  styles.methodBtn,
                  sale.paymentMethod === m && styles.methodBtnActive,
                ]}
              >
                <Text
                  style={[
                    styles.methodText,
                    sale.paymentMethod === m && styles.methodTextActive,
                  ]}
                >
                  {m}
                </Text>
              </Pressable>
            ))}
          </View>
      </View>

      <View style={{height: 1, backgroundColor: '#eee', marginVertical: 16}} />

      <Text style={styles.header}>Record Payout(s) to Others</Text>
      <View style={styles.group}>
        {sale.payouts.map((p, i) => (
          <View key={i} style={{ flexDirection: 'row', gap: 8, marginBottom: 8, alignItems: 'flex-start' }}>
               <View style={{flex: 2}}>
                  <AutocompleteInput
                     value={p.recipientName}
                     onChangeText={(t) => {
                        const newPayouts = [...sale.payouts];
                        newPayouts[i].recipientName = t;
                        setSale(s => ({...s, payouts: newPayouts}));
                     }}
                     fetchSuggestions={async (q) => {
                         const { data } = await supabase
                            .from('payments')
                            .select('other_name')
                            .ilike('other_name', `%${q}%`)
                            .eq('party_type', 'others')
                            .limit(10);
                         
                         // Deduplicate locally if needed, but simple map is OK
                         const names = data?.map(d => d.other_name).filter(Boolean) || [];
                         return Array.from(new Set(names)); // Unique strings
                     }}
                     onSelect={(item) => {
                        const newPayouts = [...sale.payouts];
                        newPayouts[i].recipientName = item;
                        setSale(s => ({...s, payouts: newPayouts}));
                     }}
                     renderItem={(item) => <Text style={{padding: 10}}>{item}</Text>}
                     keyExtractor={(item) => item}
                     placeholder="Recipient Name (e.g. Vikas)"
                     containerStyle={{zIndex: 1000 - i}} // stacking context fix
                  />
               </View>
               <TextInput 
                  style={[styles.input, {marginTop: 0, flex: 1}]} 
                  placeholder="Amount"
                  keyboardType="numeric"
                  value={p.amount}
                  onChangeText={v => {
                      const newPayouts = [...sale.payouts];
                      newPayouts[i].amount = v;
                      setSale(s => ({...s, payouts: newPayouts}));
                  }}
               />
               {i > 0 && (
                 <Pressable onPress={() => {
                     const newPayouts = sale.payouts.filter((_, idx) => idx !== i);
                     setSale(s => ({...s, payouts: newPayouts}));
                 }} style={{padding: 10}}>
                   <Text style={{color: 'red', fontWeight: 'bold'}}>X</Text>
                 </Pressable>
               )}
           </View>
        ))}
        
        <Pressable 
           onPress={() => setSale(s => ({...s, payouts: [...s.payouts, {recipientName: "", amount: ""}]}))}
           style={{alignSelf: 'flex-start', padding: 10, backgroundColor: '#eee', borderRadius: 8, marginTop: 10}}
        >
            <Text>+ Add Payout</Text>
        </Pressable>
      </View>

    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { gap: 16 },
  header: { fontSize: 18, fontWeight: "bold", marginBottom: 8 },
  group: { gap: 6 },
  label: { fontSize: 14, fontWeight: "600", color: "#444" },
  input: {
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 8,
    padding: 12,
    marginTop: 4,
    fontSize: 16,
    backgroundColor: "white",
  },
  summaryCard: {
      backgroundColor: "#e3f2fd",
      padding: 16,
      borderRadius: 12,
      marginBottom: 10
  },
  row: { flexDirection: "row", justifyContent: "space-between", marginBottom: 4 },
  sumLabel: { fontSize: 16, fontWeight: "600" },
  sumValue: { fontSize: 18, fontWeight: "bold" },
  divider: { height: 1, backgroundColor: "#bbdefb", marginVertical: 8 },
  balanceLabel: { fontSize: 16 },
  balanceValue: { fontSize: 20, fontWeight: "bold" },
  methodRow: { flexDirection: "row", gap: 10 },
  methodBtn: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#ddd",
    backgroundColor: "white",
  },
  methodBtnActive: {
    backgroundColor: "#2e7d32",
    borderColor: "#2e7d32",
  },
  methodText: { fontWeight: "600", color: "#333" },
  methodTextActive: { color: "white" },
  card: {
      backgroundColor: "#f9f9f9",
      padding: 12,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: "#eee"
  },
  groupHeader: {
      fontSize: 15,
      fontWeight: "bold",
      color: "#035C5D",
      marginBottom: 10
  }
});
