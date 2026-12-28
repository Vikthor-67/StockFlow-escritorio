export type Product = {
  id: string;
  name: string;
  sku: string;
  description: string | null;
  category: string;
  categoryId: string | null;
  supplier: string;
  supplierId: string | null;
  stock: number;
  minimum: number;
  purchasePrice: number;
  price: number;
  color: string;
};

export type Category = {
  id: string;
  nombre: string;
  descripcion: string | null;
};

export type Supplier = {
  id: string;
  nombre: string;
  contacto: string | null;
  telefono: string | null;
  email: string | null;
};

export type Movement = {
  id: string;
  productId: string;
  type: "ENTRADA" | "SALIDA" | "AJUSTE";
  quantity: number;
  reason: string | null;
  date: string;
  productName: string;
};
