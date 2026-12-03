import React, { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  updateDoc,
} from "firebase/firestore";
import { db } from "../../firebase/config";
import { useAuth } from "../../context/AuthContext";

export interface Product {
  id: string;
  category: string;
  price: string | number;
  originalPrice?: number;
  stocked: boolean;
  stockQuantity?: number;
  name: string;
  description?: string;
  image?: string;
}

interface ProductosProps {
  filterText?: string;
  onAddToCart: (prod: Product) => void;
}

const FALLBACK_IMAGE = "/img/default.jpg";

const parsePriceNumber = (price: string | number): number => {
  if (typeof price === "number") return price;
  return parseInt(String(price).replace(/\D/g, ""), 10) || 0;
};

const formatPrice = (price: string | number): string => {
  const num = parsePriceNumber(price);
  return `$${num.toLocaleString("es-CL")}`;
};

const normalizeText = (value: string): string =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

const matchesCategoryFilter = (
  productCategory: string,
  selectedCategory: string
): boolean => {
  if (!selectedCategory.trim()) return true;

  const prodCat = normalizeText(productCategory || "");
  const targetCat = normalizeText(selectedCategory);

  if (!prodCat) return false;

  // Teclados separados de periféricos y mouse
  if (targetCat.includes("teclad")) {
    return (
      prodCat.includes("teclad") ||
      prodCat.includes("keycap") ||
      prodCat.includes("switch")
    );
  }

  // Mouse separados de periféricos y teclados
  if (targetCat.includes("mouse") || targetCat.includes("raton")) {
    return (
      prodCat.includes("mouse") ||
      prodCat.includes("raton") ||
      prodCat.includes("mousepad")
    );
  }

  // Periféricos enfocada en audífonos / audio / headsets (sin incluir teclados ni mouse)
  if (targetCat.includes("perifer") || targetCat.includes("audio") || targetCat.includes("audif")) {
    const esTecladoOMouse =
      prodCat.includes("teclad") ||
      prodCat.includes("mouse") ||
      prodCat.includes("raton");
    if (esTecladoOMouse) return false;

    return (
      prodCat.includes("perifer") ||
      prodCat.includes("audif") ||
      prodCat.includes("audio") ||
      prodCat.includes("headset") ||
      prodCat.includes("micro") ||
      prodCat.includes("parlant")
    );
  }

  if (
    prodCat === targetCat ||
    prodCat.includes(targetCat) ||
    targetCat.includes(prodCat)
  ) {
    return true;
  }

  // Tarjetas de video / GPU
  if (
    targetCat.includes("tarjeta") ||
    targetCat.includes("video") ||
    targetCat === "gpu"
  ) {
    return (
      prodCat.includes("gpu") ||
      prodCat.includes("grafic") ||
      prodCat.includes("video") ||
      prodCat.includes("rtx") ||
      prodCat.includes("rx")
    );
  }

  // Monitores
  if (targetCat.includes("monitor")) {
    return (
      prodCat.includes("monitor") ||
      prodCat.includes("pantalla") ||
      prodCat.includes("display")
    );
  }

  // Gabinetes
  if (targetCat.includes("gabinet") || targetCat.includes("case")) {
    return (
      prodCat.includes("gabinet") ||
      prodCat.includes("case") ||
      prodCat.includes("torre")
    );
  }

  // Refrigeración
  if (targetCat.includes("refriger")) {
    return (
      prodCat.includes("refriger") ||
      prodCat.includes("cooler") ||
      prodCat.includes("liquida") ||
      prodCat.includes("ventil") ||
      prodCat.includes("aio")
    );
  }

  // Almacenamiento
  if (targetCat.includes("almacen") || targetCat.includes("ssd")) {
    return (
      prodCat.includes("almacen") ||
      prodCat.includes("ssd") ||
      prodCat.includes("hdd") ||
      prodCat.includes("nvme") ||
      prodCat.includes("disco") ||
      prodCat.includes("m.2")
    );
  }

  return false;
};

