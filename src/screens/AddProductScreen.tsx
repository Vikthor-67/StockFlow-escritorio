import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppTheme } from '../theme/ThemeContext';
import { useInventory } from '../data/InventoryContext';

export default function AddProductScreen() {
  const navigation = useNavigation();
  const { colors } = useAppTheme();
  const { createProduct, suppliers, categories } = useInventory();
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [category, setCategory] = useState('');
  const [supplier, setSupplier] = useState('');
  const [description, setDescription] = useState('');
  const [stock, setStock] = useState('');
  const [minimum, setMinimum] = useState('5');
  const [price, setPrice] = useState('');
  const [purchasePrice, setPurchasePrice] = useState('');
  const [saving, setSaving] = useState(false);
  const [categoryPickerVisible, setCategoryPickerVisible] = useState(false);
  const [supplierPickerVisible, setSupplierPickerVisible] = useState(false);

  const save = async () => {
    if (!name.trim() || !sku.trim()) {
      Alert.alert('Datos incompletos', 'El nombre y el SKU son obligatorios.');
      return;
    }
    if (!description.trim()) {
      Alert.alert('Datos incompletos', 'Ingresa una descripcion.');
      return;
    }
    if (!category.trim()) {
      Alert.alert('Datos incompletos', 'Selecciona una categoria.');
      return;
    }
    if (!supplier.trim()) {
      Alert.alert(
        'Datos incompletos',
        'Selecciona un proveedor.',
      );
      return;
    }
    if (!stock.trim() || !minimum.trim() || !purchasePrice.trim() || !price.trim()) {
      Alert.alert('Datos incompletos', 'Completa stock, stock minimo y ambos precios.');
      return;
    }
    if (!/^\d+$/.test(stock) || !/^\d+$/.test(minimum)) {
      Alert.alert('Datos numericos', 'Stock y stock minimo solo pueden contener numeros.');
      return;
    }
    if (!/^\d+(\.\d{1,2})?$/.test(purchasePrice) || !/^\d+(\.\d{1,2})?$/.test(price)) {
      Alert.alert('Datos numericos', 'Los precios solo pueden contener numeros y decimales.');
      return;
    }

    setSaving(true);
    try {
      await createProduct({
        name,
        sku,
        category,
        supplier,
        description,
        stock: Number(stock) || 0,
        minimum: Number(minimum) || 0,
        purchasePrice: Number(purchasePrice) || 0,
        salePrice: Number(price) || 0,
      });
      Alert.alert('Producto guardado', `${name} fue agregado al inventario.`, [
        { text: 'Aceptar', onPress: () => navigation.goBack() },
      ]);
    } catch (saveError) {
      const message = saveError instanceof Error ? saveError.message : 'No se pudo guardar el producto.';
      Alert.alert('Error al guardar', message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={[styles.header, { borderBottomColor: colors.border }]}>
          <TouchableOpacity style={styles.closeButton} onPress={() => navigation.goBack()}>
            <Ionicons name="close" size={24} color={colors.secondaryText} />
          </TouchableOpacity>
          <Text style={[styles.title, { color: colors.text }]}>Nuevo producto</Text>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView contentContainerStyle={styles.form} showsVerticalScrollIndicator={false}>
          <View style={styles.photoButton} accessibilityLabel="La fotografía de producto todavía no está disponible">
            <View style={styles.photoIcon}>
              <Ionicons name="camera-outline" size={28} color="#2563EB" />
            </View>
            <Text style={styles.photoText}>Fotografía no disponible todavía</Text>
          </View>

          <Text style={[styles.label, { color: colors.secondaryText }]}>Nombre del producto *</Text>
          <TextInput value={name} onChangeText={setName} placeholder="Ej. Impresora multifuncional" placeholderTextColor={colors.mutedText} style={[styles.input, { backgroundColor: colors.inputBackground, borderColor: colors.border, color: colors.text }]} />

          <Text style={[styles.label, { color: colors.secondaryText }]}>SKU *</Text>
          <TextInput value={sku} onChangeText={setSku} placeholder="Ej. IMP-001" placeholderTextColor={colors.mutedText} style={[styles.input, { backgroundColor: colors.inputBackground, borderColor: colors.border, color: colors.text }]} autoCapitalize="characters" />

          <Text style={[styles.label, { color: colors.secondaryText }]}>Categoria</Text>
          <TouchableOpacity
            style={[styles.input, styles.comboInput, { backgroundColor: colors.inputBackground, borderColor: colors.border }]}
            onPress={() => setCategoryPickerVisible(true)}
          >
            <Text style={{ color: category ? colors.text : colors.mutedText }}>
              {category || 'Seleccione categoria'}
            </Text>
            <Ionicons name="chevron-down" size={18} color={colors.mutedText} />
          </TouchableOpacity>

          <Text style={[styles.label, { color: colors.secondaryText }]}>Descripcion</Text>
          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder="Detalles del producto"
            placeholderTextColor={colors.mutedText}
            multiline
            style={[styles.input, styles.textArea, { backgroundColor: colors.inputBackground, borderColor: colors.border, color: colors.text }]}
          />

          <Text style={[styles.label, { color: colors.secondaryText }]}>Proveedor</Text>
          <TouchableOpacity
            style={[styles.input, styles.comboInput, { backgroundColor: colors.inputBackground, borderColor: colors.border }]}
            onPress={() => setSupplierPickerVisible(true)}
          >
            <Text style={{ color: supplier ? colors.text : colors.mutedText }}>
              {supplier || 'Seleccione proveedor'}
            </Text>
            <Ionicons name="chevron-down" size={18} color={colors.mutedText} />
          </TouchableOpacity>

          <View style={styles.row}>
            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.secondaryText }]}>Stock inicial</Text>
              <TextInput value={stock} onChangeText={(value) => setStock(value.replace(/[^0-9]/g, ''))} placeholder="0" placeholderTextColor={colors.mutedText} style={[styles.input, { backgroundColor: colors.inputBackground, borderColor: colors.border, color: colors.text }]} keyboardType="numeric" />
            </View>
            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.secondaryText }]}>Stock minimo</Text>
              <TextInput value={minimum} onChangeText={(value) => setMinimum(value.replace(/[^0-9]/g, ''))} placeholder="5" placeholderTextColor={colors.mutedText} style={[styles.input, { backgroundColor: colors.inputBackground, borderColor: colors.border, color: colors.text }]} keyboardType="numeric" />
            </View>
          </View>

          <View style={styles.row}>
            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.secondaryText }]}>Precio compra</Text>
              <TextInput value={purchasePrice} onChangeText={(value) => setPurchasePrice(value.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1'))} placeholder="$0.00" placeholderTextColor={colors.mutedText} style={[styles.input, { backgroundColor: colors.inputBackground, borderColor: colors.border, color: colors.text }]} keyboardType="decimal-pad" />
            </View>
            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.secondaryText }]}>Precio venta</Text>
              <TextInput value={price} onChangeText={(value) => setPrice(value.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1'))} placeholder="$0.00" placeholderTextColor={colors.mutedText} style={[styles.input, { backgroundColor: colors.inputBackground, borderColor: colors.border, color: colors.text }]} keyboardType="decimal-pad" />
            </View>
          </View>

          <TouchableOpacity
            style={[styles.saveButton, saving && { opacity: 0.65 }]}
            onPress={save}
            disabled={saving}
          >
            <Ionicons name="checkmark-circle" size={21} color="#FFFFFF" />
            <Text style={styles.saveText}>{saving ? 'Guardando...' : 'Guardar producto'}</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal
        visible={categoryPickerVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setCategoryPickerVisible(false)}
      >
        <View style={styles.pickerBackdrop}>
          <View style={[styles.pickerCard, { backgroundColor: colors.surface }]}>
            <Text style={[styles.pickerTitle, { color: colors.text }]}>Seleccione categoria</Text>
            {categories.length === 0 && (
              <Text style={[styles.pickerEmpty, { color: colors.mutedText }]}>No hay categorias registradas</Text>
            )}
            <ScrollView style={styles.pickerList} keyboardShouldPersistTaps="handled">
              {categories.map((item) => (
                <TouchableOpacity
                  key={item.id}
                  style={[styles.pickerOption, { borderBottomColor: colors.border }]}
                  onPress={() => {
                    setCategory(item.nombre);
                    setCategoryPickerVisible(false);
                  }}
                >
                  <Text style={[styles.pickerOptionText, { color: colors.text }]}>{item.nombre}</Text>
                  {category === item.nombre && <Ionicons name="checkmark" size={20} color="#2563EB" />}
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal
        visible={supplierPickerVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setSupplierPickerVisible(false)}
      >
        <View style={styles.pickerBackdrop}>
          <View style={[styles.pickerCard, { backgroundColor: colors.surface }]}>
            <Text style={[styles.pickerTitle, { color: colors.text }]}>Seleccione proveedor</Text>
            {suppliers.length === 0 && (
              <Text style={[styles.pickerEmpty, { color: colors.mutedText }]}>No hay proveedores registrados</Text>
            )}
            <ScrollView style={styles.pickerList} keyboardShouldPersistTaps="handled">
              {suppliers.map((item) => (
                <TouchableOpacity
                  key={item.id}
                  style={[styles.pickerOption, { borderBottomColor: colors.border }]}
                  onPress={() => {
                    setSupplier(item.nombre);
                    setSupplierPickerVisible(false);
                  }}
                >
                  <Text style={[styles.pickerOptionText, { color: colors.text }]}>{item.nombre}</Text>
                  {supplier === item.nombre && <Ionicons name="checkmark" size={20} color="#2563EB" />}
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F8FAFC' },
  flex: { flex: 1 },
  header: { height: 64, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: '#E2E8F0' },
  closeButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#FFFFFF', justifyContent: 'center', alignItems: 'center' },
  title: { color: '#0F172A', fontSize: 18, fontWeight: '900' },
  form: { padding: 20, paddingBottom: 40 },
  photoButton: { height: 140, borderRadius: 16, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#BFDBFE', backgroundColor: '#EFF6FF', justifyContent: 'center', alignItems: 'center', marginBottom: 22 },
  photoIcon: { width: 52, height: 52, borderRadius: 26, backgroundColor: '#FFFFFF', justifyContent: 'center', alignItems: 'center', marginBottom: 8 },
  photoText: { color: '#2563EB', fontWeight: '700', fontSize: 13 },
  label: { color: '#334155', fontSize: 13, fontWeight: '700', marginBottom: 8, marginTop: 10 },
  input: { height: 52, borderRadius: 12, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#FFFFFF', paddingHorizontal: 14, color: '#0F172A' },
  comboInput: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  textArea: { height: 88, paddingTop: 14, textAlignVertical: 'top' },
  row: { flexDirection: 'row', gap: 12 },
  field: { flex: 1 },
  saveButton: { height: 54, borderRadius: 12, backgroundColor: '#2563EB', flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, marginTop: 28 },
  saveText: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
  pickerBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'flex-end' },
  pickerCard: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 34, maxHeight: '70%' },
  pickerTitle: { fontSize: 20, fontWeight: '900', marginBottom: 10 },
  pickerEmpty: { textAlign: 'center', paddingVertical: 20 },
  pickerList: { flexShrink: 1 },
  pickerOption: { height: 58, borderBottomWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pickerOptionText: { fontSize: 15, fontWeight: '700' },
});
