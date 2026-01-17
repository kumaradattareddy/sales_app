import React, { useState, useEffect } from "react";
import {
  View,
  TextInput,
  FlatList,
  Text,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  ViewStyle,
  Modal,
  TouchableOpacity,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

type Props<T> = {
  value: string;
  onChangeText: (text: string) => void;
  fetchSuggestions: (query: string) => Promise<T[]>;
  onSelect: (item: T) => void;
  renderItem: (item: T) => React.ReactNode;
  keyExtractor: (item: T) => string;
  placeholder?: string;
  containerStyle?: ViewStyle;
  allowCustom?: boolean;
};

export function AutocompleteInput<T>({
  value,
  onChangeText,
  fetchSuggestions,
  onSelect,
  renderItem,
  keyExtractor,
  placeholder,
  containerStyle,
  allowCustom = true,
}: Props<T>) {
  const [visible, setVisible] = useState(false);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<T[]>([]);
  const inputRef = React.useRef<TextInput>(null);

  // Reset query when modal opens
  useEffect(() => {
    if (visible) {
      setQuery(value || ""); 
      setResults([]); 
      // Query change will trigger the fetch effect automatically
    }
  }, [visible]);

  const fetchData = async (text: string) => {
      setLoading(true);
      try {
        const data = await fetchSuggestions(text);
        setResults(data);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
        fetchData(query);
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  const handleSelect = (item: T) => {
    onSelect(item);
    setVisible(false);
  };

  return (
    <View style={[styles.container, containerStyle]}>
      {/* TRIGGER INPUT */}
      <Pressable onPress={() => setVisible(true)}>
          <View pointerEvents="none">
            <TextInput
                style={styles.input}
                value={value}
                placeholder={placeholder}
                editable={false} 
            />
          </View>
      </Pressable>

      {/* SEARCH MODAL */}
      <Modal visible={visible} animationType="slide" onRequestClose={() => setVisible(false)}>
        <SafeAreaView style={styles.modalSafe}>
            <View style={styles.modalHeader}>
                <TouchableOpacity onPress={() => setVisible(false)} style={styles.closeBtn}>
                     <Text style={styles.closeText}>Close</Text>
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Select Item</Text>
            </View>
            
            <View style={styles.searchContainer}>
                <TextInput
                    ref={inputRef}
                    style={styles.searchInput}
                    value={query}
                    autoFocus={true} 
                    onChangeText={(t) => {
                        setQuery(t);
                        if (allowCustom) {
                            onChangeText(t); 
                        }
                    }}
                    placeholder="Search..."
                    placeholderTextColor="#999"
                />
                {loading && <ActivityIndicator style={{marginLeft: 10}} />}
            </View>
            
            <FlatList
                data={results}
                keyExtractor={keyExtractor}
                keyboardShouldPersistTaps="handled"
                renderItem={({ item }) => (
                    <TouchableOpacity 
                        style={styles.item} 
                        onPress={() => handleSelect(item)}
                    >
                        {renderItem(item)}
                    </TouchableOpacity>
                )}
                ListEmptyComponent={
                    query.length > 0 && !loading ? (
                         <Text style={{textAlign: 'center', marginTop: 20, color: '#666'}}>No matches found</Text>
                    ) : (
                        !loading && results.length === 0 ? (
                            <Text style={{textAlign: 'center', marginTop: 20, color: '#999'}}>Type to search...</Text>
                        ) : null
                    )
                }
            />
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {},
  input: {
    borderWidth: 1,
    borderColor: "#ccc",
    borderRadius: 8,
    padding: 12,
    backgroundColor: "white",
    fontSize: 16,
    color: "#333",
  },
  modalSafe: {
      flex: 1,
      backgroundColor: "#fff",
      paddingTop: Platform.OS === 'android' ? 40 : 0
  },
  modalHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 16,
      borderBottomWidth: 1,
      borderBottomColor: '#eee'
  },
  closeBtn: {
      padding: 8,
  },
  closeText: {
      color: '#007AFF',
      fontSize: 16,
      fontWeight: '600'
  },
  headerTitle: {
      fontSize: 18,
      fontWeight: 'bold',
      marginLeft: 16
  },
  searchContainer: {
      padding: 16,
      flexDirection: 'row',
      alignItems: 'center',
      borderBottomWidth: 1,
      borderBottomColor: '#eee'
  },
  searchInput: {
      flex: 1,
      backgroundColor: '#f5f5f5',
      padding: 12,
      borderRadius: 10,
      fontSize: 16
  },
  item: {
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#eee",
  },
});
