import { createContext, PropsWithChildren, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { supabase } from '../lib/supabase';
import { Category, Movement, Product, Supplier } from './inventory';
import { useAuthProfile } from './AuthContext';

type NewProduct = {
  name: string;
  sku: string;
  category: string;
  supplier: string;
  description: string;
  stock: number;
  minimum: number;
  purchasePrice: number;
  salePrice: number;
};

export type ProductEdit = {
  id: string;
  name: string;
  sku: string;
  category: string;
  supplier: string;
  description: string;
  stock: number;
  minimum: number;
  purchasePrice: number;
  salePrice: number;
};

type InventoryContextValue = {
  products: Product[];
  movements: Movement[];
  categories: Category[];
  suppliers: Supplier[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  createProduct: (product: NewProduct) => Promise<void>;
  updateProduct: (product: ProductEdit) => Promise<void>;
  archiveProduct: (id: string) => Promise<void>;
  setProductStock: (id: string, stock: number, reason: string) => Promise<void>;
  createCategory: (nombre: string, descripcion: string) => Promise<void>;
  updateCategory: (id: string, nombre: string, descripcion: string) => Promise<void>;
  createSupplier: (nombre: string, contacto: string, telefono: string, email: string) => Promise<void>;
  updateSupplier: (id: string, nombre: string, contacto: string, telefono: string, email: string) => Promise<void>;
};

const InventoryContext = createContext<InventoryContextValue | null>(null);

const productColor = (index: number) =>
  ['#DBEAFE', '#DCFCE7', '#FEF3C7', '#FCE7F3', '#FEE2E2'][index % 5];

async function notifyLowStock(productId: string) {
  try {
    const { error } = await supabase.functions.invoke('notify-low-stock', {
      body: { product_id: productId },
    });
    if (error) console.warn('No se pudo enviar la alerta de stock bajo:', error.message);
  } catch (error) {
    console.warn('No se pudo enviar la alerta de stock bajo:', error);
  }
}

export function InventoryProvider({ children }: PropsWithChildren) {
  const { profile } = useAuthProfile();
  const [products, setProducts] = useState<Product[]>([]);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);

    const [productResult, movementResult, categoryResult, supplierResult] = await Promise.all([
      supabase
        .from('productos')
        .select('id, sku, nombre, descripcion, precio_compra, precio_venta, stock_actual, stock_minimo, categoria_id, proveedor_id, categorias(nombre), proveedores(nombre, contacto, telefono, email)')
        .eq('activo', true)
        .order('nombre'),
      supabase
        .from('movimientos')
        .select('id, producto_id, tipo_movimiento, cantidad, motivo, fecha, productos(nombre)')
        .order('fecha', { ascending: false })
        .limit(100),
      supabase.from('categorias').select('id, nombre, descripcion').order('nombre'),
      supabase
        .from('proveedores')
        .select('id, nombre, contacto, telefono, email')
        .order('nombre'),
    ]);

    if (productResult.error || movementResult.error || categoryResult.error || supplierResult.error) {
      const message =
        productResult.error?.message ??
        movementResult.error?.message ??
        categoryResult.error?.message ??
        supplierResult.error?.message ??
        'No se pudieron cargar los datos.';
      setError(message);
      setLoading(false);
      return;
    }

    setProducts(
      (productResult.data ?? []).map((row, index) => {
        const categoryRelation = Array.isArray(row.categorias)
          ? row.categorias[0]
          : row.categorias;
        const supplierRelation = Array.isArray(row.proveedores)
          ? row.proveedores[0]
          : row.proveedores;
        const categoryName =
          typeof categoryRelation === 'object' && categoryRelation
            ? categoryRelation.nombre
            : undefined;
        const supplierName =
          typeof supplierRelation === 'object' && supplierRelation
            ? supplierRelation.nombre
            : undefined;

        return {
          id: row.id,
          name: row.nombre,
          sku: row.sku,
          description: row.descripcion,
          category: categoryName ?? 'Sin categoria',
          categoryId: row.categoria_id ?? null,
          supplier: supplierName ?? 'Sin proveedor',
          supplierId: row.proveedor_id ?? null,
          stock: row.stock_actual,
          minimum: row.stock_minimo,
          purchasePrice: Number(row.precio_compra),
          price: Number(row.precio_venta),
          color: productColor(index),
        };
      }),
    );
    setMovements(
      (movementResult.data ?? []).map((row) => {
        const productRelation = Array.isArray(row.productos)
          ? row.productos[0]
          : row.productos;
        const productName =
          typeof productRelation === 'object' && productRelation
            ? productRelation.nombre
            : undefined;

        return {
          id: row.id,
          productId: row.producto_id,
          type: row.tipo_movimiento,
          quantity: row.cantidad,
          reason: row.motivo,
          date: row.fecha,
          productName: productName ?? 'Producto',
        };
      }),
    );
    setCategories(categoryResult.data ?? []);
    setSuppliers(supplierResult.data ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    refresh();

    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });

    return () => subscription.remove();
  }, [refresh, profile?.id]);

  const createProduct = useCallback(async (product: NewProduct) => {
    const created = await supabase.rpc('crear_producto_admin', {
      p_nombre: product.name,
      p_sku: product.sku,
      p_categoria: product.category || null,
      p_proveedor: product.supplier || null,
      p_descripcion: product.description || null,
      p_stock: product.stock,
      p_stock_minimo: product.minimum,
      p_precio_compra: product.purchasePrice,
      p_precio_venta: product.salePrice,
    });

    if (created.error) throw new Error(created.error.message);
    if (typeof created.data === 'string') await notifyLowStock(created.data);

    await refresh();
  }, [refresh]);

  const updateProduct = useCallback(async (product: ProductEdit) => {
    const category = categories.find(
      (item) => item.nombre.toLowerCase() === product.category.trim().toLowerCase(),
    );
    const supplier = suppliers.find(
      (item) => item.nombre.toLowerCase() === product.supplier.trim().toLowerCase(),
    );

    if (!category) throw new Error('Selecciona una categoria registrada.');
    if (!supplier) throw new Error('Selecciona un proveedor registrado.');

    const updated = await supabase.rpc('editar_producto_admin', {
      p_id: product.id,
      p_nombre: product.name.trim(),
      p_sku: product.sku.trim().toUpperCase(),
      p_categoria: category.nombre,
      p_descripcion: product.description.trim() || null,
      p_proveedor: supplier.nombre,
      p_stock: product.stock,
      p_stock_minimo: product.minimum,
      p_precio_compra: product.purchasePrice,
      p_precio_venta: product.salePrice,
    });

    if (updated.error) throw new Error(updated.error.message);
    await notifyLowStock(product.id);

    await refresh();
  }, [categories, suppliers, refresh]);

  const archiveProduct = useCallback(async (id: string) => {
    const archived = await supabase
      .from('productos')
      .update({ activo: false, actualizado_en: new Date().toISOString() })
      .eq('id', id)
      .eq('activo', true)
      .select('id')
      .maybeSingle();

    if (archived.error) throw new Error(archived.error.message);
    if (!archived.data) throw new Error('Producto no encontrado o ya archivado.');

    await refresh();
  }, [refresh]);

  const setProductStock = useCallback(async (id: string, stock: number, reason: string) => {
    const { error: adjustmentError } = await supabase.rpc('establecer_stock_bodeguero', {
      p_producto_id: id,
      p_stock: stock,
      p_motivo: reason || null,
    });
    if (adjustmentError) throw new Error(adjustmentError.message);
    await notifyLowStock(id);
    await refresh();
  }, [refresh]);

  const createCategory = useCallback(async (nombre: string, descripcion: string) => {
    const created = await supabase
      .from('categorias')
      .insert({ nombre: nombre.trim(), descripcion: descripcion.trim() || null });
    if (created.error) throw new Error(created.error.message);
    await refresh();
  }, [refresh]);

  const updateCategory = useCallback(async (id: string, nombre: string, descripcion: string) => {
    const updated = await supabase
      .from('categorias')
      .update({ nombre: nombre.trim(), descripcion: descripcion.trim() || null })
      .eq('id', id);
    if (updated.error) throw new Error(updated.error.message);
    await refresh();
  }, [refresh]);

  const createSupplier = useCallback(async (
    nombre: string,
    contacto: string,
    telefono: string,
    email: string,
  ) => {
    const created = await supabase
      .from('proveedores')
      .insert({
        nombre: nombre.trim(),
        contacto: contacto.trim() || null,
        telefono: telefono.trim() || null,
        email: email.trim() || null,
      });
    if (created.error) throw new Error(created.error.message);
    await refresh();
  }, [refresh]);

  const updateSupplier = useCallback(async (
    id: string,
    nombre: string,
    contacto: string,
    telefono: string,
    email: string,
  ) => {
    const updated = await supabase
      .from('proveedores')
      .update({
        nombre: nombre.trim(),
        contacto: contacto.trim() || null,
        telefono: telefono.trim() || null,
        email: email.trim() || null,
      })
      .eq('id', id);
    if (updated.error) throw new Error(updated.error.message);
    await refresh();
  }, [refresh]);

  const value = useMemo(
    () => ({
      products,
      movements,
      categories,
      suppliers,
      loading,
      error,
      refresh,
      createProduct,
      updateProduct,
      archiveProduct,
      setProductStock,
      createCategory,
      updateCategory,
      createSupplier,
      updateSupplier,
    }),
    [
      products,
      movements,
      categories,
      suppliers,
      loading,
      error,
      refresh,
      createProduct,
      updateProduct,
      archiveProduct,
      setProductStock,
      createCategory,
      updateCategory,
      createSupplier,
      updateSupplier,
    ],
  );

  return <InventoryContext.Provider value={value}>{children}</InventoryContext.Provider>;
}

export function useInventory() {
  const context = useContext(InventoryContext);
  if (!context) throw new Error('useInventory must be used inside InventoryProvider');
  return context;
}
