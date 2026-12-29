import { Ionicons } from '@expo/vector-icons';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { MainTabParamList, RootStackParamList } from '../../App';
import { useAppTheme } from '../theme/ThemeContext';
import { useInventory } from '../data/InventoryContext';
import { useAuthProfile } from '../data/AuthContext';

type ProductFilter = 'all' | 'low' | 'available';

function exportProductsCsv(products: ReturnType<typeof useInventory>['products']) {
  const columns = [
    ['SKU', (product: (typeof products)[number]) => product.sku],
    ['Producto', (product: (typeof products)[number]) => product.name],
    ['Descripcion', (product: (typeof products)[number]) => product.description ?? ''],
    ['Categoria', (product: (typeof products)[number]) => product.category],
    ['Proveedor', (product: (typeof products)[number]) => product.supplier],
    ['Stock', (product: (typeof products)[number]) => product.stock],
    ['Stock minimo', (product: (typeof products)[number]) => product.minimum],
    ['Precio de compra', (product: (typeof products)[number]) => product.purchasePrice],
    ['Precio de venta', (product: (typeof products)[number]) => product.price],
  ] as const;
  const escapeCsv = (value: unknown) => `"${String(value).replace(/"/g, '""')}"`;
  const rows = [
    columns.map(([label]) => escapeCsv(label)).join(';'),
    ...products.map((product) => columns.map(([, getValue]) => escapeCsv(getValue(product))).join(';')),
  ];
  const blob = new Blob([`\uFEFF${rows.join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `stockflow-inventario-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

const PRODUCT_FILTERS: { value: ProductFilter; label: string }[] = [
  { value: 'all', label: 'Todos los productos' },
  { value: 'low', label: 'Solo stock bajo' },
  { value: 'available', label: 'Stock suficiente' },
];

export default function InventoryScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const tabNavigation = useNavigation<BottomTabNavigationProp<MainTabParamList, 'Inventory'>>();
  const route = useRoute<RouteProp<MainTabParamList, 'Inventory'>>();
  const { colors } = useAppTheme();
  const { isAdmin, isBodeguero } = useAuthProfile();
  const { products, categories, suppliers, loading, error, updateProduct, archiveProduct, setProductStock, createCategory, updateCategory, createSupplier, updateSupplier } = useInventory();
  const [section, setSection] = useState<'products' | 'categories' | 'suppliers'>('products');
  const [query, setQuery] = useState('');
  const [productFilter, setProductFilter] = useState<ProductFilter>('all');
  const [filterVisible, setFilterVisible] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [category, setCategory] = useState('');
  const [supplier, setSupplier] = useState('');
  const [description, setDescription] = useState('');
  const [stock, setStock] = useState('');
  const [stockAdjustment, setStockAdjustment] = useState('');
  const [editingStock, setEditingStock] = useState(false);
  const [minimum, setMinimum] = useState('');
  const [purchasePrice, setPurchasePrice] = useState('');
  const [salePrice, setSalePrice] = useState('');
  const [saving, setSaving] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [catalogVisible, setCatalogVisible] = useState(false);
  const [catalogEditing, setCatalogEditing] = useState(false);
  const [catalogId, setCatalogId] = useState<string | null>(null);
  const [catalogName, setCatalogName] = useState('');
  const [catalogDescription, setCatalogDescription] = useState('');
  const [catalogContact, setCatalogContact] = useState('');
  const [catalogPhone, setCatalogPhone] = useState('');
  const [catalogEmail, setCatalogEmail] = useState('');
  const [categoryPickerVisible, setCategoryPickerVisible] = useState(false);
  const [supplierPickerVisible, setSupplierPickerVisible] = useState(false);
  const selected = products.find((product) => product.id === selectedId) ?? null;

  useEffect(() => {
    const productId = route.params?.productId;
    if (!productId) return;

    setSection('products');
    setEditing(false);
    setEditingStock(false);
    setSelectedId(productId);
    tabNavigation.setParams({ productId: undefined });
  }, [route.params?.productId, tabNavigation]);

  const openProduct = (productId: string) => {
    setEditing(false);
    setEditingStock(false);
    setSelectedId(productId);
  };

  const closeProduct = () => {
    setSelectedId(null);
    setEditing(false);
    setEditingStock(false);
  };

  const startEditing = () => {
    if (!selected) return;
    setEditingStock(false);
    setName(selected.name);
    setSku(selected.sku);
    setCategory(selected.category === 'Sin categoria' ? '' : selected.category);
    setSupplier(selected.supplier === 'Sin proveedor' ? '' : selected.supplier);
    setDescription(selected.description ?? '');
    setStock(String(selected.stock));
    setMinimum(String(selected.minimum));
    setPurchasePrice(String(selected.purchasePrice));
    setSalePrice(String(selected.price));
    setEditing(true);
  };

  const saveEdit = async () => {
    if (!selected) return;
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
      Alert.alert('Datos incompletos', 'Selecciona un proveedor.');
      return;
    }
    if (!stock.trim() || !minimum.trim() || !purchasePrice.trim() || !salePrice.trim()) {
      Alert.alert('Datos incompletos', 'Completa stock, stock minimo y precios.');
      return;
    }
    if (!/^\d+$/.test(stock) || !/^\d+$/.test(minimum)) {
      Alert.alert('Datos numericos', 'Stock y stock minimo solo permiten numeros.');
      return;
    }
    if (!/^\d+(\.\d{1,2})?$/.test(purchasePrice) || !/^\d+(\.\d{1,2})?$/.test(salePrice)) {
      Alert.alert('Datos numericos', 'Los precios solo permiten numeros y decimales.');
      return;
    }

    setSaving(true);
    try {
      await updateProduct({
        id: selected.id,
        name,
        sku,
        category,
        supplier,
        description,
        stock: Number(stock) || 0,
        minimum: Number(minimum) || 0,
        purchasePrice: Number(purchasePrice) || 0,
        salePrice: Number(salePrice) || 0,
      });
      setEditing(false);
      Alert.alert('Producto actualizado', 'La informacion fue guardada.');
    } catch (updateError) {
      Alert.alert(
        'No se pudo actualizar',
        updateError instanceof Error ? updateError.message : 'Error desconocido.',
      );
    } finally {
      setSaving(false);
    }
  };

  const saveStockAdjustment = async () => {
    if (!selected || !/^\d+$/.test(stockAdjustment)) {
      Alert.alert('Stock inválido', 'Ingresa una cantidad entera igual o mayor que cero.');
      return;
    }
    setSaving(true);
    try {
      await setProductStock(selected.id, Number(stockAdjustment), 'Ajuste de stock desde inventario');
      setEditingStock(false);
      Alert.alert('Stock actualizado', 'El ajuste quedó registrado en movimientos.');
    } catch (adjustmentError) {
      Alert.alert('No se pudo actualizar el stock', adjustmentError instanceof Error ? adjustmentError.message : 'Error desconocido.');
    } finally {
      setSaving(false);
    }
  };

  const confirmArchiveProduct = () => {
    if (!selected) return;

    const productId = selected.id;
    const productName = selected.name;
    Alert.alert(
      'Archivar producto',
      `${productName} dejará de aparecer en el inventario. Sus movimientos históricos se conservarán.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Archivar',
          style: 'destructive',
          onPress: async () => {
            setArchiving(true);
            try {
              await archiveProduct(productId);
              closeProduct();
              Alert.alert('Producto archivado', `${productName} se ocultó del inventario.`);
            } catch (archiveError) {
              Alert.alert(
                'No se pudo archivar',
                archiveError instanceof Error ? archiveError.message : 'Error desconocido.',
              );
            } finally {
              setArchiving(false);
            }
          },
        },
      ],
    );
  };

  const openCatalogCreate = () => {
    setCatalogId(null);
    setCatalogEditing(false);
    setCatalogName('');
    setCatalogDescription('');
    setCatalogContact('');
    setCatalogPhone('');
    setCatalogEmail('');
    setCatalogVisible(true);
  };

  const openCategory = (id: string) => {
    const category = categories.find((item) => item.id === id);
    if (!category) return;
    setCatalogId(id);
    setCatalogName(category.nombre);
    setCatalogDescription(category.descripcion ?? '');
    setCatalogEditing(false);
    setCatalogVisible(true);
  };

  const openSupplier = (id: string) => {
    const supplier = suppliers.find((item) => item.id === id);
    if (!supplier) return;
    setCatalogId(id);
    setCatalogName(supplier.nombre);
    setCatalogContact(supplier.contacto ?? '');
    setCatalogPhone(supplier.telefono ?? '');
    setCatalogEmail(supplier.email ?? '');
    setCatalogEditing(false);
    setCatalogVisible(true);
  };

  const saveCatalog = async () => {
    if (!catalogName.trim()) {
      Alert.alert('Dato requerido', section === 'categories'
        ? 'Ingresa el nombre de la categoria.'
        : 'Ingresa el nombre del proveedor.');
      return;
    }
    if (section === 'categories' && !catalogDescription.trim()) {
      Alert.alert('Dato requerido', 'Ingresa la descripcion de la categoria.');
      return;
    }
    if (section === 'suppliers') {
      if (!catalogContact.trim() || !catalogPhone.trim() || !catalogEmail.trim()) {
        Alert.alert('Datos incompletos', 'Completa contacto, telefono y correo del proveedor.');
        return;
      }
      if (!/^[0-9+\s()-]+$/.test(catalogPhone)) {
        Alert.alert('Datos numericos', 'El telefono solo puede contener numeros y simbolos validos.');
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(catalogEmail)) {
        Alert.alert('Correo invalido', 'Ingresa un correo electronico valido.');
        return;
      }
    }

    setSaving(true);
    try {
      if (section === 'categories') {
        if (catalogId) await updateCategory(catalogId, catalogName, catalogDescription);
        else await createCategory(catalogName, catalogDescription);
      } else {
        if (catalogId) await updateSupplier(catalogId, catalogName, catalogContact, catalogPhone, catalogEmail);
        else await createSupplier(catalogName, catalogContact, catalogPhone, catalogEmail);
      }
      setCatalogVisible(false);
      Alert.alert('Guardado', 'La informacion fue guardada.');
    } catch (catalogError) {
      Alert.alert('No se pudo guardar', catalogError instanceof Error ? catalogError.message : 'Error desconocido.');
    } finally {
      setSaving(false);
    }
  };
  const filtered = products.filter((product) => {
    const matchesQuery = `${product.name} ${product.sku}`.toLowerCase().includes(query.toLowerCase());
    const matchesStock = productFilter === 'all'
      || (productFilter === 'low' && product.stock <= product.minimum)
      || (productFilter === 'available' && product.stock > product.minimum);
    return matchesQuery && matchesStock;
  });

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]} edges={['top']}>
      <View style={styles.container}>
        <View style={styles.header}>
          <View>
            <Text style={[styles.title, { color: colors.text }]}>Inventario</Text>
            <Text style={[styles.subtitle, { color: colors.mutedText }]}>
              {section === 'products'
                ? `${products.length} productos registrados`
                : section === 'categories'
                  ? `${categories.length} categorias registradas`
                  : `${suppliers.length} proveedores registrados`}
            </Text>
          </View>
          <View style={styles.headerActions}>
          {section === 'products' && (
            <TouchableOpacity
              style={styles.exportButton}
              onPress={() => exportProductsCsv(products)}
              accessibilityRole="button"
              accessibilityLabel="Exportar inventario a CSV"
            >
              <Ionicons name="download-outline" size={19} color="#2563EB" />
              <Text style={styles.exportButtonText}>Exportar CSV</Text>
            </TouchableOpacity>
          )}
          {isAdmin && (
            <TouchableOpacity
              style={styles.headerButton}
              onPress={section === 'products'
                ? () => navigation.navigate('AddProduct')
                : openCatalogCreate}
            >
              <Ionicons name="add" size={24} color="#FFFFFF" />
            </TouchableOpacity>
          )}
          </View>
        </View>

        <View style={styles.sectionTabs}>
          {([
            ['products', 'Productos'],
            ['categories', 'Categorias'],
            ['suppliers', 'Proveedores'],
          ] as const).map(([key, label]) => (
            <TouchableOpacity
              key={key}
              style={[styles.sectionTab, section === key && styles.sectionTabActive]}
              onPress={() => setSection(key)}
            >
              <Text style={[styles.sectionTabText, section === key && styles.sectionTabTextActive]}>
                {label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.searchRow}>
          <View style={[styles.search, { backgroundColor: colors.inputBackground, borderColor: colors.border }]}>
            <Ionicons name="search" size={20} color="#94A3B8" />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={section === 'products'
                ? 'Buscar producto o SKU'
                : section === 'categories'
                  ? 'Buscar categoria'
                  : 'Buscar proveedor'}
              placeholderTextColor="#A8B2C1"
              style={[styles.searchInput, { color: colors.text }]}
            />
          </View>
          {section === 'products' && (
            <TouchableOpacity
              style={[styles.filterButton, { backgroundColor: colors.surface, borderColor: colors.border }]}
              onPress={() => setFilterVisible(true)}
              accessibilityRole="button"
              accessibilityLabel="Filtrar productos por nivel de stock"
            >
              <Ionicons name="options-outline" size={21} color={colors.mutedText} />
            </TouchableOpacity>
          )}
        </View>

        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.list}>
          {loading && <ActivityIndicator size="small" color="#2563EB" style={{ marginBottom: 12 }} />}
          {error && <Text style={{ color: '#DC2626', marginBottom: 12 }}>{error}</Text>}
          {section === 'products' && filtered.map((product) => {
            const low = product.stock <= product.minimum;
            return (
              <TouchableOpacity
                key={product.id}
                style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
                activeOpacity={0.75}
                onPress={() => openProduct(product.id)}
              >
                <View style={[styles.productIcon, { backgroundColor: product.color }]}>
                  <Ionicons name="cube-outline" size={25} color="#64748B" />
                </View>
                <View style={styles.info}>
                  <Text style={[styles.productName, { color: colors.text }]}>{product.name}</Text>
                  <Text style={styles.sku}>{product.sku} - {product.category}</Text>
                  <View style={styles.stockRow}>
                    <View style={[styles.statusDot, { backgroundColor: low ? '#EF4444' : '#22C55E' }]} />
                    <Text style={[styles.stock, { color: low ? '#DC2626' : '#16A34A' }]}>
                      {low ? 'Stock bajo' : 'Disponible'}
                    </Text>
                  </View>
                </View>
                <View style={styles.amount}>
                  <Text style={[styles.quantity, { color: colors.text }]}>{product.stock}</Text>
                  <Text style={[styles.units, { color: colors.mutedText }]}>unidades</Text>
                  <Text style={styles.price}>${product.price.toFixed(2)}</Text>
                </View>
              </TouchableOpacity>
            );
          })}
          {section === 'products' && !loading && !error && filtered.length === 0 && (
            <Text style={[styles.empty, { color: colors.mutedText }]}>
              {products.length === 0 ? 'Aún no hay productos registrados.' : 'No hay productos que coincidan con la búsqueda o el filtro.'}
            </Text>
          )}
          {section === 'categories' && categories
            .filter((item) => item.nombre.toLowerCase().includes(query.toLowerCase()))
            .map((category) => (
              <TouchableOpacity
                key={category.id}
                style={[styles.catalogCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
                onPress={() => openCategory(category.id)}
              >
                <View style={[styles.catalogIcon, { backgroundColor: '#DBEAFE' }]}>
                  <Ionicons name="pricetag-outline" size={22} color="#2563EB" />
                </View>
                <View style={styles.catalogInfo}>
                  <Text style={[styles.catalogName, { color: colors.text }]}>{category.nombre}</Text>
                  <Text style={[styles.catalogMeta, { color: colors.mutedText }]}>
                    {category.descripcion || 'Sin descripcion'}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={colors.mutedText} />
              </TouchableOpacity>
            ))}
          {section === 'categories' && !loading && !error && categories.length === 0 && (
            <Text style={[styles.empty, { color: colors.mutedText }]}>Aún no hay categorías registradas.</Text>
          )}
          {section === 'suppliers' && suppliers
            .filter((item) =>
              `${item.nombre} ${item.contacto ?? ''} ${item.email ?? ''}`
                .toLowerCase()
                .includes(query.toLowerCase())
            )
            .map((supplier) => (
              <TouchableOpacity
                key={supplier.id}
                style={[styles.catalogCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
                onPress={() => openSupplier(supplier.id)}
              >
                <View style={[styles.catalogIcon, { backgroundColor: '#DCFCE7' }]}>
                  <Ionicons name="business-outline" size={22} color="#16A34A" />
                </View>
                <View style={styles.catalogInfo}>
                  <Text style={[styles.catalogName, { color: colors.text }]}>{supplier.nombre}</Text>
                  <Text style={[styles.catalogMeta, { color: colors.mutedText }]}>
                    {supplier.contacto || supplier.email || 'Sin datos de contacto'}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={colors.mutedText} />
              </TouchableOpacity>
            ))}
          {section === 'suppliers' && !loading && !error && suppliers.length === 0 && (
            <Text style={[styles.empty, { color: colors.mutedText }]}>Aún no hay proveedores registrados.</Text>
          )}
        </ScrollView>
      </View>

      <Modal visible={filterVisible} transparent animationType="slide" onRequestClose={() => setFilterVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, styles.filterSheet, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Filtrar inventario</Text>
              <TouchableOpacity onPress={() => setFilterVisible(false)} accessibilityRole="button" accessibilityLabel="Cerrar filtros">
                <Ionicons name="close" size={24} color={colors.mutedText} />
              </TouchableOpacity>
            </View>
            {PRODUCT_FILTERS.map((option) => (
              <TouchableOpacity
                key={option.value}
                style={[styles.modalPickerOption, { borderBottomColor: colors.border }]}
                onPress={() => {
                  setProductFilter(option.value);
                  setFilterVisible(false);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: productFilter === option.value }}
              >
                <Text style={[styles.modalPickerText, { color: colors.text }]}>{option.label}</Text>
                {productFilter === option.value && <Ionicons name="checkmark" size={20} color="#2563EB" />}
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </Modal>

      <Modal
        visible={selected !== null}
        transparent
        animationType="slide"
        onRequestClose={() => {
          closeProduct();
        }}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={[styles.modalCard, styles.productModalCard, {
            backgroundColor: colors.surface,
            borderTopColor: colors.border,
          }]}>
            {selected && (
              <>
                <View style={styles.modalHeader}>
                  <Text style={[styles.modalTitle, { color: colors.text }]}>
                    {editing ? 'Editar producto' : 'Detalle del producto'}
                  </Text>
                  <TouchableOpacity onPress={closeProduct} accessibilityRole="button" accessibilityLabel="Cerrar detalle del producto">
                    <Ionicons name="close" size={24} color={colors.mutedText} />
                  </TouchableOpacity>
                </View>

                {editing ? (
                  <ScrollView style={styles.productModalBody} contentContainerStyle={styles.productModalBodyContent} showsVerticalScrollIndicator>
                    <Text style={[styles.modalLabel, { color: colors.secondaryText }]}>Nombre</Text>
                    <TextInput value={name} onChangeText={setName} style={[styles.modalInput, { backgroundColor: colors.inputBackground, borderColor: colors.border, color: colors.text }]} />
                    <Text style={[styles.modalLabel, { color: colors.secondaryText }]}>SKU</Text>
                    <TextInput value={sku} onChangeText={setSku} autoCapitalize="characters" style={[styles.modalInput, { backgroundColor: colors.inputBackground, borderColor: colors.border, color: colors.text }]} />
                    <Text style={[styles.modalLabel, { color: colors.secondaryText }]}>Categoria</Text>
                    <TouchableOpacity
                      style={[styles.modalCombo, { backgroundColor: colors.inputBackground, borderColor: colors.border }]}
                      onPress={() => setCategoryPickerVisible(true)}
                    >
                      <Text style={{ color: category ? colors.text : colors.mutedText }}>
                        {category || 'Seleccione categoria'}
                      </Text>
                      <Ionicons name="chevron-down" size={18} color={colors.mutedText} />
                    </TouchableOpacity>
                    <Text style={[styles.modalLabel, { color: colors.secondaryText }]}>Proveedor</Text>
                    <TouchableOpacity
                      style={[styles.modalCombo, { backgroundColor: colors.inputBackground, borderColor: colors.border }]}
                      onPress={() => setSupplierPickerVisible(true)}
                    >
                      <Text style={{ color: supplier ? colors.text : colors.mutedText }}>
                        {supplier || 'Seleccione proveedor'}
                      </Text>
                      <Ionicons name="chevron-down" size={18} color={colors.mutedText} />
                    </TouchableOpacity>
                    <Text style={[styles.modalLabel, { color: colors.secondaryText }]}>Descripcion</Text>
                    <TextInput value={description} onChangeText={setDescription} multiline style={[styles.modalInput, styles.modalTextArea, { backgroundColor: colors.inputBackground, borderColor: colors.border, color: colors.text }]} />
                    <View style={styles.modalRow}>
                      <View style={styles.modalField}>
                        <Text style={[styles.modalLabel, { color: colors.secondaryText }]}>Stock</Text>
                        <TextInput value={stock} onChangeText={(value) => setStock(value.replace(/[^0-9]/g, ''))} keyboardType="numeric" style={[styles.modalInput, { backgroundColor: colors.inputBackground, borderColor: colors.border, color: colors.text }]} />
                      </View>
                      <View style={styles.modalField}>
                        <Text style={[styles.modalLabel, { color: colors.secondaryText }]}>Stock minimo</Text>
                        <TextInput value={minimum} onChangeText={(value) => setMinimum(value.replace(/[^0-9]/g, ''))} keyboardType="numeric" style={[styles.modalInput, { backgroundColor: colors.inputBackground, borderColor: colors.border, color: colors.text }]} />
                      </View>
                    </View>
                    <View style={styles.modalRow}>
                      <View style={styles.modalField}>
                        <Text style={[styles.modalLabel, { color: colors.secondaryText }]}>Precio compra</Text>
                        <TextInput value={purchasePrice} onChangeText={(value) => setPurchasePrice(value.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1'))} keyboardType="decimal-pad" style={[styles.modalInput, { backgroundColor: colors.inputBackground, borderColor: colors.border, color: colors.text }]} />
                      </View>
                      <View style={styles.modalField}>
                        <Text style={[styles.modalLabel, { color: colors.secondaryText }]}>Precio venta</Text>
                        <TextInput value={salePrice} onChangeText={(value) => setSalePrice(value.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1'))} keyboardType="decimal-pad" style={[styles.modalInput, { backgroundColor: colors.inputBackground, borderColor: colors.border, color: colors.text }]} />
                      </View>
                    </View>
                  </ScrollView>
                ) : (
                  <ScrollView style={styles.productModalBody} contentContainerStyle={styles.productModalBodyContent} showsVerticalScrollIndicator>
                    <Text style={[styles.detailName, { color: colors.text }]}>{selected.name}</Text>
                    <Text style={[styles.detailSku, { color: colors.mutedText }]}>{selected.sku}</Text>
                    <Text style={[styles.detailDescription, { color: colors.secondaryText }]}>
                      {selected.description || 'Sin descripcion'}
                    </Text>
                    <View style={styles.detailGrid}>
                      <View style={[styles.detailCell, { backgroundColor: colors.inputBackground }]}>
                        <Text style={[styles.detailLabel, { color: colors.mutedText }]}>Stock</Text>
                        {editingStock && isBodeguero ? (
                          <TextInput
                            value={stockAdjustment}
                            onChangeText={(value) => setStockAdjustment(value.replace(/[^0-9]/g, ''))}
                            keyboardType="number-pad"
                            accessibilityLabel="Nuevo stock"
                            style={[styles.modalInput, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text }]}
                          />
                        ) : (
                          <Text style={[styles.detailValue, { color: colors.text }]}>{selected.stock}</Text>
                        )}
                      </View>
                      <View style={[styles.detailCell, { backgroundColor: colors.inputBackground }]}>
                        <Text style={[styles.detailLabel, { color: colors.mutedText }]}>Stock minimo</Text>
                        <Text style={[styles.detailValue, { color: colors.text }]}>{selected.minimum}</Text>
                      </View>
                      <View style={[styles.detailCell, { backgroundColor: colors.inputBackground }]}>
                        <Text style={[styles.detailLabel, { color: colors.mutedText }]}>Compra</Text>
                        <Text style={[styles.detailValue, { color: colors.text }]}>${selected.purchasePrice.toFixed(2)}</Text>
                      </View>
                      <View style={[styles.detailCell, { backgroundColor: colors.inputBackground }]}>
                        <Text style={[styles.detailLabel, { color: colors.mutedText }]}>Venta</Text>
                        <Text style={[styles.detailValue, { color: colors.text }]}>${selected.price.toFixed(2)}</Text>
                      </View>
                      <View style={[styles.detailCell, { width: '100%', backgroundColor: colors.inputBackground }]}>
                        <Text style={[styles.detailLabel, { color: colors.mutedText }]}>Categoria</Text>
                        <Text style={[styles.detailValue, { color: colors.text }]}>{selected.category}</Text>
                      </View>
                      <View style={[styles.detailCell, { width: '100%', backgroundColor: colors.inputBackground }]}>
                        <Text style={[styles.detailLabel, { color: colors.mutedText }]}>Proveedor</Text>
                        <Text style={[styles.detailValue, { color: colors.text }]}>{selected.supplier}</Text>
                      </View>
                    </View>
                  </ScrollView>
                )}
                <View style={styles.productModalActions}>
                  {editing ? (
                    <TouchableOpacity style={[styles.modalEditButton, saving && { opacity: 0.65 }]} onPress={saveEdit} disabled={saving}>
                      <Text style={styles.modalEditText}>{saving ? 'Guardando...' : 'Guardar cambios'}</Text>
                    </TouchableOpacity>
                  ) : editingStock && isBodeguero ? (
                    <View style={styles.modalRow}>
                      <TouchableOpacity style={[styles.modalEditButton, styles.productActionHalf]} onPress={() => setEditingStock(false)}>
                        <Text style={styles.modalEditText}>Cancelar</Text>
                      </TouchableOpacity>
                      <TouchableOpacity style={[styles.modalEditButton, styles.productActionHalf, saving && { opacity: 0.65 }]} onPress={saveStockAdjustment} disabled={saving}>
                        <Text style={styles.modalEditText}>{saving ? 'Guardando...' : 'Guardar stock'}</Text>
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <>
                      {isBodeguero && (
                        <TouchableOpacity
                          style={styles.modalEditButton}
                          onPress={() => {
                            setStockAdjustment(String(selected.stock));
                            setEditingStock(true);
                          }}
                        >
                          <Ionicons name="swap-vertical-outline" size={20} color="#FFFFFF" />
                          <Text style={styles.modalEditText}>Editar stock</Text>
                        </TouchableOpacity>
                      )}
                      {isAdmin && (
                        <>
                          <TouchableOpacity style={styles.modalEditButton} onPress={startEditing}>
                            <Ionicons name="create-outline" size={20} color="#FFFFFF" />
                            <Text style={styles.modalEditText}>Editar producto</Text>
                          </TouchableOpacity>
                          <TouchableOpacity style={[styles.archiveButton, archiving && { opacity: 0.65 }]} onPress={confirmArchiveProduct} disabled={archiving}>
                            <Ionicons name="archive-outline" size={20} color="#B91C1C" />
                            <Text style={styles.archiveText}>{archiving ? 'Archivando...' : 'Archivar producto'}</Text>
                          </TouchableOpacity>
                        </>
                      )}
                    </>
                  )}
                </View>
              </>
            )}
          </View>
        </KeyboardAvoidingView>
      </Modal>
      <Modal
        visible={categoryPickerVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setCategoryPickerVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, {
            backgroundColor: colors.surface,
            borderTopWidth: 1,
            borderTopColor: colors.border,
          }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Seleccione categoria</Text>
            <ScrollView style={styles.pickerList} keyboardShouldPersistTaps="handled">
              {categories.map((item) => (
                <TouchableOpacity
                  key={item.id}
                  style={[styles.modalPickerOption, { borderBottomColor: colors.border }]}
                  onPress={() => {
                    setCategory(item.nombre);
                    setCategoryPickerVisible(false);
                  }}
                >
                  <Text style={[styles.modalPickerText, { color: colors.text }]}>{item.nombre}</Text>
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
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Seleccione proveedor</Text>
            <ScrollView style={styles.pickerList} keyboardShouldPersistTaps="handled">
              {suppliers.map((item) => (
                <TouchableOpacity
                  key={item.id}
                  style={[styles.modalPickerOption, { borderBottomColor: colors.border }]}
                  onPress={() => {
                    setSupplier(item.nombre);
                    setSupplierPickerVisible(false);
                  }}
                >
                  <Text style={[styles.modalPickerText, { color: colors.text }]}>{item.nombre}</Text>
                  {supplier === item.nombre && <Ionicons name="checkmark" size={20} color="#2563EB" />}
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
      <Modal
        visible={catalogVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setCatalogVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={[styles.modalCard, {
            backgroundColor: colors.surface,
            borderTopWidth: 1,
            borderTopColor: colors.border,
          }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>
                {catalogEditing
                  ? section === 'categories' ? 'Editar categoria' : 'Editar proveedor'
                  : catalogId
                    ? section === 'categories' ? 'Detalle de categoria' : 'Detalle de proveedor'
                    : section === 'categories' ? 'Nueva categoria' : 'Nuevo proveedor'}
              </Text>
              <TouchableOpacity onPress={() => setCatalogVisible(false)}>
                <Ionicons name="close" size={24} color={colors.mutedText} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.catalogModalBody} contentContainerStyle={styles.productModalBodyContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator>
              {catalogId && !catalogEditing ? (
                <>
                  <Text style={[styles.detailName, { color: colors.text }]}>{catalogName}</Text>
                  {section === 'categories' ? (
                    <Text style={[styles.detailDescription, { color: colors.secondaryText }]}>
                      {catalogDescription || 'Sin descripcion'}
                    </Text>
                  ) : (
                    <View style={styles.detailGrid}>
                      <View style={[styles.detailCell, { width: '100%', backgroundColor: colors.inputBackground }]}>
                        <Text style={[styles.detailLabel, { color: colors.mutedText }]}>Contacto</Text>
                        <Text style={[styles.detailValue, { color: colors.text }]}>{catalogContact || 'Sin contacto'}</Text>
                      </View>
                      <View style={[styles.detailCell, { width: '100%', backgroundColor: colors.inputBackground }]}>
                        <Text style={[styles.detailLabel, { color: colors.mutedText }]}>Telefono</Text>
                        <Text style={[styles.detailValue, { color: colors.text }]}>{catalogPhone || 'Sin telefono'}</Text>
                      </View>
                      <View style={[styles.detailCell, { width: '100%', backgroundColor: colors.inputBackground }]}>
                        <Text style={[styles.detailLabel, { color: colors.mutedText }]}>Correo</Text>
                        <Text style={[styles.detailValue, { color: colors.text }]}>{catalogEmail || 'Sin correo'}</Text>
                      </View>
                    </View>
                  )}
                  {isAdmin && (
                    <TouchableOpacity style={styles.modalEditButton} onPress={() => setCatalogEditing(true)}>
                      <Ionicons name="create-outline" size={20} color="#FFFFFF" />
                      <Text style={styles.modalEditText}>Editar</Text>
                    </TouchableOpacity>
                  )}
                </>
              ) : (
                <>
                  <Text style={[styles.modalLabel, { color: colors.secondaryText }]}>Nombre *</Text>
                  <TextInput
                    value={catalogName}
                    onChangeText={setCatalogName}
                    placeholder={section === 'categories' ? 'Nombre de categoria' : 'Nombre del proveedor'}
                    placeholderTextColor={colors.mutedText}
                    style={[styles.modalInput, { backgroundColor: colors.inputBackground, borderColor: colors.border, color: colors.text }]}
                  />
                  {section === 'categories' ? (
                    <>
                      <Text style={[styles.modalLabel, { color: colors.secondaryText }]}>Descripcion *</Text>
                      <TextInput
                        value={catalogDescription}
                        onChangeText={setCatalogDescription}
                        multiline
                        placeholder="Descripcion de la categoria"
                        placeholderTextColor={colors.mutedText}
                        style={[styles.modalInput, styles.modalTextArea, { backgroundColor: colors.inputBackground, borderColor: colors.border, color: colors.text }]}
                      />
                    </>
                  ) : (
                    <>
                      <Text style={[styles.modalLabel, { color: colors.secondaryText }]}>Contacto *</Text>
                      <TextInput
                        value={catalogContact}
                        onChangeText={setCatalogContact}
                        placeholder="Persona de contacto"
                        placeholderTextColor={colors.mutedText}
                        style={[styles.modalInput, { backgroundColor: colors.inputBackground, borderColor: colors.border, color: colors.text }]}
                      />
                      <Text style={[styles.modalLabel, { color: colors.secondaryText }]}>Telefono *</Text>
                      <TextInput
                        value={catalogPhone}
                        onChangeText={(value) => setCatalogPhone(value.replace(/[^0-9+\s()-]/g, ''))}
                        keyboardType="phone-pad"
                        placeholder="Telefono"
                        placeholderTextColor={colors.mutedText}
                        style={[styles.modalInput, { backgroundColor: colors.inputBackground, borderColor: colors.border, color: colors.text }]}
                      />
                      <Text style={[styles.modalLabel, { color: colors.secondaryText }]}>Correo *</Text>
                      <TextInput
                        value={catalogEmail}
                        onChangeText={setCatalogEmail}
                        keyboardType="email-address"
                        autoCapitalize="none"
                        placeholder="correo@proveedor.com"
                        placeholderTextColor={colors.mutedText}
                        style={[styles.modalInput, { backgroundColor: colors.inputBackground, borderColor: colors.border, color: colors.text }]}
                      />
                    </>
                  )}
                  <TouchableOpacity
                    style={[styles.modalEditButton, saving && { opacity: 0.65 }]}
                    onPress={saveCatalog}
                    disabled={saving}
                  >
                    <Text style={styles.modalEditText}>{saving ? 'Guardando...' : 'Guardar'}</Text>
                  </TouchableOpacity>
                </>
              )}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F8FAFC' },
  container: { flex: 1, paddingHorizontal: 20, paddingTop: 10 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  exportButton: { minHeight: 42, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: '#BFDBFE', backgroundColor: '#EFF6FF', flexDirection: 'row', alignItems: 'center', gap: 7 },
  exportButtonText: { color: '#2563EB', fontSize: 12, fontWeight: '800' },
  title: { color: '#0F172A', fontSize: 24, fontWeight: '900' },
  subtitle: { color: '#64748B', fontSize: 13, marginTop: 3 },
  headerButton: { width: 46, height: 46, borderRadius: 14, backgroundColor: '#2563EB', justifyContent: 'center', alignItems: 'center' },
  sectionTabs: { height: 44, borderRadius: 12, backgroundColor: '#E2E8F0', flexDirection: 'row', padding: 4, marginBottom: 14 },
  sectionTab: { flex: 1, borderRadius: 9, justifyContent: 'center', alignItems: 'center' },
  sectionTabActive: { backgroundColor: '#2563EB' },
  sectionTabText: { color: '#64748B', fontSize: 12, fontWeight: '800' },
  sectionTabTextActive: { color: '#FFFFFF' },
  searchRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  search: { flex: 1, height: 48, borderRadius: 12, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12 },
  searchInput: { flex: 1, height: '100%', marginLeft: 8, color: '#0F172A' },
  filterButton: { width: 48, height: 48, borderRadius: 12, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0', justifyContent: 'center', alignItems: 'center' },
  list: { paddingBottom: 20 },
  card: { minHeight: 104, borderRadius: 16, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#EEF2F7', flexDirection: 'row', alignItems: 'center', padding: 12, marginBottom: 10 },
  productIcon: { width: 56, height: 56, borderRadius: 14, justifyContent: 'center', alignItems: 'center' },
  info: { flex: 1, marginLeft: 12 },
  productName: { color: '#1E293B', fontSize: 14, fontWeight: '800' },
  sku: { color: '#94A3B8', fontSize: 11, marginTop: 4 },
  stockRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  statusDot: { width: 7, height: 7, borderRadius: 4, marginRight: 5 },
  stock: { fontSize: 11, fontWeight: '700' },
  amount: { alignItems: 'flex-end' },
  quantity: { color: '#0F172A', fontSize: 18, fontWeight: '900' },
  units: { color: '#94A3B8', fontSize: 10 },
  price: { color: '#2563EB', fontSize: 12, fontWeight: '800', marginTop: 7 },
  catalogCard: { minHeight: 78, borderRadius: 14, borderWidth: 1, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, marginBottom: 8 },
  catalogIcon: { width: 44, height: 44, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  catalogInfo: { flex: 1, marginHorizontal: 12 },
  catalogName: { fontSize: 14, fontWeight: '800' },
  catalogMeta: { fontSize: 11, marginTop: 4 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'flex-end' },
  modalCard: { maxHeight: '92%', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 24 },
  productModalCard: { flexShrink: 1, paddingBottom: 20 },
  productModalBody: { flexShrink: 1 },
  productModalBodyContent: { paddingBottom: 16 },
  productModalActions: { flexShrink: 0, paddingTop: 10 },
  productActionHalf: { flex: 1 },
  catalogModalBody: { flexShrink: 1 },
  filterSheet: { paddingBottom: 28 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  modalTitle: { fontSize: 20, fontWeight: '900' },
  modalLabel: { fontSize: 12, fontWeight: '700', marginTop: 10, marginBottom: 7 },
  modalInput: { height: 48, borderRadius: 12, borderWidth: 1, paddingHorizontal: 12 },
  modalCombo: { height: 48, borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  modalPickerOption: { height: 58, borderBottomWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  modalPickerText: { fontSize: 15, fontWeight: '700' },
  pickerList: { flexShrink: 1, maxHeight: '65%' },
  modalTextArea: { height: 82, paddingTop: 12, textAlignVertical: 'top' },
  modalRow: { flexDirection: 'row', gap: 10 },
  modalField: { flex: 1 },
  detailName: { fontSize: 22, fontWeight: '900' },
  detailSku: { fontSize: 12, marginTop: 4 },
  detailDescription: { fontSize: 13, lineHeight: 20, marginTop: 14 },
  detailGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 16 },
  detailCell: { width: '47%', minHeight: 72, borderRadius: 12, justifyContent: 'center', paddingHorizontal: 12 },
  detailLabel: { fontSize: 11 },
  detailValue: { fontSize: 18, fontWeight: '900', marginTop: 5 },
  empty: { paddingVertical: 28, textAlign: 'center', fontSize: 14 },
  modalEditButton: { height: 52, borderRadius: 12, backgroundColor: '#2563EB', flexDirection: 'row', gap: 8, justifyContent: 'center', alignItems: 'center', marginTop: 18 },
  modalEditText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  archiveButton: { height: 52, borderRadius: 12, backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', flexDirection: 'row', gap: 8, justifyContent: 'center', alignItems: 'center', marginTop: 10 },
  archiveText: { color: '#B91C1C', fontSize: 15, fontWeight: '800' },
});
