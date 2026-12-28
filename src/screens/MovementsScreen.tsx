import { Ionicons } from '@expo/vector-icons';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useNavigation } from '@react-navigation/native';
import { useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { MainTabParamList } from '../../App';
import { useInventory } from '../data/InventoryContext';
import { useAppTheme } from '../theme/ThemeContext';

const MOVEMENT_FILTERS = [
  { value: 'all', label: 'Todo el historial' },
  { value: 'today', label: 'Hoy' },
  { value: '7days', label: 'Últimos 7 días' },
  { value: '30days', label: 'Últimos 30 días' },
] as const;

type MovementDateFilter = (typeof MOVEMENT_FILTERS)[number]['value'];

export default function MovementsScreen() {
  const navigation = useNavigation<BottomTabNavigationProp<MainTabParamList, 'Movements'>>();
  const { colors } = useAppTheme();
  const { movements, products, loading, error } = useInventory();
  const [dateFilter, setDateFilter] = useState<MovementDateFilter>('all');
  const [filterVisible, setFilterVisible] = useState(false);
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const filteredMovements = movements.filter((movement) => {
    if (dateFilter === 'all') return true;

    const movementDate = new Date(movement.date);
    if (Number.isNaN(movementDate.getTime()) || movementDate > now) return false;
    if (dateFilter === 'today') return movementDate >= todayStart;

    const startDate = new Date(todayStart);
    startDate.setDate(startDate.getDate() - (dateFilter === '7days' ? 6 : 29));
    return movementDate >= startDate;
  });
  const entradas = filteredMovements
    .filter((movement) => movement.type === 'ENTRADA')
    .reduce((total, movement) => total + movement.quantity, 0);
  const salidas = filteredMovements
    .filter((movement) => movement.type === 'SALIDA')
    .reduce((total, movement) => total + movement.quantity, 0);
  const selectedFilterLabel =
    MOVEMENT_FILTERS.find((filter) => filter.value === dateFilter)?.label ?? 'Todo el historial';

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]} edges={['top']}>
      <View style={styles.container}>
        <View style={styles.header}>
          <View>
            <Text style={[styles.title, { color: colors.text }]}>Movimientos</Text>
            <Text style={[styles.subtitle, { color: colors.mutedText }]}>
              {dateFilter === 'all'
                ? 'Entradas y salidas recientes'
                : `Entradas y salidas · ${selectedFilterLabel}`}
            </Text>
          </View>
          <TouchableOpacity
            style={[styles.filter, { backgroundColor: colors.surface, borderColor: colors.border }]}
            onPress={() => setFilterVisible(true)}
            accessibilityRole="button"
            accessibilityLabel="Filtrar movimientos por fecha"
          >
            <Ionicons name="calendar-outline" size={20} color={colors.mutedText} />
          </TouchableOpacity>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.listContent}
        >
          <View style={[styles.summary, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.summaryItem}>
              <View style={[styles.summaryIcon, { backgroundColor: '#DCFCE7' }]}>
                <Ionicons name="arrow-down" size={20} color="#16A34A" />
              </View>
              <View>
                <Text style={[styles.summaryValue, { color: colors.text }]}>+{entradas}</Text>
                <Text style={[styles.summaryLabel, { color: colors.mutedText }]}>Entradas</Text>
              </View>
            </View>
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <View style={styles.summaryItem}>
              <View style={[styles.summaryIcon, { backgroundColor: '#FEE2E2' }]}>
                <Ionicons name="arrow-up" size={20} color="#DC2626" />
              </View>
              <View>
                <Text style={[styles.summaryValue, { color: colors.text }]}>-{salidas}</Text>
                <Text style={[styles.summaryLabel, { color: colors.mutedText }]}>Salidas</Text>
              </View>
            </View>
          </View>

          {loading && <Text style={{ color: colors.mutedText, marginBottom: 10 }}>Cargando movimientos...</Text>}
          {error && <Text style={{ color: '#DC2626', marginBottom: 10 }}>{error}</Text>}
          {!loading && !error && filteredMovements.length === 0 && (
            <Text style={[styles.empty, { color: colors.mutedText }]}>
              No hay movimientos en este periodo.
            </Text>
          )}

          {filteredMovements.map((movement) => {
            const positive = movement.type === 'ENTRADA';
            const productAvailable = products.some((product) => product.id === movement.productId);
            const date = new Date(movement.date).toLocaleString('es-MX', {
              dateStyle: 'short',
              timeStyle: 'short',
            });
            return (
              <TouchableOpacity
                key={movement.id}
                style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
                activeOpacity={0.75}
                disabled={!productAvailable}
                onPress={() => navigation.navigate('Inventory', { productId: movement.productId })}
                accessibilityRole="button"
                accessibilityLabel={`Ver producto ${movement.productName}`}
              >
                <View style={[styles.typeIcon, {
                  backgroundColor: positive ? '#DCFCE7' : movement.type === 'AJUSTE' ? '#FEF3C7' : '#FEE2E2',
                }]}>
                  <Ionicons
                    name={positive ? 'arrow-down' : movement.type === 'AJUSTE' ? 'create-outline' : 'arrow-up'}
                    size={21}
                    color={positive ? '#16A34A' : movement.type === 'AJUSTE' ? '#CA8A04' : '#DC2626'}
                  />
                </View>
                <View style={styles.info}>
                  <Text style={styles.type}>{movement.type}</Text>
                  <Text style={[styles.product, { color: colors.text }]}>{movement.productName}</Text>
                  <Text style={[styles.meta, { color: colors.mutedText }]}>
                    {movement.reason ?? 'Sin motivo'} - {date}
                  </Text>
                </View>
                <Text style={[styles.detail, {
                  color: positive ? '#16A34A' : movement.type === 'AJUSTE' ? '#CA8A04' : '#DC2626',
                }]}>
                  {positive ? '+' : movement.type === 'SALIDA' ? '-' : ''}{movement.quantity}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <Modal
          visible={filterVisible}
          transparent
          animationType="slide"
          onRequestClose={() => setFilterVisible(false)}
        >
          <View style={styles.filterBackdrop}>
            <View style={[styles.filterSheet, {
              backgroundColor: colors.surface,
              borderColor: colors.border,
            }]}>
              <View style={styles.filterHeader}>
                <Text style={[styles.filterTitle, { color: colors.text }]}>Filtrar por fecha</Text>
                <TouchableOpacity
                  onPress={() => setFilterVisible(false)}
                  accessibilityRole="button"
                  accessibilityLabel="Cerrar filtros"
                >
                  <Ionicons name="close" size={24} color={colors.mutedText} />
                </TouchableOpacity>
              </View>
              {MOVEMENT_FILTERS.map((filter) => (
                <TouchableOpacity
                  key={filter.value}
                  style={[styles.filterOption, { borderBottomColor: colors.border }]}
                  onPress={() => {
                    setDateFilter(filter.value);
                    setFilterVisible(false);
                  }}
                  accessibilityRole="button"
                >
                  <Text style={[styles.filterOptionText, { color: colors.text }]}>{filter.label}</Text>
                  {dateFilter === filter.value && <Ionicons name="checkmark" size={20} color="#2563EB" />}
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </Modal>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F8FAFC' },
  container: { flex: 1, paddingHorizontal: 20, paddingTop: 10 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 },
  title: { color: '#0F172A', fontSize: 24, fontWeight: '900' },
  subtitle: { color: '#64748B', fontSize: 13, marginTop: 3 },
  filter: { width: 44, height: 44, borderRadius: 12, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0', justifyContent: 'center', alignItems: 'center' },
  listContent: { paddingBottom: 20 },
  summary: { height: 92, borderRadius: 16, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#EEF2F7', flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  summaryItem: { flex: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10 },
  summaryIcon: { width: 42, height: 42, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  summaryValue: { color: '#0F172A', fontSize: 18, fontWeight: '900' },
  summaryLabel: { color: '#94A3B8', fontSize: 11, marginTop: 2 },
  divider: { width: 1, height: 48, backgroundColor: '#E2E8F0' },
  card: { minHeight: 88, borderRadius: 14, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#EEF2F7', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 12, marginBottom: 8 },
  typeIcon: { width: 44, height: 44, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  info: { flex: 1, marginHorizontal: 12 },
  type: { color: '#2563EB', fontSize: 10, fontWeight: '800', textTransform: 'uppercase' },
  product: { color: '#1E293B', fontSize: 13, fontWeight: '800', marginTop: 3 },
  meta: { color: '#94A3B8', fontSize: 10, marginTop: 4 },
  detail: { fontSize: 12, fontWeight: '900' },
  empty: { paddingVertical: 28, textAlign: 'center', fontSize: 14 },
  filterBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(15, 23, 42, 0.5)' },
  filterSheet: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 28, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1 },
  filterHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  filterTitle: { fontSize: 18, fontWeight: '800' },
  filterOption: { minHeight: 52, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  filterOptionText: { fontSize: 15, fontWeight: '600' },
});
