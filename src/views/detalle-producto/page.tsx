import React, { useEffect, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { deleteDoc, doc, onSnapshot, updateDoc } from "firebase/firestore";
import { db } from "../../firebase/config";
import { useAuth } from "../../context/AuthContext";
import { Product } from "../productos/page";

interface DetalleProps {
  product?: Product | null;
  onVolver?: () => void;
  onAddToCart: (prod: Product) => void;
}

const FALLBACK_IMAGE = "/img/default.jpg";

const formatPrice = (price: string | number): string => {
  if (typeof price === "number") {
    return `$${price.toLocaleString("es-CL")}`;
  }
  const num = parseInt(String(price).replace(/\D/g, ""), 10) || 0;
  return `$${num.toLocaleString("es-CL")}`;
};

export const DetalleProductoView: React.FC<DetalleProps> = ({
  product: initialProduct,
  onVolver,
  onAddToCart,
}) => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { role } = useAuth();

  const stateProduct =
    (location.state as { product?: Product } | null)?.product ?? null;
  const [product, setProduct] = useState<Product | null>(
    initialProduct ?? stateProduct
  );
  const [loading, setLoading] = useState<boolean>(
    Boolean(id && !initialProduct && !stateProduct)
  );
  const [errorMsg, setErrorMsg] = useState<string>("");

  const puedeGestionar =
    (role as string) === "ADMIN1" ||
    (role as string) === "ADMIN2" ||
    (role as string) === "ADMIN" ||
    (role as string) === "VENDEDOR";

  useEffect(() => {
    if (!id) {
      setLoading(false);
      return;
    }

    const docRef = doc(db, "productos", id);
    const unsubscribe = onSnapshot(
      docRef,
      (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data();
          const stockQty =
            typeof data.stockQuantity === "number"
              ? data.stockQuantity
              : data.stocked
              ? 5
              : 0;

          setProduct({
            id: docSnap.id,
            name: data.name ?? "Producto sin nombre",
            category: data.category ?? "General",
            price: data.price ?? 0,
            stocked:
              typeof data.stocked === "boolean" ? data.stocked : stockQty > 0,
            stockQuantity: stockQty,
            description: data.description ?? "",
            image: data.image || FALLBACK_IMAGE,
          });
          setErrorMsg("");
        } else {
          setProduct(null);
          setErrorMsg("El producto no existe o fue eliminado.");
        }
        setLoading(false);
      },
      (err) => {
        console.error("Error al obtener detalle del producto:", err);
        setErrorMsg("No se pudo cargar el detalle del producto.");
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [id]);

  const handleVolver = () => {
    if (onVolver) {
      onVolver();
    } else {
      navigate("/productos");
    }
  };

  const handleUpdateStockQuantity = async (
    prodId: string,
    newStock: number
  ) => {
    const safeStock = Math.max(0, isNaN(newStock) ? 0 : newStock);
    try {
      await updateDoc(doc(db, "productos", prodId), {
        stockQuantity: safeStock,
        stocked: safeStock > 0,
      });
    } catch (err) {
      console.error("Error al actualizar stock:", err);
      setErrorMsg("No se pudo actualizar el stock del producto.");
    }
  };

  const handleDeleteProduct = async (prodId: string) => {
    if (!window.confirm("¿Seguro que deseas eliminar este producto?")) return;
    try {
      await deleteDoc(doc(db, "productos", prodId));
      handleVolver();
    } catch (err) {
      console.error("Error al eliminar producto:", err);
      setErrorMsg("No se pudo eliminar el producto.");
    }
  };

  if (loading) {
    return (
      <div className="text-center py-5">
        <div className="spinner-border text-danger" role="status">
          <span className="visually-hidden">Cargando producto...</span>
        </div>
        <p className="text-muted mt-2 mb-0">
          Cargando detalle desde Firestore...
        </p>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="text-center py-5">
        <h4>{errorMsg || "No se ha seleccionado ningún producto."}</h4>
        <button className="btn btn-dark mt-3" onClick={handleVolver}>
          Volver a Productos
        </button>
      </div>
    );
  }

  const cantidadStock = product.stockQuantity ?? (product.stocked ? 5 : 0);

  return (
    <div className="row justify-content-center py-3">
      <div className="col-md-9">
        <button
          className="btn btn-outline-secondary btn-sm mb-3"
          onClick={handleVolver}
        >
          ← Volver atrás
        </button>

        {errorMsg && (
          <div className="alert alert-danger" role="alert">
            {errorMsg}
          </div>
        )}

        <div className="card shadow-sm border-0 p-4 bg-white">
          <div className="row g-4 align-items-center">
            <div className="col-md-5 text-center">
              <img
                src={product.image || FALLBACK_IMAGE}
                alt={product.name}
                className="img-fluid p-2"
                style={{ maxHeight: "300px", objectFit: "contain" }}
                onError={(e) => {
                  const imgEl = e.currentTarget;
                  if (imgEl.src !== window.location.origin + FALLBACK_IMAGE) {
                    imgEl.src = FALLBACK_IMAGE;
                  }
                }}
              />
            </div>
            <div className="col-md-7">
              <span className="badge bg-secondary mb-2">
                {product.category}
              </span>
              <h2 className="fw-bold text-dark">{product.name}</h2>
              <p className="text-danger fw-bold fs-3 mb-3">
                {formatPrice(product.price)}
              </p>

              <p className="text-muted">
                {product.description ||
                  "Componente de alto rendimiento seleccionado para el catálogo de Nika Gamer Store."}
              </p>

              <div className="mb-4">
                <span
                  className={
                    cantidadStock > 0
                      ? "text-success fw-bold"
                      : "text-danger fw-bold"
                  }
                >
                  {cantidadStock > 0
                    ? `✓ Stock disponible: ${cantidadStock} unidades`
                    : "✕ Producto agotado"}
                </span>
              </div>

              {puedeGestionar ? (
                <div className="card bg-light p-3 border">
                  <h6 className="fw-bold text-dark mb-2">
                    ⚙️ Panel de Gestión Rápida ({role})
                  </h6>
                  <div
                    className="input-group input-group-sm mb-3"
                    style={{ maxWidth: "240px" }}
                  >
                    <span className="input-group-text">Modificar Stock:</span>
                    <input
                      type="number"
                      min="0"
                      className="form-control text-center fw-bold"
                      value={cantidadStock}
                      onChange={(e) =>
                        handleUpdateStockQuantity(
                          product.id,
                          parseInt(e.target.value, 10) || 0
                        )
                      }
                    />
                  </div>
                  <button
                    className="btn btn-outline-danger btn-sm fw-bold"
                    style={{ maxWidth: "280px" }}
                    onClick={() => handleDeleteProduct(product.id)}
                  >
                    🗑️ Eliminar Producto del Catálogo
                  </button>
                </div>
              ) : (
                <button
                  className="btn btn-danger fw-bold px-4 py-2"
                  disabled={cantidadStock <= 0}
                  onClick={() => onAddToCart(product)}
                >
                  🛒 Agregar al Carrito
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DetalleProductoView;