export const ProductosView: React.FC<ProductosProps> = ({
  filterText = "",
  onAddToCart,
}) => {
  const { role } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const categoriaParam = searchParams.get("categoria") || "";
  const soloOfertas = searchParams.get("ofertas") === "1";

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [inStockOnly, setInStockOnly] = useState<boolean>(false);
  const [localSearch, setLocalSearch] = useState<string>("");

  const puedeGestionar =
    (role as string) === "ADMIN1" ||
    (role as string) === "ADMIN2" ||
    (role as string) === "ADMIN" ||
    (role as string) === "VENDEDOR";

  useEffect(() => {
    const productosRef = collection(db, "productos");
    const unsubscribe = onSnapshot(
      productosRef,
      (snapshot) => {
        const items: Product[] = snapshot.docs.map((docSnap) => {
          const data = docSnap.data();
          const stockQty =
            typeof data.stockQuantity === "number"
              ? data.stockQuantity
              : data.stocked
              ? 5
              : 0;

          const imgs = Array.isArray(data.images)
            ? (data.images as string[])
            : data.image
            ? [String(data.image)]
            : [FALLBACK_IMAGE];

          return {
            id: docSnap.id,
            name: data.name ?? "Producto sin nombre",
            category: data.category ?? "General",
            price: parsePriceNumber(data.price ?? 0),
            originalPrice:
              typeof data.originalPrice === "number"
                ? data.originalPrice
                : undefined,
            stocked:
              typeof data.stocked === "boolean" ? data.stocked : stockQty > 0,
            stockQuantity: stockQty,
            description: data.description ?? "",
            image: imgs[0] || FALLBACK_IMAGE,
          };
        });

        setProducts(items);
        setLoading(false);
        setErrorMsg("");
      },
      (err) => {
        console.error("Error al leer productos desde Firestore:", err);
        setErrorMsg(
          "No se pudieron cargar los productos desde la base de datos."
        );
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, []);

  const handleSelectProduct = (prod: Product) => {
    navigate(`/producto/${prod.id}`, { state: { product: prod } });
  };

  const handleUpdateStockQuantity = async (id: string, newStock: number) => {
    const safeStock = Math.max(0, isNaN(newStock) ? 0 : newStock);
    try {
      await updateDoc(doc(db, "productos", id), {
        stockQuantity: safeStock,
        stocked: safeStock > 0,
      });
    } catch (err) {
      console.error("Error al actualizar stock:", err);
      setErrorMsg("No se pudo actualizar el stock del producto.");
    }
  };

  const handleDeleteProduct = async (id: string) => {
    try {
      await deleteDoc(doc(db, "productos", id));
    } catch (err) {
      console.error("Error al eliminar producto:", err);
      setErrorMsg("No se pudo eliminar el producto.");
    }
  };

  const handleClearUrlFilter = () => {
    const next = new URLSearchParams(searchParams);
    next.delete("categoria");
    next.delete("ofertas");
    setSearchParams(next);
  };

  const textoFiltro = normalizeText(localSearch || filterText);

  const filteredProducts = products.filter((p) => {
    const cantidadStock = p.stockQuantity ?? (p.stocked ? 5 : 0);
    const numPrice = parsePriceNumber(p.price);

    const matchesText =
      !textoFiltro ||
      normalizeText(p.name).includes(textoFiltro) ||
      normalizeText(p.category).includes(textoFiltro) ||
      normalizeText(p.description || "").includes(textoFiltro);

    const matchesCat = matchesCategoryFilter(p.category, categoriaParam);

    const matchesOffer = !soloOfertas
      ? true
      : typeof p.originalPrice === "number" && p.originalPrice > numPrice;

    const matchesStock = inStockOnly ? cantidadStock > 0 && p.stocked : true;

    return matchesText && matchesCat && matchesOffer && matchesStock;
  });

  const tieneFiltroUrl = Boolean(categoriaParam) || soloOfertas;

  return (
    <div className="py-3">
      <div className="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
        <div className="d-flex align-items-center gap-2 flex-wrap">
          <h2 className="h4 fw-bold m-0">📦 Catálogo de Componentes Gamer</h2>
          {categoriaParam && (
            <span className="badge bg-danger px-3 py-2">
              Categoría: {categoriaParam}
            </span>
          )}
          {soloOfertas && (
            <span className="badge bg-warning text-dark px-3 py-2">
              ⚡ Ofertas
            </span>
          )}
          {tieneFiltroUrl && (
            <button
              type="button"
              className="btn btn-outline-secondary btn-sm"
              onClick={handleClearUrlFilter}
            >
              ✕ Ver todos
            </button>
          )}
        </div>

        <div className="d-flex align-items-center gap-3 flex-wrap">
          <input
            type="text"
            className="form-control form-control-sm"
            style={{ width: "220px" }}
            placeholder="Buscar componente o categoría..."
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
          />
          <div className="form-check form-switch m-0">
            <input
              className="form-check-input"
              type="checkbox"
              id="stockCheck"
              checked={inStockOnly}
              onChange={(e) => setInStockOnly(e.target.checked)}
            />
            <label
              className="form-check-label fw-semibold"
              htmlFor="stockCheck"
            >
              Mostrar solo productos con stock
            </label>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="alert alert-danger" role="alert">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="text-center py-5">
          <div className="spinner-border text-danger" role="status">
            <span className="visually-hidden">Cargando productos...</span>
          </div>
          <p className="text-muted mt-2 mb-0">
            Cargando catálogo desde Firestore...
          </p>
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="alert alert-secondary text-center">
          <p className="mb-2">
            No hay productos que coincidan con el filtro seleccionado.
          </p>
          {tieneFiltroUrl && (
            <button
              type="button"
              className="btn btn-danger btn-sm fw-bold"
              onClick={handleClearUrlFilter}
            >
              Mostrar todos los productos
            </button>
          )}
        </div>
      ) : (
        <div className="row row-cols-1 row-cols-sm-2 row-cols-md-3 row-cols-lg-4 g-3">
          {filteredProducts.map((prod) => {
            const cantidadStock = prod.stockQuantity ?? (prod.stocked ? 5 : 0);

            return (
              <div className="col" key={prod.id}>
                <div className="card h-100 shadow-sm border-0 position-relative">
                  <span className="badge bg-secondary position-absolute top-0 end-0 m-2">
                    {prod.category}
                  </span>

                  <img
                    src={prod.image || FALLBACK_IMAGE}
                    alt={prod.name}
                    className="card-img-top p-3"
                    style={{
                      height: "180px",
                      objectFit: "contain",
                      cursor: "pointer",
                    }}
                    onClick={() => handleSelectProduct(prod)}
                    onError={(e) => {
                      const imgEl = e.currentTarget;
                      if (
                        imgEl.src !==
                        window.location.origin + FALLBACK_IMAGE
                      ) {
                        imgEl.src = FALLBACK_IMAGE;
                      }
                    }}
                  />

                  <div className="card-body d-flex flex-column justify-content-between p-3">
                    <div>
                      <h6
                        className="card-title fw-bold text-dark text-truncate"
                        title={prod.name}
                        style={{ cursor: "pointer" }}
                        onClick={() => handleSelectProduct(prod)}
                      >
                        {prod.name}
                      </h6>
                      <p className="card-text text-danger fw-bold fs-5 mb-1">
                        {formatPrice(prod.price)}
                      </p>

                      <small
                        className={
                          cantidadStock > 0
                            ? "text-success fw-bold d-block"
                            : "text-danger fw-bold d-block"
                        }
                      >
                        {cantidadStock > 0
                          ? `✓ Unidades: ${cantidadStock}`
                          : "✕ Agotado"}
                      </small>
                    </div>

                    <div className="mt-3">
                      {puedeGestionar ? (
                        <div className="d-flex flex-column gap-2 bg-light p-2 rounded border">
                          <small className="fw-bold text-dark text-center">
                            ⚙️ Control {role} Stock
                          </small>
                          <div className="input-group input-group-sm">
                            <span className="input-group-text">Cant:</span>
                            <input
                              type="number"
                              min="0"
                              className="form-control text-center fw-bold"
                              value={cantidadStock}
                              onChange={(e) =>
                                handleUpdateStockQuantity(
                                  prod.id,
                                  parseInt(e.target.value, 10) || 0
                                )
                              }
                            />
                          </div>
                          <button
                            className="btn btn-outline-danger btn-sm fw-bold w-100"
                            onClick={() => handleDeleteProduct(prod.id)}
                          >
                            🗑️ Eliminar Producto
                          </button>
                        </div>
                      ) : (
                        <div className="d-flex gap-2">
                          <button
                            className="btn btn-outline-dark btn-sm flex-grow-1"
                            onClick={() => handleSelectProduct(prod)}
                          >
                            Ver Detalle
                          </button>
                          <button
                            className="btn btn-danger btn-sm text-white fw-bold"
                            disabled={cantidadStock <= 0}
                            onClick={() => onAddToCart(prod)}
                          >
                            + Agregar
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default ProductosView;