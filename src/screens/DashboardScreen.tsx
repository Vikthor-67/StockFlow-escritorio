import { Ionicons } from '@expo/vector-icons';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { CompositeNavigationProp, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { MainTabParamList, RootStackParamList } from '../../App';
import { useAppTheme } from '../theme/ThemeContext';
import { useInventory } from '../data/InventoryContext';
import { useAuthProfile } from '../data/AuthContext';

export default function DashboardScreen() {
  const navigation = useNavigation<CompositeNavigationProp<
    BottomTabNavigationProp<MainTabParamList, 'Dashboard'>,
    NativeStackNavigationProp<RootStackParamList>
  >>();
  const { colors } = useAppTheme();
  const { isAdmin, profile } = useAuthProfile();
  const { products, loading, error } = useInventory();
  const lowStock = products.filter((product) => product.stock <= product.minimum);
  const inventoryValue = products.reduce(
    (total, product) => total + product.stock * product.price,
    0,
  );
  const displayName = profile?.nombre_completo?.trim() || 'Usuario';
  const initials = displayName.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]} edges={['top']}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.container}>
        {loading && <ActivityIndicator size="small" color="#2563EB" style={{ marginBottom: 12 }} />}
        {error && <Text style={{ color: '#DC2626', marginBottom: 12 }}>{error}</Text>}
        <View style={styles.header}>
          <View>
            <Text style={[styles.greeting, { color: colors.text }]}>Hola, {displayName.split(/\s+/)[0]}</Text>
            <Text style={[styles.date, { color: colors.mutedText }]}>Resumen de hoy</Text>
          </View>
          <TouchableOpacity
            style={styles.avatar}
            onPress={() => navigation.navigate('Profile')}
            accessibilityRole="button"
            accessibilityLabel="Abrir perfil"
          >
            <Text style={styles.avatarText}>{initials || 'US'}</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.hero}>
          <View>
            <Text style={styles.heroLabel}>Valor del inventario</Text>
            <Text style={styles.heroValue}>${inventoryValue.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</Text>
            <Text style={styles.heroSupportingText}>Según precio de venta actual</Text>
          </View>
          <View style={styles.heroIcon}>
            <Ionicons name="bar-chart" size={30} color="#FFFFFF" />
          </View>
        </View>

        <View style={styles.statsRow}>
          <View style={[styles.statCard, { backgroundColor: colors.surface }]}>
            <View style={[styles.statIcon, { backgroundColor: '#DBEAFE' }]}>
              <Ionicons name="cube" size={20} color="#2563EB" />
            </View>
            <Text style={[styles.statValue, { color: colors.text }]}>{products.length}</Text>
            <Text style={[styles.statLabel, { color: colors.mutedText }]}>Productos</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: colors.surface }]}>
            <View style={[styles.statIcon, { backgroundColor: '#FFEDD5' }]}>
              <Ionicons name="warning" size={20} color="#EA580C" />
            </View>
            <Text style={[styles.statValue, { color: colors.text }]}>{lowStock.length}</Text>
            <Text style={[styles.statLabel, { color: colors.mutedText }]}>Stock bajo</Text>
          </View>
        </View>

        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Stock bajo</Text>
          <TouchableOpacity onPress={() => navigation.navigate('Inventory')}>
            <Text style={styles.link}>Ver todo</Text>
          </TouchableOpacity>
        </View>

        {lowStock.map((product) => (
          <TouchableOpacity
            key={product.id}
            style={[styles.productRow, { backgroundColor: colors.surface, borderColor: colors.border }]}
            activeOpacity={0.75}
            onPress={() => navigation.navigate('Inventory', { productId: product.id })}
          >
            <View style={[styles.productIcon, { backgroundColor: product.color }]}>
              <Ionicons name="cube-outline" size={22} color="#64748B" />
            </View>
            <View style={styles.productInfo}>
              <Text style={[styles.productName, { color: colors.text }]}>{product.name}</Text>
              <Text style={[styles.productSku, { color: colors.mutedText }]}>{product.sku}</Text>
            </View>
            <View style={styles.stockBadge}>
              <Text style={styles.stockText}>{product.stock} uds</Text>
            </View>
          </TouchableOpacity>
        ))}

        {isAdmin && (
          <TouchableOpacity style={styles.addButton} onPress={() => navigation.navigate('AddProduct')}>
            <Ionicons name="add" size={22} color="#FFFFFF" />
            <Text style={styles.addButtonText}>Agregar producto</Text>
          </TouchableOpacity>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F8FAFC' },
  container: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 24 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  greeting: { fontSize: 22, fontWeight: '800', color: '#0F172A' },
  date: { color: '#64748B', fontSize: 13, marginTop: 3 },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#DBEAFE', justifyContent: 'center', alignItems: 'center' },
  avatarText: { color: '#2563EB', fontWeight: '800' },
  hero: { height: 150, borderRadius: 20, backgroundColor: '#2563EB', padding: 22, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  heroLabel: { color: '#BFDBFE', fontSize: 13, fontWeight: '600' },
  heroValue: { color: '#FFFFFF', fontSize: 30, fontWeight: '900', marginTop: 7 },
  heroSupportingText: { color: '#DBEAFE', fontSize: 12, fontWeight: '600', marginTop: 10 },
  heroIcon: { width: 58, height: 58, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.15)', justifyContent: 'center', alignItems: 'center' },
  statsRow: { flexDirection: 'row', gap: 12, marginBottom: 24 },
  statCard: { flex: 1, height: 130, borderRadius: 16, padding: 14 },
  statIcon: { width: 38, height: 38, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  statValue: { fontSize: 24, color: '#0F172A', fontWeight: '900', marginTop: 12 },
  statLabel: { color: '#64748B', fontSize: 12, marginTop: 2 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  sectionTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
  link: { color: '#2563EB', fontSize: 13, fontWeight: '700' },
  productRow: { height: 72, borderRadius: 14, backgroundColor: '#FFFFFF', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, marginBottom: 8, borderWidth: 1, borderColor: '#EEF2F7' },
  productIcon: { width: 46, height: 46, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  productInfo: { flex: 1, marginLeft: 12 },
  productName: { color: '#1E293B', fontWeight: '700', fontSize: 14 },
  productSku: { color: '#94A3B8', fontSize: 12, marginTop: 3 },
  stockBadge: { backgroundColor: '#FEF2F2', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 6 },
  stockText: { color: '#DC2626', fontSize: 12, fontWeight: '800' },
  addButton: { height: 52, borderRadius: 12, backgroundColor: '#2563EB', flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, marginTop: 14 },
  addButtonText: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
});
