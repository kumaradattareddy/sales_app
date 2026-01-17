import { View, Text, TextInput, StyleSheet, ScrollView, Pressable } from "react-native";
import { SaleState } from "@/types";

type Props = {
  sale: SaleState;
  setSale: React.Dispatch<React.SetStateAction<SaleState>>;
};

export default function StepCharges({ sale, setSale }: Props) {
  function handleNum(key: keyof SaleState, val: string) {
    if (val === "" || /^\d*\.?\d*$/.test(val)) {
      setSale((prev) => ({ ...prev, [key]: val }));
    }
  }

  return (
    <ScrollView 
        contentContainerStyle={[styles.container, { paddingBottom: 220 }]}
        keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.header}>Add Charges & Discounts</Text>

      <View style={styles.group}>
        <Text style={styles.label}>GST</Text>
        <TextInput
          style={styles.input}
          keyboardType="numeric"
          value={sale.gst}
          onChangeText={(t) => handleNum("gst", t)}
          placeholder="0"
        />
      </View>

      <View style={styles.group}>
        <Text style={styles.label}>Hamali / Loading</Text>
        <TextInput
          style={styles.input}
          keyboardType="numeric"
          value={sale.hamali}
          onChangeText={(t) => handleNum("hamali", t)}
          placeholder="0"
        />
      </View>

      <View style={styles.group}>
        <Text style={styles.label}>Transport</Text>
        <TextInput
          style={styles.input}
          keyboardType="numeric"
          value={sale.transport}
          onChangeText={(t) => handleNum("transport", t)}
          placeholder="0"
        />
        
        {/* Transport Type Selection */}
        <View style={{flexDirection: 'row', gap: 10, marginTop: 8}}>
            <Pressable 
                onPress={() => setSale(s => ({...s, transportDetails: 'Personal'}))}
                style={[
                    styles.chip, 
                    sale.transportDetails === 'Personal' ? styles.chipActive : {}
                ]}
            >
                <Text style={sale.transportDetails === 'Personal' ? styles.chipTextActive : styles.chipText}>Personal</Text>
            </Pressable>

            <Pressable 
                onPress={() => {
                    if (sale.transportDetails === 'Personal') {
                        setSale(s => ({...s, transportDetails: ''}));
                    }
                }}
                style={[
                    styles.chip, 
                    sale.transportDetails !== 'Personal' ? styles.chipActive : {}
                ]}
            >
                <Text style={sale.transportDetails !== 'Personal' ? styles.chipTextActive : styles.chipText}>Vehicle / Other</Text>
            </Pressable>
        </View>

        {/* Input for Vehicle Number (Hidden if Personal) */}
        {sale.transportDetails !== 'Personal' && (
            <TextInput
            style={[styles.input, { marginTop: 8 }]}
            value={sale.transportDetails}
            onChangeText={(t) => setSale(s => ({ ...s, transportDetails: t.toUpperCase() }))}
            placeholder="Enter Vehicle No. / Details"
            autoCapitalize="characters"
            />
        )}
      </View>

      <View style={styles.divider} />

      <Text style={styles.header}>Discount</Text>
      <View style={styles.group}>
        <Text style={styles.label}>Reason / Details</Text>
        <TextInput
          style={styles.input}
          value={sale.discountDetails}
          onChangeText={(t) => setSale((s) => ({ ...s, discountDetails: t }))}
          placeholder="e.g. Special Discount"
        />
      </View>
      <View style={styles.group}>
        <Text style={styles.label}>Amount</Text>
        <TextInput
          style={[styles.input, { borderColor: "green" }]}
          keyboardType="numeric"
          value={sale.discountAmount}
          onChangeText={(t) => handleNum("discountAmount", t)}
          placeholder="0"
        />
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
  divider: { height: 1, backgroundColor: "#eee", marginVertical: 8 },
  chip: {
      paddingVertical: 8,
      paddingHorizontal: 16,
      borderRadius: 20,
      backgroundColor: '#f0f0f0',
      borderWidth: 1,
      borderColor: '#ddd'
  },
  chipActive: {
      backgroundColor: '#e8f5e9', // Light green
      borderColor: '#2e7d32'
  },
  chipText: { color: '#666' },
  chipTextActive: { color: '#2e7d32', fontWeight: 'bold' }
});
