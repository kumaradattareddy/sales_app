import {
  View,
  Text,
  TextInput,
  Pressable,
  FlatList,
  StyleSheet,
  ScrollView,
} from "react-native";
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import DateTimePicker from "@react-native-community/datetimepicker";
import { CustomerLite, SaleState } from "@/types";

const EXECUTIVES = ["Raziya", "Mallesh", "Sridhar", "Gokul", "KVR"];

type Props = {
  sale: SaleState;
  setSale: React.Dispatch<React.SetStateAction<SaleState>>;
  reservationId: number | null;
};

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

export default function StepBillCustomer({ sale, setSale, reservationId }: Props) {
  const [query, setQuery] = useState(sale.customerName || "");
  const [results, setResults] = useState<CustomerLite[]>([]);
  const [loading, setLoading] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);

  /* ---------------- AUTO BILL NO ---------------- */
  /* ---------------- AUTO BILL NO & REALTIME SYNC ---------------- */
  useEffect(() => {
    // 1. Initial Fetch & Sync Logic
    const fetchLatest = async () => {
      try {
        const { data: stockData } = await supabase
          .from("stock_moves")
          .select("bill_no")
          .eq("kind", "sale")
          .order("id", { ascending: false })
          .limit(1)
          .single();

        const { data: pendingData } = await supabase
          .from("sales_approvals")
          .select("bill_no")
          .neq("id", reservationId || -1)
          .order("id", { ascending: false })
          .limit(1)
          .single();

        const getNum = (str: string | null | undefined) => {
           if (!str) return 0;
           const match = str.match(/(\d+)$/);
           return match ? parseInt(match[1], 10) : 0;
        };

        const stockNum = getNum(stockData?.bill_no);
        const pendingNum = getNum(pendingData?.bill_no);

        let lastBillStr = stockNum > pendingNum ? stockData?.bill_no : pendingData?.bill_no;
        
        // Fallback checks
        if (!lastBillStr && (stockData?.bill_no || pendingData?.bill_no)) {
             lastBillStr = stockData?.bill_no || pendingData?.bill_no;
        }

        if (lastBillStr) {
          const next = incrementBillNo(lastBillStr);
          // Functional update to avoid closure staleness
          setSale((s) => {
              if (s.billNo === next) return s; 
              // Optimization: Don't overwrite if user manually typed something very different? 
              // User asked for "lock and refresh", implying forced sync.
              return { ...s, billNo: next };
          });
        } else {
             const year = new Date().getFullYear();
             const initial = `${year}/001`;
             setSale((s) => s.billNo === initial ? s : ({ ...s, billNo: initial }));
        }
      } catch (e) {
        console.error("Failed to fetch last bill", e);
      }
    };

    // Run immediately
    fetchLatest();

    // 2. Realtime Listener: If someone locks a bill, refresh mine!
    const subscription = supabase
      .channel('bill_no_sync')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'sales_approvals' },
        (payload) => {
          console.log('Bill locked by another user, refreshing...', payload);
          fetchLatest();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(subscription);
    };
  }, []);

  /* ---------------- CUSTOMER SEARCH ---------------- */
  useEffect(() => {
    // Invalidate customer selection if query changes and doesn't match selected
    if (sale.customer && sale.customer.name !== query) {
      setSale((prev) => ({ ...prev, customer: null, customerName: "" }));
    }

    if (query.length < 1) {
      setResults([]);
      return;
    }

    const t = setTimeout(async () => {
      setLoading(true);

      const { data, error } = await supabase
        .from("customer_totals")
        .select("id, name, opening_balance, balance")
        .ilike("name", `%${query}%`)
        .limit(10);

      if (error) {
        console.error("Search error:", error);
      }

      if (data) {
        setResults(data as CustomerLite[]);
      }

      setLoading(false);
    }, 300);

    return () => clearTimeout(t);
  }, [query]);

  /* ---------------- NEW CUSTOMER LOGIC ---------------- */
  async function checkCustomer() {
    console.log("Checking customer:", query);
    if (!query) return;
    // Remove the early return for sale.customer to ensure we double check if needed, 
    // though the effect clears it. Safe to keep, but let's be robust.
    
    setLoading(true);
    try {
        const { data, error } = await supabase
          .from("customer_totals")
          .select("id, name, opening_balance, balance")
          .ilike("name", query.trim())
          .limit(1);

        if (error) throw error;
        
        console.log("Check result:", data);

        if (data && data.length > 0) {
          // Found exact match
          setSale(s => ({ ...s, isNewCustomer: false }));
        } else {
          // No match -> New Customer
          setSale(s => ({ ...s, isNewCustomer: true }));
        }
    } catch (e) {
        console.error("Check customer failed:", e);
    } finally {
        setLoading(false);
    }
  }

  function selectCustomer(c: CustomerLite) {
    setSale((s: SaleState) => ({
      ...s,
      customer: c,
      customerName: c.name,
      isNewCustomer: false,
    }));
    setQuery(c.name);
    setResults([]);
  }

  /* ---------------- UI ---------------- */
  return (
    <ScrollView 
      contentContainerStyle={[styles.container, { paddingBottom: 250 }]} 
      keyboardShouldPersistTaps="handled"
    >
      {/* BILL NO */}
      <Text style={styles.label}>Bill Number *</Text>
      <TextInput
        style={styles.input}
        value={sale.billNo}
        onChangeText={(t) =>
          setSale((s: SaleState) => ({ ...s, billNo: t }))
        }
        placeholder="e.g. 2025/001"
      />

      {/* BILL DATE */}
      <Text style={styles.label}>Bill Date *</Text>
      <Pressable onPress={() => setShowDatePicker(true)} style={styles.input}>
        <Text>{sale.billDate}</Text>
      </Pressable>
      {showDatePicker && (
        <DateTimePicker
          value={new Date(sale.billDate)}
          mode="date"
          display="default"
          onChange={(event, selectedDate) => {
            setShowDatePicker(false);
            if (selectedDate) {
              const dateStr = selectedDate.toISOString().split("T")[0];
              setSale((s) => ({ ...s, billDate: dateStr }));
            }
          }}
        />
      )}

      {/* CUSTOMER */}
      <Text style={styles.label}>Customer *</Text>
      <TextInput
        style={styles.input}
        value={query}
        onChangeText={(t) => {
           setQuery(t);
           setSale(s => ({ ...s, customerName: t }));
        }}
        onBlur={() => {}} // checking removed
        placeholder="Search or enter new customer..."
        // onSubmitEditing={checkCustomer} 
      />
      
      {/* 
      {!sale.customer && query.length > 0 && !sale.isNewCustomer && (
          <Pressable onPress={checkCustomer} style={{alignSelf: 'flex-end', marginTop: -35, marginRight: 10}}>
              <Text style={{color: 'blue', fontWeight: 'bold'}}>Check</Text>
          </Pressable>
      )} 
      */}

      {loading && <Text style={styles.muted}>Searching…</Text>}

      {/* Results List */}
      {!sale.customer && !sale.isNewCustomer && (
        <ScrollView
          style={{ maxHeight: 200 }}
          keyboardShouldPersistTaps="handled"
          nestedScrollEnabled={true}
        >
          {results.map((item) => (
            <Pressable key={item.id} onPress={() => selectCustomer(item)}>
              <View style={styles.resultRow}>
                <Text style={styles.bold}>{item.name}</Text>
                <Text style={styles.muted}>
                  Balance: ₹{item.balance.toLocaleString("en-IN")}
                </Text>
              </View>
            </Pressable>
          ))}
        </ScrollView>
      )}

      {/* New Customer Opening Balance */}
      {!sale.customer && query.length > 0 && (
        <View style={styles.newCustomerBox}>
          <Text style={{ color: "#e65100", fontWeight: "bold", marginBottom: 4 }}>
            New Customer 
          </Text>
          <Text style={styles.label}>Opening Balance (Customer owes you)</Text>
          <TextInput
            style={styles.input}
            keyboardType="numeric"
            value={sale.newCustomerOpeningBalance}
            onChangeText={(t) =>
              setSale((s) => ({ ...s, newCustomerOpeningBalance: t }))
            }
            placeholder="e.g. 0"
          />
        </View>
      )}

      {/* BALANCES */}
      {sale.customer && (
        <View style={styles.balanceBox}>
          <Text>
            Opening Balance: ₹
            {sale.customer.opening_balance.toLocaleString("en-IN")}
          </Text>
          <Text>
            Current Balance: ₹
            {Math.abs(sale.customer.balance).toLocaleString("en-IN")}{" "}
            {sale.customer.balance < 0
              ? "(You will receive)"
              : "(Customer owes)"}
          </Text>
        </View>
      )}

      {/* EXECUTIVE */}
      <Text style={styles.label}>Executive *</Text>
      <View style={styles.execRow}>
        {EXECUTIVES.map((e) => (
          <Pressable
            key={e}
            onPress={() =>
              setSale((s: SaleState) => ({ ...s, executive: e }))
            }
            style={[
              styles.execBtn,
              sale.executive === e && styles.execBtnActive,
            ]}
          >
            <Text
              style={[
                styles.execText,
                sale.executive === e && styles.execTextActive,
              ]}
            >
              {e}
            </Text>
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

/* ---------------- STYLES ---------------- */
const styles = StyleSheet.create({
  container: { gap: 12 },
  label: { fontSize: 14, fontWeight: "600" },
  input: {
    borderWidth: 2,
    borderRadius: 12,
    padding: 14,
    fontSize: 16,
    backgroundColor: "white",
    borderColor: "#eee",
  },
  muted: { opacity: 0.6, fontSize: 12 },
  bold: { fontWeight: "bold" },
  resultRow: {
    padding: 12,
    borderBottomWidth: 1,
    borderColor: "#eee",
  },
  balanceBox: {
    padding: 12,
    backgroundColor: "#f5f5f5",
    borderRadius: 10,
    gap: 4,
  },
  newCustomerBox: {
    padding: 12,
    backgroundColor: "#fff3e0",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#ffb74d",
    marginBottom: 10,
  },
  execRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  execBtn: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 20,
    backgroundColor: "#eee",
  },
  execBtnActive: {
    backgroundColor: "#2e7d32",
  },
  execText: { fontWeight: "600" },
  execTextActive: { color: "white" },
});
