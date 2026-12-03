import React, { useEffect, useMemo, useState } from "react";
import { getApp, getApps, initializeApp } from "firebase/app";
import {
  createUserWithEmailAndPassword,
  getAuth,
  signOut as signOutSecondary,
} from "firebase/auth";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { db } from "../../firebase/config";
import { useAuth, UserRole } from "../../context/AuthContext";

interface UsuarioItem {
  uid: string;
  nombre: string;
  apellido?: string;
  run: string;
  correo: string;
  rol: UserRole;
  creadoAt?: unknown;
}

export interface ProductoAdminItem {
  id: string;
  name: string;
  category: string;
  price: number;
  stockQuantity: number;
  stocked: boolean;
  description?: string;
  image?: string;
  images?: string[];
}

interface PedidoItem {
  id: string;
  clienteNombre?: string;
  clienteCorreo?: string;
  total?: number;
  estado?: string;
  fecha?: unknown;
  items?: Array<{ name?: string; quantity?: number; price?: number }>;
}

interface SesionItem {
  id: string;
  uid?: string;
  nombre?: string;
  correo?: string;
  rol?: string;
  entradaAt?: unknown;
  salidaAt?: unknown;
  duracionSegundos?: number;
}

const MAX_IMAGES = 10;
const MAX_WIDTH = 1280;
const JPEG_QUALITY = 0.85;
const MAX_DATA_URL_BYTES = 900 * 1024; // ~900 KB por imagen comprimida

const compressImageFile = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`No se pudo leer ${file.name}`));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () =>
        reject(new Error(`No se pudo decodificar la imagen ${file.name}`));
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        if (width > MAX_WIDTH) {
          height = Math.round((height * MAX_WIDTH) / width);
          width = MAX_WIDTH;
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("No se pudo iniciar el contexto de imagen."));
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);
        const compressedDataUrl = canvas.toDataURL("image/jpeg", JPEG_QUALITY);
        resolve(compressedDataUrl);
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });

const processImageFiles = async (
  files: File[],
  currentCount: number
): Promise<{ loaded: string[]; error?: string }> => {
  const disponibles = MAX_IMAGES - currentCount;
  if (disponibles <= 0) {
    return {
      loaded: [],
      error: `Solo puedes tener un máximo de ${MAX_IMAGES} imágenes.`,
    };
  }

  let errorMsg: string | undefined;
  const archivosAProcesar = files.slice(0, disponibles);
  if (files.length > disponibles) {
    errorMsg = `Solo se añadieron ${disponibles} imagen(es) porque el máximo permitido es ${MAX_IMAGES}.`;
  }

  const cargadas: string[] = [];
  for (const file of archivosAProcesar) {
    if (!file.type.startsWith("image/")) {
      errorMsg = `"${file.name}" no es un archivo de imagen válido.`;
      continue;
    }

    const compressed = await compressImageFile(file);
    const approxBytes = Math.ceil((compressed.length * 3) / 4);

    if (approxBytes > MAX_DATA_URL_BYTES) {
      errorMsg = `"${file.name}" supera el límite de ${Math.round(
        MAX_DATA_URL_BYTES / 1024
      )} KB incluso comprimida. Prueba con otra imagen.`;
      continue;
    }

    cargadas.push(compressed);
  }

  return { loaded: cargadas, error: errorMsg };
};

const getSecondaryAuth = () => {
  const secondaryAppName = "NikaAdminSecondaryApp";
  const existing = getApps().find((a) => a.name === secondaryAppName);
  const secondaryApp = existing
    ? existing
    : initializeApp(getApp().options, secondaryAppName);
  return getAuth(secondaryApp);
};

const toDateSafe = (val: unknown): Date | null => {
  if (!val) return null;
  if (val instanceof Date) {
    return isNaN(val.getTime()) ? null : val;
  }
  if (typeof val === "number") {
    const d = new Date(val);
    return isNaN(d.getTime()) ? null : d;
  }
  if (typeof val === "object") {
    const obj = val as {
      toDate?: () => Date;
      toMillis?: () => number;
      seconds?: number;
      nanoseconds?: number;
    };
    if (typeof obj.toDate === "function") {
      const d = obj.toDate();
      return d instanceof Date && !isNaN(d.getTime()) ? d : null;
    }
    if (typeof obj.toMillis === "function") {
      const ms = obj.toMillis();
      if (typeof ms === "number") {
        const d = new Date(ms);
        return isNaN(d.getTime()) ? null : d;
      }
    }
    if (typeof obj.seconds === "number") {
      const d = new Date(obj.seconds * 1000);
      return isNaN(d.getTime()) ? null : d;
    }
  }
  const parsed = new Date(String(val));
  return isNaN(parsed.getTime()) ? null : parsed;
};

const formatDateTime = (val: unknown): string => {
  const d = toDateSafe(val);
  if (!d) return "—";
  return d.toLocaleString("es-CL", {
    dateStyle: "short",
    timeStyle: "medium",
  });
};

const formatDuration = (seconds?: number): string => {
  if (!seconds || seconds <= 0) return "0s";
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  if (hrs > 0) return `${hrs}h ${mins}m ${secs}s`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
};

const normalizeRole = (raw?: string | null): UserRole => {
  const upper = String(raw || "CLIENTE").toUpperCase();
  if (upper === "ADMIN1" || upper === "ADMIN") return "ADMIN1";
  if (upper === "ADMIN2" || upper === "VENDEDOR") return "ADMIN2";
  return "CLIENTE";
};

