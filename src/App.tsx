import { useState, useEffect } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import Navbar from "./components/Navbar";
import { Footer } from "./components/Footer";

// Vistas
import { InicioView } from "./views/inicio/page";
import { ProductosView } from "./views/productos/page";
import { DetalleProductoView } from "./views/detalle-producto/page";
import { LoginView } from "./views/login/page";
import { RegistroView } from "./views/registro/page";
import { NosotrosView } from "./views/nosotros/page";
import { ContactoView } from "./views/contacto/page";
import { CartView, CartItem } from "./views/cart/page";
import { AdminDashboardView } from "./views/admin/DashboardView";

const isAdminRole = (role?: string | null) =>
  role === "ADMIN1" || role === "ADMIN2" || role === "ADMIN";

function AppContent() {
  const { role } = useAuth();
  const [filterText] = useState("");

  const [cartItems, setCartItems] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem("nika_cart");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem("nika_cart", JSON.stringify(cartItems));
    } catch (err) {
      console.warn("No se pudo guardar el carrito en localStorage:", err);
    }
  }, [cartItems]);

  const handleAddToCart = (prod: any) => {
    if (!prod || !prod.id) return;

    setCartItems((prev) => {
      const existing = prev.find((i) => i.id === prod.id);
      if (existing) {
        return prev.map((i) =>
          i.id === prod.id ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [
        ...prev,
        {
          id: prod.id,
          name: prod.name,
          price: prod.price,
          image: prod.image,
          quantity: 1,
        },
      ];
    });
    alert(`¡"${prod.name}" agregado al carrito!`);
  };

  const handleUpdateQuantity = (id: string, delta: number) => {
    setCartItems((prev) =>
      prev
        .map((i) =>
          i.id === id ? { ...i, quantity: Math.max(0, i.quantity + delta) } : i
        )
        .filter((i) => i.quantity > 0)
    );
  };

  const handleRemoveItem = (id: string) => {
    setCartItems((prev) => prev.filter((i) => i.id !== id));
  };

  const handleClearCart = () => {
    setCartItems([]);
  };

  const cartElement = (
    <CartView
      cartItems={cartItems}
      onUpdateQuantity={handleUpdateQuantity}
      onRemoveItem={handleRemoveItem}
      onClearCart={handleClearCart}
    />
  );

  return (
    <div className="d-flex flex-column min-vh-100 bg-light">
      <Navbar
        cartCount={cartItems.reduce((acc, item) => acc + item.quantity, 0)}
      />

      <main className="container my-4 flex-grow-1">
        <Routes>
          <Route path="/" element={<InicioView />} />
          <Route
            path="/productos"
            element={
              <ProductosView
                filterText={filterText}
                onAddToCart={handleAddToCart}
              />
            }
          />
          <Route
            path="/producto/:id"
            element={<DetalleProductoView onAddToCart={handleAddToCart} />}
          />
          <Route path="/carrito" element={cartElement} />
          <Route path="/cart" element={cartElement} />
          <Route path="/login" element={<LoginView />} />
          <Route path="/registro" element={<RegistroView />} />
          <Route path="/nosotros" element={<NosotrosView />} />
          <Route path="/contacto" element={<ContactoView />} />
          <Route
            path="/admin"
            element={
              isAdminRole(role) ? (
                <AdminDashboardView />
              ) : (
                <Navigate to="/" replace />
              )
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>

      <Footer />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppContent />
      </BrowserRouter>
    </AuthProvider>
  );
}