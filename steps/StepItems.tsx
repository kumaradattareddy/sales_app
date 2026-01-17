import {
  View,
  Text,
  TextInput,
  Pressable,
  FlatList,
  StyleSheet,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { useState, useRef, memo, useCallback } from "react";
import { supabase } from "../lib/supabase";
import { ProductLite, Row, SaleState } from "@/types";
import { AutocompleteInput } from "../components/AutocompleteInput";

type Props = {
  sale: SaleState;
  setSale: React.Dispatch<React.SetStateAction<SaleState>>;
};

// Extracted Row Component to prevent re-render issues
const ItemRow = memo(({ 
  item, 
  index, 
  onUpdate, 
  onRemove, 
  fetchSuggestions,
  count 
}: { 
  item: Row; 
  index: number; 
  onUpdate: (id: string, updates: Partial<Row>) => void;
  onRemove: (id: string) => void;
  fetchSuggestions: (q: string) => Promise<ProductLite[]>;
  count: number;
}) => {
    const amount = (parseFloat(item.qty) || 0) * (parseFloat(item.rate) || 0);

    return (
      <View style={styles.card}>
        <View style={styles.headerRow}>
          <Text style={styles.rowTitle}>Item #{index + 1}</Text>
          {count > 1 && (
            <Pressable onPress={() => onRemove(item._rowId)}>
              <Text style={styles.deleteBtn}>✕</Text>
            </Pressable>
          )}
        </View>

        {/* Product Name (Autocomplete) */}
        <Text style={styles.label}>Product</Text>
        <AutocompleteInput<ProductLite>
          value={item.product_name}
          onChangeText={(t) => onUpdate(item._rowId, { product_name: t })}
          fetchSuggestions={fetchSuggestions}
          placeholder="Search product..."
          allowCustom={false}
          keyExtractor={(p) => String(p.id)}
          renderItem={(p) => (
            <View>
              <Text style={{ fontWeight: "bold" }}>{p.name}</Text>
              <Text style={{ fontSize: 12, color: "#666" }}>
                {p.material} · {p.size} · {p.unit}
              </Text>
              <Text style={{ fontSize: 12, color: (p.current_stock || 0) < 0 ? 'red' : 'green', marginTop: 2 }}>
                 Stock: {p.current_stock ?? p.stock ?? 'N/A'}
              </Text>
            </View>
          )}
          onSelect={(p) => {
            onUpdate(item._rowId, {
              product_id: p.id,
              product_name: p.name || "",
              material: p.material || "",
              size: p.size || "",
              unit: p.unit || "",
            });
          }}
          containerStyle={{ marginBottom: 8, zIndex: 100 - index }} 
        />

        {/* Details Row */}
        <View style={styles.row}>
          <View style={styles.col}>
            <Text style={styles.label}>Material</Text>
            <TextInput
              style={styles.input}
              value={item.material}
              onChangeText={(t) => onUpdate(item._rowId, { material: t })}
            />
          </View>
          <View style={styles.col}>
            <Text style={styles.label}>Size</Text>
            <TextInput
              style={styles.input}
              value={item.size}
              onChangeText={(t) => onUpdate(item._rowId, { size: t })}
            />
          </View>
          <View style={[styles.col, { flex: 0.5 }]}>
            <Text style={styles.label}>Unit</Text>
            <TextInput
              style={styles.input}
              value={item.unit}
              onChangeText={(t) => onUpdate(item._rowId, { unit: t })}
            />
          </View>
        </View>

        {/* Qty & Rate Row */}
        <View style={styles.row}>
          <View style={styles.col}>
            <Text style={styles.label}>Qty</Text>
            <TextInput
              style={styles.input}
              keyboardType="numeric"
              value={item.qty}
              onChangeText={(t) => onUpdate(item._rowId, { qty: t })}
            />
          </View>
          <View style={styles.col}>
            <Text style={styles.label}>Rate</Text>
            <TextInput
              style={styles.input}
              keyboardType="numeric"
              value={item.rate}
              onChangeText={(t) => onUpdate(item._rowId, { rate: t })}
            />
          </View>
          <View style={styles.col}>
            <Text style={styles.label}>Amount</Text>
            <View style={[styles.input, { backgroundColor: "#f9f9f9", justifyContent: 'center' }]}>
              <Text>₹{amount.toLocaleString("en-IN")}</Text>
            </View>
          </View>
        </View>
      </View>
    );
});

export default function StepItems({ sale, setSale }: Props) {
  const listRef = useRef<FlatList>(null);

  /* ---------------- HELPERS ---------------- */
  const updateRow = useCallback((rowId: string, updates: Partial<Row>) => {
    setSale((prev) => ({
      ...prev,
      rows: prev.rows.map((r) =>
        r._rowId === rowId ? { ...r, ...updates } : r
      ),
    }));
  }, [setSale]);

  const addRow = useCallback(() => {
    setSale((prev) => ({
      ...prev,
      rows: [
        ...prev.rows,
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
    }));

    // Auto-scroll to the new item
    setTimeout(() => {
      listRef.current?.scrollToEnd({ animated: true });
    }, 100);
  }, [setSale]);

  const removeRow = useCallback((rowId: string) => {
    setSale((prev) => {
        if (prev.rows.length <= 1) return prev;
        return {
          ...prev,
          rows: prev.rows.filter((r) => r._rowId !== rowId),
        }
    });
  }, [setSale]);

  /* ---------------- PRODUCT SEARCH ---------------- */
  const fetchProducts = useCallback(async (query: string): Promise<ProductLite[]> => {
    const { data } = await supabase
      .from("products")
      .select("*")
      .ilike("name", `%${query}%`)
      .limit(10);
    return (data as ProductLite[]) || [];
  }, []);

  return (
    <KeyboardAvoidingView 
        style={styles.container} 
        behavior="padding"
        keyboardVerticalOffset={140}
    >
      <FlatList
        ref={listRef}
        data={sale.rows}
        keyExtractor={(r) => r._rowId}
        renderItem={({ item, index }) => (
            <ItemRow 
                item={item} 
                index={index} 
                onUpdate={updateRow} 
                onRemove={removeRow} 
                fetchSuggestions={fetchProducts}
                count={sale.rows.length} 
            />
        )}
        contentContainerStyle={{ gap: 16, paddingBottom: 300 }} 
        style={{ flex: 1 }}
        keyboardShouldPersistTaps="handled"
        // Performance Optimizations
        initialNumToRender={10}
        maxToRenderPerBatch={10}
        windowSize={20} 
        removeClippedSubviews={false} 
        updateCellsBatchingPeriod={50}
        getItemLayout={(data, index) => (
            { length: 280, offset: 280 * index, index }
        )}
        ListFooterComponent={
            <View style={{ gap: 16, paddingTop: 20 }}>
                <Pressable style={styles.addBtn} onPress={addRow}>
                <Text style={styles.addBtnText}>+ Add Item</Text>
                </Pressable>
                <View style={styles.totalBox}>
                <Text style={styles.totalText}>
                    Total: ₹
                    {sale.rows
                    .reduce(
                        (sum, r) =>
                        sum + (parseFloat(r.qty) || 0) * (parseFloat(r.rate) || 0),
                        0
                    )
                    .toLocaleString("en-IN")}
                </Text>
                </View>
            </View>
        }
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  card: {
    backgroundColor: "white",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "#f0f0f0",
    elevation: 3,
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 6,
    marginBottom: 2 // helper
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 12,
    alignItems: 'center'
  },
  rowTitle: { fontWeight: "800", fontSize: 16, color: "#111" },
  deleteBtn: { fontSize: 20, color: "#ef5350", padding: 8, marginTop: -8, marginRight: -8 },
  label: { fontSize: 12, fontWeight: '600', color: "#777", marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5 },
  input: {
    borderWidth: 1,
    borderColor: "#e0e0e0",
    borderRadius: 10,
    padding: 12,
    fontSize: 16,
    backgroundColor: "#fcfcfc",
    color: "#333"
  },
  row: { flexDirection: "row", gap: 10, marginBottom: 12 },
  col: { flex: 1 },
  addBtn: {
    padding: 16,
    borderRadius: 12,
    alignItems: "center",
    marginBottom: 16,
    borderWidth: 2,
    borderColor: "#e0e0e0",
    borderStyle: "dashed",
    backgroundColor: "#fafafa",
  },
  addBtnText: { fontWeight: "700", color: "#666", fontSize: 16 },
  totalBox: { 
      padding: 16, 
      backgroundColor: "#e8f5e9", 
      borderRadius: 12, 
      alignItems: "flex-end",
      borderWidth: 1,
      borderColor: "#c8e6c9"
  },
  totalText: { fontSize: 20, fontWeight: "800", color: "#2e7d32" },
});