export const AdminDashboardView: React.FC = () => {
  const { user, userData, role } = useAuth();

  const currentRole = normalizeRole(role);
  const esAdmin1 = currentRole === "ADMIN1";
  const esAdmin2 = currentRole === "ADMIN2";
  const puedeVerPanel = esAdmin1 || esAdmin2;

  const [activeTab, setActiveTab] = useState<
    "usuarios" | "productos" | "pedidos" | "sesiones" | "inicio"
  >("usuarios");

  const [alertMsg, setAlertMsg] = useState<{
    type: "success" | "danger";
    text: string;
  } | null>(null);

  // Datos Firestore
  const [usuarios, setUsuarios] = useState<UsuarioItem[]>([]);
  const [productos, setProductos] = useState<ProductoAdminItem[]>([]);
  const [pedidos, setPedidos] = useState<PedidoItem[]>([]);
  const [sesiones, setSesiones] = useState<SesionItem[]>([]);

  // Formulario creación de usuario
  const [nombre, setNombre] = useState<string>("");
  const [apellido, setApellido] = useState<string>("");
  const [run, setRun] = useState<string>("");
  const [correo, setCorreo] = useState<string>("");
  const [nuevoRol, setNuevoRol] = useState<UserRole>("CLIENTE");
  const [password, setPassword] = useState<string>("");
  const [confirmPassword, setConfirmPassword] = useState<string>("");
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState<boolean>(false);
  const [creatingUser, setCreatingUser] = useState<boolean>(false);
  const [busquedaUsuario, setBusquedaUsuario] = useState<string>("");

  // Formulario nuevo producto (1 a 10 imágenes locales)
  const [prodName, setProdName] = useState<string>("");
  const [prodCategory, setProdCategory] = useState<string>("Periféricos");
  const [prodPrice, setProdPrice] = useState<string>("");
  const [prodStock, setProdStock] = useState<string>("10");
  const [prodImages, setProdImages] = useState<string[]>([]);
  const [prodDesc, setProdDesc] = useState<string>("");
  const [creatingProduct, setCreatingProduct] = useState<boolean>(false);

  // Estado edición completa de producto existente
  const [editingProd, setEditingProd] = useState<ProductoAdminItem | null>(null);
  const [editName, setEditName] = useState<string>("");
  const [editCategory, setEditCategory] = useState<string>("");
  const [editPrice, setEditPrice] = useState<string>("");
  const [editStock, setEditStock] = useState<string>("0");
  const [editDesc, setEditDesc] = useState<string>("");
  const [editImages, setEditImages] = useState<string[]>([]);
  const [savingEdit, setSavingEdit] = useState<boolean>(false);

  // Configuración del Banner de Inicio (configuracion/inicio)
  const [heroBadge, setHeroBadge] = useState<string>("Setup Pro 2026");
  const [heroTitle, setHeroTitle] = useState<string>("Equipa tu Estación Gamer");
  const [heroSubtitle, setHeroSubtitle] = useState<string>(
    "Los mejores componentes, periféricos mecánicos y tarjetas gráficas con envío rápido a todo Chile."
  );
  const [heroCtaText, setHeroCtaText] = useState<string>("Explorar Catálogo 🚀");
  const [heroInterval, setHeroInterval] = useState<string>("8");
  const [heroImages, setHeroImages] = useState<string[]>([]);
  const [savingHero, setSavingHero] = useState<boolean>(false);

  // Suscripción a usuarios
  useEffect(() => {
    if (!puedeVerPanel) return;
    const unsub = onSnapshot(
      collection(db, "usuarios"),
      (snap) => {
        const list: UsuarioItem[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            uid: d.id,
            nombre: String(data.nombre ?? "Sin nombre"),
            apellido: String(data.apellido ?? ""),
            run: String(data.run ?? ""),
            correo: String(data.correo ?? ""),
            rol: normalizeRole(data.rol),
            creadoAt: data.creadoAt,
          };
        });
        setUsuarios(list);
      },
      (err) => {
        console.error("Error leyendo usuarios:", err);
      }
    );
    return () => unsub();
  }, [puedeVerPanel]);

  // Suscripción a productos
  useEffect(() => {
    if (!puedeVerPanel) return;
    const unsub = onSnapshot(
      collection(db, "productos"),
      (snap) => {
        const list: ProductoAdminItem[] = snap.docs.map((d) => {
          const data = d.data();
          const qty =
            typeof data.stockQuantity === "number"
              ? data.stockQuantity
              : data.stocked
              ? 5
              : 0;
          const imgs = Array.isArray(data.images)
            ? (data.images as string[])
            : data.image
            ? [String(data.image)]
            : ["/img/default.jpg"];
          return {
            id: d.id,
            name: String(data.name ?? "Producto"),
            category: String(data.category ?? "General"),
            price: Number(data.price ?? 0),
            stockQuantity: qty,
            stocked: typeof data.stocked === "boolean" ? data.stocked : qty > 0,
            description: String(data.description ?? ""),
            image: imgs[0] || "/img/default.jpg",
            images: imgs,
          };
        });
        setProductos(list);
      },
      (err) => {
        console.error("Error leyendo productos:", err);
      }
    );
    return () => unsub();
  }, [puedeVerPanel]);

  // Suscripción a pedidos
  useEffect(() => {
    if (!puedeVerPanel) return;
    const unsub = onSnapshot(
      collection(db, "pedidos"),
      (snap) => {
        const list: PedidoItem[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            clienteNombre: String(data.clienteNombre ?? data.nombre ?? "Cliente"),
            clienteCorreo: String(data.clienteCorreo ?? data.correo ?? ""),
            total: Number(data.total ?? 0),
            estado: String(data.estado ?? "Pendiente"),
            fecha: data.fecha ?? data.createdAt,
            items: Array.isArray(data.items) ? data.items : [],
          };
        });
        setPedidos(list);
      },
      (err) => {
        console.error("Error leyendo pedidos:", err);
      }
    );
    return () => unsub();
  }, [puedeVerPanel]);

  // Suscripción a sesiones_usuarios (solo ADMIN1)
  useEffect(() => {
    if (!esAdmin1) return;
    const q = query(
      collection(db, "sesiones_usuarios"),
      orderBy("entradaAt", "desc")
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: SesionItem[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            uid: String(data.uid ?? ""),
            nombre: String(data.nombre ?? "Usuario"),
            correo: String(data.correo ?? ""),
            rol: String(data.rol ?? "CLIENTE"),
            entradaAt: data.entradaAt,
            salidaAt: data.salidaAt,
            duracionSegundos: Number(data.duracionSegundos ?? 0),
          };
        });
        setSesiones(list);
      },
      (err) => {
        console.error("Error leyendo sesiones_usuarios:", err);
      }
    );
    return () => unsub();
  }, [esAdmin1]);

  // Suscripción a configuración de Inicio (configuracion/inicio)
  useEffect(() => {
    if (!puedeVerPanel) return;
    const unsub = onSnapshot(
      doc(db, "configuracion", "inicio"),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          setHeroBadge(String(data.badge ?? "Setup Pro 2026"));
          setHeroTitle(String(data.title ?? "Equipa tu Estación Gamer"));
          setHeroSubtitle(
            String(
              data.subtitle ??
                "Los mejores componentes, periféricos mecánicos y tarjetas gráficas con envío rápido a todo Chile."
            )
          );
          setHeroCtaText(String(data.ctaText ?? "Explorar Catálogo 🚀"));
          setHeroInterval(
            String(
              typeof data.intervalSeconds === "number" ? data.intervalSeconds : 8
            )
          );
          setHeroImages(Array.isArray(data.images) ? data.images : []);
        }
      },
      (err) => {
        console.error("Error cargando configuración de Inicio:", err);
      }
    );
    return () => unsub();
  }, [puedeVerPanel]);

  const usuariosVisibles = useMemo(() => {
    const base = esAdmin1
      ? usuarios
      : usuarios.filter((u) => u.rol === "CLIENTE");

    const term = busquedaUsuario.trim().toLowerCase();
    if (!term) return base;

    return base.filter(
      (u) =>
        u.nombre.toLowerCase().includes(term) ||
        (u.apellido || "").toLowerCase().includes(term) ||
        u.correo.toLowerCase().includes(term) ||
        u.run.toLowerCase().includes(term) ||
        u.rol.toLowerCase().includes(term)
    );
  }, [usuarios, esAdmin1, busquedaUsuario]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setAlertMsg(null);

    const cleanEmail = correo.trim().toLowerCase();
    const cleanNombre = nombre.trim();
    const cleanApellido = apellido.trim();
    const cleanRun = run.trim().toUpperCase();
    const assignedRole: UserRole = esAdmin1 ? nuevoRol : "CLIENTE";

    if (!cleanNombre || !cleanRun || !cleanEmail) {
      setAlertMsg({
        type: "danger",
        text: "Completa nombre, RUN y correo electrónico.",
      });
      return;
    }

    if (password.length < 6) {
      setAlertMsg({
        type: "danger",
        text: "La contraseña debe tener al menos 6 caracteres.",
      });
      return;
    }

    if (password !== confirmPassword) {
      setAlertMsg({
        type: "danger",
        text: "La contraseña y su confirmación no coinciden.",
      });
      return;
    }

    setCreatingUser(true);
    try {
      const secondaryAuth = getSecondaryAuth();
      const cred = await createUserWithEmailAndPassword(
        secondaryAuth,
        cleanEmail,
        password
      );
      const newUid = cred.user.uid;

      await setDoc(doc(db, "usuarios", newUid), {
        uid: newUid,
        nombre: cleanNombre,
        apellido: cleanApellido,
        run: cleanRun,
        correo: cleanEmail,
        rol: assignedRole,
        creadoPor: user?.uid || null,
        creadoAt: serverTimestamp(),
      });

      await signOutSecondary(secondaryAuth);

      setNombre("");
      setApellido("");
      setRun("");
      setCorreo("");
      setNuevoRol("CLIENTE");
      setPassword("");
      setConfirmPassword("");
      setShowPassword(false);
      setShowConfirmPassword(false);

      setAlertMsg({
        type: "success",
        text: `Cuenta (${assignedRole}) creada correctamente para ${cleanNombre} (${cleanEmail}).`,
      });
    } catch (err: unknown) {
      console.error("Error creando usuario:", err);
      const code = (err as { code?: string })?.code || "";
      let message = "No se pudo crear la cuenta.";
      if (code === "auth/email-already-in-use") {
        message = "Ese correo electrónico ya está registrado.";
      } else if (code === "auth/invalid-email") {
        message = "El formato del correo electrónico no es válido.";
      } else if (code === "auth/weak-password") {
        message = "La contraseña debe tener al menos 6 caracteres.";
      } else if (err instanceof Error) {
        message = err.message;
      }
      setAlertMsg({ type: "danger", text: message });
    } finally {
      setCreatingUser(false);
    }
  };

  const handleChangeUserRole = async (targetUid: string, nextRole: UserRole) => {
    if (!esAdmin1) return;
    if (targetUid === user?.uid) {
      setAlertMsg({
        type: "danger",
        text: "No puedes cambiar tu propio rol activo desde aquí.",
      });
      return;
    }
    try {
      await updateDoc(doc(db, "usuarios", targetUid), {
        rol: nextRole,
      });
      setAlertMsg({
        type: "success",
        text: `Rol actualizado a ${nextRole}.`,
      });
    } catch (err) {
      console.error("Error cambiando rol:", err);
      setAlertMsg({
        type: "danger",
        text: "No se pudo actualizar el rol del usuario.",
      });
    }
  };

  const handleImagesChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setAlertMsg(null);
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (files.length === 0) return;

    try {
      const { loaded, error } = await processImageFiles(files, prodImages.length);
      if (error) {
        setAlertMsg({ type: "danger", text: error });
      }
      if (loaded.length > 0) {
        setProdImages((prev) => [...prev, ...loaded].slice(0, MAX_IMAGES));
      }
    } catch (err) {
      console.error("Error leyendo imágenes locales:", err);
      setAlertMsg({
        type: "danger",
        text: "No se pudieron procesar las imágenes seleccionadas.",
      });
    }
  };

  const handleRemoveImage = (indexToRemove: number) => {
    setProdImages((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setAlertMsg(null);

    const priceNum = parseInt(prodPrice.replace(/\D/g, ""), 10) || 0;
    const stockNum = Math.max(0, parseInt(prodStock, 10) || 0);

    if (!prodName.trim() || priceNum <= 0) {
      setAlertMsg({
        type: "danger",
        text: "Ingresa un nombre y un precio válido para el producto.",
      });
      return;
    }

    if (prodImages.length < 1 || prodImages.length > MAX_IMAGES) {
      setAlertMsg({
        type: "danger",
        text: `Debes subir entre 1 y ${MAX_IMAGES} imágenes del producto.`,
      });
      return;
    }

    setCreatingProduct(true);
    try {
      await addDoc(collection(db, "productos"), {
        name: prodName.trim(),
        category: prodCategory.trim() || "General",
        price: priceNum,
        stockQuantity: stockNum,
        stocked: stockNum > 0,
        image: prodImages[0],
        images: prodImages,
        description: prodDesc.trim(),
        createdAt: serverTimestamp(),
      });

      setProdName("");
      setProdPrice("");
      setProdStock("10");
      setProdImages([]);
      setProdDesc("");

      setAlertMsg({
        type: "success",
        text: "Producto agregado al catálogo correctamente.",
      });
    } catch (err) {
      console.error("Error agregando producto:", err);
      setAlertMsg({
        type: "danger",
        text: "No se pudo agregar el producto (revisa que el tamaño total del documento no supere 1 MB en Firestore).",
      });
    } finally {
      setCreatingProduct(false);
    }
  };

  const openEditModal = (prod: ProductoAdminItem) => {
    const imgs =
      Array.isArray(prod.images) && prod.images.length > 0
        ? prod.images
        : prod.image
        ? [prod.image]
        : [];
    setEditingProd(prod);
    setEditName(prod.name);
    setEditCategory(prod.category);
    setEditPrice(String(prod.price));
    setEditStock(String(prod.stockQuantity));
    setEditDesc(prod.description || "");
    setEditImages(imgs);
  };

  const closeEditModal = () => {
    setEditingProd(null);
    setEditImages([]);
  };

  const handleEditImagesChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    setAlertMsg(null);
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (files.length === 0) return;

    try {
      const { loaded, error } = await processImageFiles(files, editImages.length);
      if (error) {
        setAlertMsg({ type: "danger", text: error });
      }
      if (loaded.length > 0) {
        setEditImages((prev) => [...prev, ...loaded].slice(0, MAX_IMAGES));
      }
    } catch (err) {
      console.error("Error agregando imágenes al editar:", err);
      setAlertMsg({
        type: "danger",
        text: "No se pudieron procesar las nuevas imágenes.",
      });
    }
  };

  const handleRemoveEditImage = (indexToRemove: number) => {
    setEditImages((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const handleSaveProductEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProd) return;
    setAlertMsg(null);

    const priceNum = parseInt(editPrice.replace(/\D/g, ""), 10) || 0;
    const stockNum = Math.max(0, parseInt(editStock, 10) || 0);

    if (!editName.trim() || priceNum <= 0) {
      setAlertMsg({
        type: "danger",
        text: "El nombre y el precio del producto son obligatorios.",
      });
      return;
    }

    if (editImages.length < 1 || editImages.length > MAX_IMAGES) {
      setAlertMsg({
        type: "danger",
        text: `El producto debe tener entre 1 y ${MAX_IMAGES} imágenes.`,
      });
      return;
    }

    setSavingEdit(true);
    try {
      await updateDoc(doc(db, "productos", editingProd.id), {
        name: editName.trim(),
        category: editCategory.trim() || "General",
        price: priceNum,
        stockQuantity: stockNum,
        stocked: stockNum > 0,
        description: editDesc.trim(),
        image: editImages[0],
        images: editImages,
        updatedAt: serverTimestamp(),
      });

      setAlertMsg({
        type: "success",
        text: `Producto "${editName.trim()}" actualizado correctamente.`,
      });
      closeEditModal();
    } catch (err) {
      console.error("Error guardando cambios del producto:", err);
      setAlertMsg({
        type: "danger",
        text: "No se pudieron guardar los cambios (verifica el límite de 1 MB por documento en Firestore).",
      });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleHeroImagesChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    setAlertMsg(null);
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (files.length === 0) return;

    try {
      const { loaded, error } = await processImageFiles(files, heroImages.length);
      if (error) {
        setAlertMsg({ type: "danger", text: error });
      }
      if (loaded.length > 0) {
        setHeroImages((prev) => [...prev, ...loaded].slice(0, MAX_IMAGES));
      }
    } catch (err) {
      console.error("Error cargando imágenes del banner:", err);
      setAlertMsg({
        type: "danger",
        text: "No se pudieron procesar las imágenes del banner.",
      });
    }
  };

  const handleRemoveHeroImage = (indexToRemove: number) => {
    setHeroImages((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const handleSaveHeroConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setAlertMsg(null);
    setSavingHero(true);

    const sec = Math.max(2, parseInt(heroInterval, 10) || 8);

    try {
      await setDoc(
        doc(db, "configuracion", "inicio"),
        {
          badge: heroBadge.trim(),
          title: heroTitle.trim() || "Equipa tu Estación Gamer",
          subtitle: heroSubtitle.trim(),
          ctaText: heroCtaText.trim() || "Explorar Catálogo 🚀",
          ctaLink: "/productos",
          intervalSeconds: sec,
          images: heroImages,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      setAlertMsg({
        type: "success",
        text: "Configuración del banner de Inicio guardada correctamente.",
      });
    } catch (err) {
      console.error("Error guardando banner de inicio:", err);
      setAlertMsg({
        type: "danger",
        text: "No se pudo guardar la configuración (revisa que el tamaño total del documento en Firestore no supere 1 MB).",
      });
    } finally {
      setSavingHero(false);
    }
  };

  const handleUpdateStock = async (prodId: string, newStock: number) => {
    const safeQty = Math.max(0, isNaN(newStock) ? 0 : newStock);
    try {
      await updateDoc(doc(db, "productos", prodId), {
        stockQuantity: safeQty,
        stocked: safeQty > 0,
      });
    } catch (err) {
      console.error("Error actualizando stock:", err);
      setAlertMsg({
        type: "danger",
        text: "No se pudo actualizar el stock.",
      });
    }
  };

  const handleDeleteProduct = async (prodId: string) => {
    if (!window.confirm("¿Seguro que deseas eliminar este producto?")) return;
    try {
      await deleteDoc(doc(db, "productos", prodId));
      setAlertMsg({
        type: "success",
        text: "Producto eliminado.",
      });
    } catch (err) {
      console.error("Error eliminando producto:", err);
      setAlertMsg({
        type: "danger",
        text: "No se pudo eliminar el producto.",
      });
    }
  };

  const handleUpdateOrderStatus = async (orderId: string, newStatus: string) => {
    try {
      await updateDoc(doc(db, "pedidos", orderId), {
        estado: newStatus,
      });
      setAlertMsg({
        type: "success",
        text: `Estado del pedido actualizado a ${newStatus}.`,
      });
    } catch (err) {
      console.error("Error actualizando pedido:", err);
      setAlertMsg({
        type: "danger",
        text: "No se pudo actualizar el estado del pedido.",
      });
    }
  };

  if (!puedeVerPanel) {
    return (
      <div className="alert alert-danger my-4">
        No tienes permisos para acceder al panel de administración.
      </div>
    );
  }

  return (
    <div className="py-3">
      {/* Encabezado */}
      <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center bg-dark text-white p-4 rounded-3 shadow-sm mb-4 gap-3">
        <div>
          <span className="badge bg-warning text-dark fw-bold mb-2">
            ROL ACTIVO: {currentRole}
          </span>
          <h2 className="h4 fw-bold m-0">
            Panel de Administración — NIKA GAMER STORE
          </h2>
          <p className="text-light small m-0 mt-1">
            Sesión iniciada como{" "}
            <strong>{userData?.nombre || user?.email}</strong> ({user?.email})
          </p>
        </div>

        <div className="d-flex gap-2 flex-wrap">
          <div className="bg-secondary bg-opacity-25 px-3 py-2 rounded text-center">
            <div className="small text-light">Usuarios</div>
            <div className="fw-bold fs-5">{usuariosVisibles.length}</div>
          </div>
          <div className="bg-secondary bg-opacity-25 px-3 py-2 rounded text-center">
            <div className="small text-light">Productos</div>
            <div className="fw-bold fs-5">{productos.length}</div>
          </div>
          <div className="bg-secondary bg-opacity-25 px-3 py-2 rounded text-center">
            <div className="small text-light">Pedidos</div>
            <div className="fw-bold fs-5">{pedidos.length}</div>
          </div>
        </div>
      </div>

      {/* Alertas */}
      {alertMsg && (
        <div
          className={`alert alert-${alertMsg.type} alert-dismissible fade show`}
          role="alert"
        >
          {alertMsg.text}
          <button
            type="button"
            className="btn-close"
            onClick={() => setAlertMsg(null)}
            aria-label="Cerrar"
          />
        </div>
      )}

      {/* Pestañas */}
      <ul className="nav nav-pills mb-4 gap-2 flex-wrap">
        <li className="nav-item">
          <button
            className={`nav-link fw-semibold ${
              activeTab === "usuarios" ? "active bg-danger" : "text-dark border"
            }`}
            onClick={() => setActiveTab("usuarios")}
          >
            👥 Usuarios y Cuentas
          </button>
        </li>
        <li className="nav-item">
          <button
            className={`nav-link fw-semibold ${
              activeTab === "productos" ? "active bg-danger" : "text-dark border"
            }`}
            onClick={() => setActiveTab("productos")}
          >
            📦 Gestión de Productos
          </button>
        </li>
        <li className="nav-item">
          <button
            className={`nav-link fw-semibold ${
              activeTab === "pedidos" ? "active bg-danger" : "text-dark border"
            }`}
            onClick={() => setActiveTab("pedidos")}
          >
            🧾 Pedidos ({pedidos.length})
          </button>
        </li>
        <li className="nav-item">
          <button
            className={`nav-link fw-semibold ${
              activeTab === "inicio" ? "active bg-danger" : "text-dark border"
            }`}
            onClick={() => setActiveTab("inicio")}
          >
            🖼️ Banner Inicio
          </button>
        </li>
        {esAdmin1 && (
          <li className="nav-item">
            <button
              className={`nav-link fw-semibold ${
                activeTab === "sesiones"
                  ? "active bg-danger"
                  : "text-dark border"
              }`}
              onClick={() => setActiveTab("sesiones")}
            >
              🕒 Historial de Sesiones ({sesiones.length})
            </button>
          </li>
        )}
      </ul>

      {/* TAB 1: USUARIOS */}
      {activeTab === "usuarios" && (
        <div className="row g-4">
          <div className="col-12 col-lg-5">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-black text-white fw-bold">
                ➕ Crear Nueva Cuenta
              </div>
              <div className="card-body">
                <form onSubmit={handleCreateUser}>
                  <div className="row g-2 mb-2">
                    <div className="col-6">
                      <label className="form-label small fw-semibold">
                        Nombre *
                      </label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        placeholder="Ej: Carlos"
                        value={nombre}
                        onChange={(e) => setNombre(e.target.value)}
                        required
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold">
                        Apellido
                      </label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        placeholder="Ej: Pérez"
                        value={apellido}
                        onChange={(e) => setApellido(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="mb-2">
                    <label className="form-label small fw-semibold">
                      RUN *
                    </label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder="12.345.678-9"
                      value={run}
                      onChange={(e) => setRun(e.target.value)}
                      required
                    />
                  </div>

                  <div className="mb-2">
                    <label className="form-label small fw-semibold">
                      Correo electrónico *
                    </label>
                    <input
                      type="email"
                      className="form-control form-control-sm"
                      placeholder="usuario@correo.cl"
                      value={correo}
                      onChange={(e) => setCorreo(e.target.value)}
                      required
                    />
                  </div>

                  <div className="mb-2">
                    <label className="form-label small fw-semibold">
                      Rol de la cuenta *
                    </label>
                    {esAdmin1 ? (
                      <select
                        className="form-select form-select-sm"
                        value={nuevoRol}
                        onChange={(e) =>
                          setNuevoRol(e.target.value as UserRole)
                        }
                      >
                        <option value="CLIENTE">CLIENTE</option>
                        <option value="ADMIN2">ADMIN2 (Vendedor / Stock)</option>
                        <option value="ADMIN1">ADMIN1 (Administrador Total)</option>
                      </select>
                    ) : (
                      <input
                        type="text"
                        className="form-control form-control-sm bg-light fw-bold"
                        value="CLIENTE"
                        disabled
                      />
                    )}
                  </div>

                  {/* Contraseña */}
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">
                      Contraseña *
                    </label>
                    <div className="input-group input-group-sm">
                      <input
                        type={showPassword ? "text" : "password"}
                        className="form-control"
                        placeholder="Mínimo 6 caracteres"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                      />
                      <button
                        type="button"
                        className="btn btn-outline-secondary"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={
                          showPassword
                            ? "Ocultar contraseña"
                            : "Mostrar contraseña"
                        }
                        title={
                          showPassword
                            ? "Ocultar contraseña"
                            : "Mostrar contraseña"
                        }
                      >
                        {showPassword ? "🙈" : "👁️"}
                      </button>
                    </div>
                  </div>

                  {/* Confirmar contraseña */}
                  <div className="mb-3">
                    <label className="form-label small fw-semibold">
                      Confirmar contraseña *
                    </label>
                    <div className="input-group input-group-sm">
                      <input
                        type={showConfirmPassword ? "text" : "password"}
                        className={`form-control ${
                          confirmPassword.length > 0 &&
                          password !== confirmPassword
                            ? "is-invalid"
                            : ""
                        }`}
                        placeholder="Repite la contraseña"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        required
                      />
                      <button
                        type="button"
                        className="btn btn-outline-secondary"
                        onClick={() =>
                          setShowConfirmPassword((prev) => !prev)
                        }
                        aria-label={
                          showConfirmPassword
                            ? "Ocultar confirmación"
                            : "Mostrar confirmación"
                        }
                        title={
                          showConfirmPassword
                            ? "Ocultar confirmación"
                            : "Mostrar confirmación"
                        }
                      >
                        {showConfirmPassword ? "🙈" : "👁️"}
                      </button>
                    </div>
                    {confirmPassword.length > 0 &&
                      password !== confirmPassword && (
                        <div className="invalid-feedback d-block">
                          Las contraseñas no coinciden.
                        </div>
                      )}
                  </div>

                  <button
                    type="submit"
                    className="btn btn-danger btn-sm w-100 fw-bold"
                    disabled={
                      creatingUser ||
                      (confirmPassword.length > 0 &&
                        password !== confirmPassword)
                    }
                  >
                    {creatingUser ? "Creando cuenta..." : "Crear Cuenta"}
                  </button>
                </form>
              </div>
            </div>
          </div>

          <div className="col-12 col-lg-7">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white d-flex flex-column flex-sm-row justify-content-between align-items-sm-center gap-2">
                <span className="fw-bold">
                  {esAdmin1
                    ? "Usuarios Registrados (Todos los roles)"
                    : "Clientes Registrados"}
                </span>
                <input
                  type="text"
                  className="form-control form-control-sm"
                  style={{ maxWidth: "230px" }}
                  placeholder="Buscar por nombre, RUN o correo..."
                  value={busquedaUsuario}
                  onChange={(e) => setBusquedaUsuario(e.target.value)}
                />
              </div>
              <div className="table-responsive">
                <table className="table table-hover align-middle mb-0 small">
                  <thead className="table-light">
                    <tr>
                      <th>Usuario</th>
                      <th>RUN</th>
                      <th>Rol</th>
                      {esAdmin1 && <th>Cambiar Rol</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {usuariosVisibles.length === 0 ? (
                      <tr>
                        <td
                          colSpan={esAdmin1 ? 4 : 3}
                          className="text-center text-muted py-4"
                        >
                          No hay usuarios para mostrar.
                        </td>
                      </tr>
                    ) : (
                      usuariosVisibles.map((u) => (
                        <tr key={u.uid}>
                          <td>
                            <div className="fw-bold">
                              {u.nombre} {u.apellido}
                            </div>
                            <div className="text-muted">{u.correo}</div>
                          </td>
                          <td>{u.run || "—"}</td>
                          <td>
                            <span
                              className={`badge ${
                                u.rol === "ADMIN1"
                                  ? "bg-danger"
                                  : u.rol === "ADMIN2"
                                  ? "bg-warning text-dark"
                                  : "bg-secondary"
                              }`}
                            >
                              {u.rol}
                            </span>
                          </td>
                          {esAdmin1 && (
                            <td>
                              <select
                                className="form-select form-select-sm"
                                value={u.rol}
                                disabled={u.uid === user?.uid}
                                onChange={(e) =>
                                  handleChangeUserRole(
                                    u.uid,
                                    e.target.value as UserRole
                                  )
                                }
                              >
                                <option value="CLIENTE">CLIENTE</option>
                                <option value="ADMIN2">ADMIN2</option>
                                <option value="ADMIN1">ADMIN1</option>
                              </select>
                            </td>
                          )}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PRODUCTOS */}
      {activeTab === "productos" && (
        <div className="row g-4">
          <div className="col-12 col-lg-4">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-black text-white fw-bold">
                ➕ Agregar Nuevo Producto
              </div>
              <div className="card-body">
                <form onSubmit={handleCreateProduct}>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">
                      Nombre del producto *
                    </label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder="Ej: Teclado Mecánico RGB"
                      value={prodName}
                      onChange={(e) => setProdName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">
                      Categoría
                    </label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder="Ej: Periféricos, GPU, Monitores"
                      value={prodCategory}
                      onChange={(e) => setProdCategory(e.target.value)}
                    />
                  </div>
                  <div className="row g-2 mb-2">
                    <div className="col-6">
                      <label className="form-label small fw-semibold">
                        Precio (CLP) *
                      </label>
                      <input
                        type="number"
                        min="1"
                        className="form-control form-control-sm"
                        placeholder="49990"
                        value={prodPrice}
                        onChange={(e) => setProdPrice(e.target.value)}
                        required
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold">
                        Cantidad / Stock inicial
                      </label>
                      <input
                        type="number"
                        min="0"
                        className="form-control form-control-sm"
                        value={prodStock}
                        onChange={(e) => setProdStock(e.target.value)}
                      />
                    </div>
                  </div>

                  {/* Subir de 1 a 10 imágenes desde el equipo */}
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">
                      Imágenes desde el equipo (mín. 1, máx. {MAX_IMAGES}) *
                    </label>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      className="form-control form-control-sm"
                      onChange={handleImagesChange}
                      disabled={prodImages.length >= MAX_IMAGES}
                    />
                    <div className="form-text">
                      Seleccionadas: <strong>{prodImages.length}</strong> /{" "}
                      {MAX_IMAGES} (hasta{" "}
                      {Math.round(MAX_DATA_URL_BYTES / 1024)} KB c/u)
                    </div>

                    {prodImages.length > 0 && (
                      <div className="d-flex flex-wrap gap-2 mt-2">
                        {prodImages.map((imgSrc, idx) => (
                          <div
                            key={idx}
                            className="position-relative border rounded p-1 bg-light"
                          >
                            <img
                              src={imgSrc}
                              alt={`Vista previa ${idx + 1}`}
                              style={{
                                width: "60px",
                                height: "60px",
                                objectFit: "cover",
                              }}
                            />
                            <button
                              type="button"
                              className="btn btn-danger btn-sm position-absolute top-0 end-0 py-0 px-1"
                              style={{ fontSize: "10px", lineHeight: 1.2 }}
                              onClick={() => handleRemoveImage(idx)}
                              aria-label="Quitar imagen"
                              title="Quitar imagen"
                            >
                              ✕
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="mb-3">
                    <label className="form-label small fw-semibold">
                      Descripción
                    </label>
                    <textarea
                      rows={2}
                      className="form-control form-control-sm"
                      placeholder="Características principales..."
                      value={prodDesc}
                      onChange={(e) => setProdDesc(e.target.value)}
                    />
                  </div>
                  <button
                    type="submit"
                    className="btn btn-danger btn-sm w-100 fw-bold"
                    disabled={creatingProduct}
                  >
                    {creatingProduct ? "Guardando..." : "Guardar Producto"}
                  </button>
                </form>
              </div>
            </div>
          </div>

          <div className="col-12 col-lg-8">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white fw-bold">
                Inventario Actual ({productos.length} productos)
              </div>
              <div className="table-responsive">
                <table className="table table-hover align-middle mb-0 small">
                  <thead className="table-light">
                    <tr>
                      <th>Producto</th>
                      <th>Categoría</th>
                      <th>Precio</th>
                      <th style={{ width: "110px" }}>Cantidad</th>
                      <th>Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {productos.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="text-center text-muted py-4">
                          No hay productos registrados.
                        </td>
                      </tr>
                    ) : (
                      productos.map((p) => (
                        <tr key={p.id}>
                          <td>
                            <div className="fw-bold">{p.name}</div>
                            {p.description && (
                              <div
                                className="text-muted text-truncate"
                                style={{ maxWidth: "240px" }}
                              >
                                {p.description}
                              </div>
                            )}
                          </td>
                          <td>
                            <span className="badge bg-secondary">
                              {p.category}
                            </span>
                          </td>
                          <td className="text-danger fw-bold">
                            ${p.price.toLocaleString("es-CL")}
                          </td>
                          <td>
                            <input
                              type="number"
                              min="0"
                              className="form-control form-control-sm text-center fw-bold"
                              value={p.stockQuantity}
                              onChange={(e) =>
                                handleUpdateStock(
                                  p.id,
                                  parseInt(e.target.value, 10) || 0
                                )
                              }
                            />
                          </td>
                          <td>
                            <div className="d-flex gap-1">
                              <button
                                type="button"
                                className="btn btn-outline-primary btn-sm"
                                onClick={() => openEditModal(p)}
                                title="Editar producto completo"
                              >
                                ✏️ Editar
                              </button>
                              <button
                                type="button"
                                className="btn btn-outline-danger btn-sm"
                                onClick={() => handleDeleteProduct(p.id)}
                                title="Eliminar producto"
                              >
                                🗑️
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL / PANEL DE EDICIÓN COMPLETA DE PRODUCTO */}
      {editingProd && (
        <div
          className="modal d-block"
          tabIndex={-1}
          style={{ backgroundColor: "rgba(0,0,0,0.6)" }}
        >
          <div className="modal-dialog modal-lg modal-dialog-scrollable">
            <div className="modal-content border-0 shadow">
              <div className="modal-header bg-dark text-white">
                <h5 className="modal-title fw-bold">
                  ✏️ Editar Producto: {editingProd.name}
                </h5>
                <button
                  type="button"
                  className="btn-close btn-close-white"
                  onClick={closeEditModal}
                  aria-label="Cerrar"
                />
              </div>

              <form onSubmit={handleSaveProductEdit}>
                <div className="modal-body">
                  <div className="row g-3 mb-3">
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">
                        Nombre del producto *
                      </label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        required
                      />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">
                        Categoría
                      </label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        value={editCategory}
                        onChange={(e) => setEditCategory(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="row g-3 mb-3">
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">
                        Precio (CLP) *
                      </label>
                      <input
                        type="number"
                        min="1"
                        className="form-control form-control-sm"
                        value={editPrice}
                        onChange={(e) => setEditPrice(e.target.value)}
                        required
                      />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">
                        Cantidad / Stock *
                      </label>
                      <input
                        type="number"
                        min="0"
                        className="form-control form-control-sm"
                        value={editStock}
                        onChange={(e) => setEditStock(e.target.value)}
                        required
                      />
                    </div>
                  </div>

                  <div className="mb-3">
                    <label className="form-label small fw-semibold">
                      Descripción
                    </label>
                    <textarea
                      rows={3}
                      className="form-control form-control-sm"
                      value={editDesc}
                      onChange={(e) => setEditDesc(e.target.value)}
                      placeholder="Describe el producto, especificaciones, garantía..."
                    />
                  </div>

                  <div className="mb-2">
                    <label className="form-label small fw-semibold">
                      Imágenes del producto (mín. 1, máx. {MAX_IMAGES}) *
                    </label>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      className="form-control form-control-sm"
                      onChange={handleEditImagesChange}
                      disabled={editImages.length >= MAX_IMAGES}
                    />
                    <div className="form-text">
                      Imágenes actuales: <strong>{editImages.length}</strong> /{" "}
                      {MAX_IMAGES} (la primera imagen será la portada)
                    </div>

                    {editImages.length > 0 && (
                      <div className="d-flex flex-wrap gap-2 mt-2">
                        {editImages.map((imgSrc, idx) => (
                          <div
                            key={idx}
                            className="position-relative border rounded p-1 bg-light"
                          >
                            <img
                              src={imgSrc}
                              alt={`Imagen ${idx + 1}`}
                              style={{
                                width: "76px",
                                height: "76px",
                                objectFit: "cover",
                              }}
                            />
                            {idx === 0 && (
                              <span
                                className="badge bg-dark position-absolute bottom-0 start-0"
                                style={{ fontSize: "9px" }}
                              >
                                Portada
                              </span>
                            )}
                            <button
                              type="button"
                              className="btn btn-danger btn-sm position-absolute top-0 end-0 py-0 px-1"
                              style={{ fontSize: "10px", lineHeight: 1.2 }}
                              onClick={() => handleRemoveEditImage(idx)}
                              aria-label="Quitar imagen"
                              title="Quitar imagen"
                            >
                              ✕
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="modal-footer">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={closeEditModal}
                    disabled={savingEdit}
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="btn btn-danger btn-sm fw-bold"
                    disabled={savingEdit}
                  >
                    {savingEdit ? "Guardando cambios..." : "Guardar Cambios"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: PEDIDOS */}
      {activeTab === "pedidos" && (
        <div className="card border-0 shadow-sm">
          <div className="card-header bg-white fw-bold">
            Pedidos Registrados
          </div>
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0 small">
              <thead className="table-light">
                <tr>
                  <th>ID Pedido</th>
                  <th>Cliente</th>
                  <th>Fecha</th>
                  <th>Total</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {pedidos.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-center text-muted py-4">
                      Aún no hay pedidos registrados.
                    </td>
                  </tr>
                ) : (
                  pedidos.map((ped) => (
                    <tr key={ped.id}>
                      <td className="font-monospace">{ped.id.slice(0, 8)}</td>
                      <td>
                        <div className="fw-bold">{ped.clienteNombre}</div>
                        <div className="text-muted">{ped.clienteCorreo}</div>
                      </td>
                      <td>{formatDateTime(ped.fecha)}</td>
                      <td className="fw-bold text-danger">
                        ${(ped.total || 0).toLocaleString("es-CL")}
                      </td>
                      <td>
                        <select
                          className="form-select form-select-sm"
                          style={{ maxWidth: "150px" }}
                          value={ped.estado || "Pendiente"}
                          onChange={(e) =>
                            handleUpdateOrderStatus(ped.id, e.target.value)
                          }
                        >
                          <option value="Pendiente">Pendiente</option>
                          <option value="Pagado">Pagado</option>
                          <option value="En preparación">En preparación</option>
                          <option value="Enviado">Enviado</option>
                          <option value="Entregado">Entregado</option>
                          <option value="Cancelado">Cancelado</option>
                        </select>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: BANNER DE INICIO */}
      {activeTab === "inicio" && (
        <div className="card border-0 shadow-sm">
          <div className="card-header bg-black text-white fw-bold">
            🖼️ Configurar Banner Principal e Imágenes Rotativas
          </div>
          <div className="card-body">
            <form onSubmit={handleSaveHeroConfig}>
              <div className="row g-3 mb-3">
                <div className="col-md-4">
                  <label className="form-label small fw-semibold">
                    Etiqueta superior (Badge)
                  </label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    value={heroBadge}
                    onChange={(e) => setHeroBadge(e.target.value)}
                    placeholder="Setup Pro 2026"
                  />
                </div>
                <div className="col-md-5">
                  <label className="form-label small fw-semibold">
                    Título principal *
                  </label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    value={heroTitle}
                    onChange={(e) => setHeroTitle(e.target.value)}
                    required
                  />
                </div>
                <div className="col-md-3">
                  <label className="form-label small fw-semibold">
                    Cambio cada (segundos)
                  </label>
                  <input
                    type="number"
                    min={2}
                    max={60}
                    className="form-control form-control-sm"
                    value={heroInterval}
                    onChange={(e) => setHeroInterval(e.target.value)}
                  />
                </div>
              </div>

              <div className="row g-3 mb-3">
                <div className="col-md-8">
                  <label className="form-label small fw-semibold">
                    Descripción
                  </label>
                  <textarea
                    rows={2}
                    className="form-control form-control-sm"
                    value={heroSubtitle}
                    onChange={(e) => setHeroSubtitle(e.target.value)}
                  />
                </div>
                <div className="col-md-4">
                  <label className="form-label small fw-semibold">
                    Texto del botón
                  </label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    value={heroCtaText}
                    onChange={(e) => setHeroCtaText(e.target.value)}
                  />
                </div>
              </div>

              <div className="mb-3">
                <label className="form-label small fw-semibold">
                  Imágenes rotativas del banner (hasta {MAX_IMAGES})
                </label>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="form-control form-control-sm"
                  onChange={handleHeroImagesChange}
                  disabled={heroImages.length >= MAX_IMAGES}
                />
                <div className="form-text">
                  Si subes 2 o más imágenes, irán rotando automáticamente cada{" "}
                  <strong>
                    {Math.max(2, parseInt(heroInterval, 10) || 8)} segundos
                  </strong>{" "}
                  en Inicio.
                </div>

                {heroImages.length > 0 && (
                  <div className="d-flex flex-wrap gap-2 mt-2">
                    {heroImages.map((imgSrc, idx) => (
                      <div
                        key={idx}
                        className="position-relative border rounded p-1 bg-light"
                      >
                        <img
                          src={imgSrc}
                          alt={`Slide ${idx + 1}`}
                          style={{
                            width: "96px",
                            height: "64px",
                            objectFit: "cover",
                          }}
                        />
                        <button
                          type="button"
                          className="btn btn-danger btn-sm position-absolute top-0 end-0 py-0 px-1"
                          style={{ fontSize: "10px", lineHeight: 1.2 }}
                          onClick={() => handleRemoveHeroImage(idx)}
                          aria-label="Quitar imagen"
                          title="Quitar imagen"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="submit"
                className="btn btn-danger btn-sm fw-bold px-4"
                disabled={savingHero}
              >
                {savingHero ? "Guardando..." : "Guardar Banner de Inicio"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* TAB 5: HISTORIAL DE SESIONES (SOLO ADMIN1) */}
      {activeTab === "sesiones" && esAdmin1 && (
        <div className="card border-0 shadow-sm">
          <div className="card-header bg-white fw-bold">
            Auditoría de Ingresos y Salidas (sesiones_usuarios)
          </div>
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0 small">
              <thead className="table-light">
                <tr>
                  <th>Usuario</th>
                  <th>Rol</th>
                  <th>Entrada</th>
                  <th>Salida</th>
                  <th>Duración</th>
                </tr>
              </thead>
              <tbody>
                {sesiones.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-center text-muted py-4">
                      No hay registros de sesiones todavía.
                    </td>
                  </tr>
                ) : (
                  sesiones.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <div className="fw-bold">{s.nombre}</div>
                        <div className="text-muted">{s.correo}</div>
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            s.rol === "ADMIN1"
                              ? "bg-danger"
                              : s.rol === "ADMIN2"
                              ? "bg-warning text-dark"
                              : "bg-secondary"
                          }`}
                        >
                          {s.rol}
                        </span>
                      </td>
                      <td>{formatDateTime(s.entradaAt)}</td>
                      <td>
                        {s.salidaAt ? (
                          formatDateTime(s.salidaAt)
                        ) : (
                          <span className="badge bg-success">Activa</span>
                        )}
                      </td>
                      <td>{formatDuration(s.duracionSegundos)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminDashboardView;