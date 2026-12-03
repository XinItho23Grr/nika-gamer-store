import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "../../firebase/config";

export interface InicioSlideConfig {
  badge?: string;
  title?: string;
  subtitle?: string;
  ctaText?: string;
  ctaLink?: string;
  promoBannerText?: string;
  promoPillText?: string;
  promoBannerSubtext?: string;
  sectionTitle?: string;
  sectionSubtitle?: string;
  images: string[];
  intervalSeconds?: number;
}

const DEFAULT_INICIO_CONFIG: InicioSlideConfig = {
  badge: "Setup Pro 2026",
  title: "Equipa tu Estación Gamer",
  subtitle:
    "Los mejores componentes, periféricos mecánicos y tarjetas gráficas con envío rápido a todo Chile.",
  ctaText: "¡Ver productos!",
  ctaLink: "/productos",
  promoBannerText: "¡COMPRA EN NIKA GAMER STORE!. Y APROVECHA EL",
  promoPillText: "Envío Rápido",
  promoBannerSubtext:
    "EN PRODUCTOS SELECCIONADOS Y CON TODO MEDIO DE PAGO",
  sectionTitle: "Arma tu setup ideal en Nika Gamer Store",
  sectionSubtitle:
    "Explora nuestras categorías destacadas y lleva tu rendimiento al siguiente nivel.",
  images: [],
  intervalSeconds: 8,
};

const CATEGORIAS_CIRCULARES = [
  { label: "Tarjetas Video", icon: "🎮", to: "/productos?categoria=Tarjetas%20Video" },
  { label: "Teclados", icon: "⌨️", to: "/productos?categoria=Teclados" },
  { label: "Mouse", icon: "🖱️", to: "/productos?categoria=Mouse" },
  { label: "Monitores", icon: "🖥️", to: "/productos?categoria=Monitores" },
  { label: "Gabinetes", icon: "🖳", to: "/productos?categoria=Gabinetes" },
  { label: "Refrigeración", icon: "❄️", to: "/productos?categoria=Refrigeraci%C3%B3n" },
  { label: "Almacenamiento", icon: "💾", to: "/productos?categoria=Almacenamiento" },
  { label: "Ofertas", icon: "⚡", to: "/productos?ofertas=1" },
];

export const InicioView: React.FC = () => {
  const [config, setConfig] = useState<InicioSlideConfig>(DEFAULT_INICIO_CONFIG);
  const [activeIndex, setActiveIndex] = useState<number>(0);

  useEffect(() => {
    const ref = doc(db, "configuracion", "inicio");
    const unsub = onSnapshot(
      ref,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<InicioSlideConfig>;
          const imgs = Array.isArray(data.images)
            ? data.images.filter(
                (img): img is string => typeof img === "string" && img.length > 0
              )
            : [];
          setConfig({
            badge: data.badge ?? DEFAULT_INICIO_CONFIG.badge,
            title: data.title ?? DEFAULT_INICIO_CONFIG.title,
            subtitle: data.subtitle ?? DEFAULT_INICIO_CONFIG.subtitle,
            ctaText: data.ctaText ?? DEFAULT_INICIO_CONFIG.ctaText,
            ctaLink: data.ctaLink ?? DEFAULT_INICIO_CONFIG.ctaLink,
            promoBannerText:
              data.promoBannerText ?? DEFAULT_INICIO_CONFIG.promoBannerText,
            promoPillText:
              data.promoPillText ?? DEFAULT_INICIO_CONFIG.promoPillText,
            promoBannerSubtext:
              data.promoBannerSubtext ?? DEFAULT_INICIO_CONFIG.promoBannerSubtext,
            sectionTitle:
              data.sectionTitle ?? DEFAULT_INICIO_CONFIG.sectionTitle,
            sectionSubtitle:
              data.sectionSubtitle ?? DEFAULT_INICIO_CONFIG.sectionSubtitle,
            images: imgs,
            intervalSeconds:
              typeof data.intervalSeconds === "number" && data.intervalSeconds >= 2
                ? data.intervalSeconds
                : 8,
          });
          setActiveIndex(0);
        } else {
          setConfig(DEFAULT_INICIO_CONFIG);
        }
      },
      (err) => {
        console.error("Error cargando configuración de Inicio:", err);
      }
    );

    return () => unsub();
  }, []);

  useEffect(() => {
    if (config.images.length <= 1) return;

    const delayMs = (config.intervalSeconds || 8) * 1000;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % config.images.length);
    }, delayMs);

    return () => window.clearInterval(timer);
  }, [config.images.length, config.intervalSeconds]);

  const hasImages = config.images.length > 0;

  return (
    <div className="py-2">
      {/* 1. Cintillo promocional superior */}
      <div className="bg-dark text-white rounded-3 px-3 py-2 mb-3 shadow-sm">
        <div className="d-flex flex-wrap align-items-center justify-content-center gap-2 small text-center">
          <span className="fw-bold text-uppercase">
            {config.promoBannerText || DEFAULT_INICIO_CONFIG.promoBannerText}
          </span>
          <span className="badge bg-danger px-3 py-1 rounded-2 fw-bold fs-6">
            {config.promoPillText || DEFAULT_INICIO_CONFIG.promoPillText}
          </span>
          <span className="fw-semibold text-uppercase text-light opacity-75">
            {config.promoBannerSubtext || DEFAULT_INICIO_CONFIG.promoBannerSubtext}
          </span>
        </div>
      </div>

      {/* 2. Banner Principal con rotación hacia la izquierda e imagen completa */}
      <div
        className="position-relative overflow-hidden rounded-4 shadow-sm mb-4 p-4 p-md-5 text-white"
        style={{
          backgroundColor: "#1b1f24",
          minHeight: "380px",
        }}
      >
        {hasImages && (
          <div
            className="position-absolute top-0 start-0 w-100 h-100 d-flex"
            style={{
              transform: `translateX(-${activeIndex * 100}%)`,
              transition: "transform 0.75s cubic-bezier(0.22, 1, 0.36, 1)",
              zIndex: 0,
            }}
          >
            {config.images.map((imgSrc, idx) => (
              <div
                key={idx}
                className="w-100 h-100 flex-shrink-0 d-flex align-items-center justify-content-center p-2 p-md-3"
                style={{ minWidth: "100%" }}
              >
                <img
                  src={imgSrc}
                  alt={`Banner ${idx + 1}`}
                  className="rounded-3"
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "contain",
                    objectPosition: "center",
                  }}
                />
              </div>
            ))}
          </div>
        )}

        {/* Sombra suave solo en el sector del texto para no ocultar el resto de la imagen */}
        <div
          className="position-absolute top-0 start-0 w-100 h-100"
          style={{
            background: hasImages
              ? "linear-gradient(90deg, rgba(20,23,27,0.78) 0%, rgba(20,23,27,0.35) 52%, rgba(20,23,27,0.05) 100%)"
              : "#212529",
            zIndex: 1,
            pointerEvents: "none",
          }}
        />

        <div
          className="position-relative py-md-2"
          style={{ zIndex: 2, maxWidth: "520px" }}
        >
          {config.badge && (
            <span className="badge bg-danger px-3 py-2 rounded-2 fw-semibold mb-3">
              {config.badge}
            </span>
          )}

          <h1 className="display-5 fw-bold mb-3">
            {config.title || DEFAULT_INICIO_CONFIG.title}
          </h1>

          <p className="fs-5 text-light opacity-75 mb-4">
            {config.subtitle || DEFAULT_INICIO_CONFIG.subtitle}
          </p>

          <Link
            to={config.ctaLink || "/productos"}
            className="btn btn-light text-dark fw-bold px-4 py-2 rounded-3 shadow-sm"
          >
            {config.ctaText || DEFAULT_INICIO_CONFIG.ctaText}
          </Link>
        </div>

        {/* Indicadores inferiores estilo puntos */}
        {config.images.length > 1 && (
          <div
            className="position-absolute bottom-0 start-50 translate-middle-x d-flex gap-2 pb-3"
            style={{ zIndex: 2 }}
          >
            {config.images.map((_, idx) => (
              <button
                key={idx}
                type="button"
                aria-label={`Ir a imagen ${idx + 1}`}
                onClick={() => setActiveIndex(idx)}
                className={`btn p-0 rounded-circle border-0 ${
                  idx === activeIndex ? "bg-danger" : "bg-light bg-opacity-75"
                }`}
                style={{
                  width: "10px",
                  height: "10px",
                  transition: "background-color 0.25s ease",
                }}
              />
            ))}
          </div>
        )}
      </div>

      {/* 3. Título centrado de campaña y barra de íconos circulares */}
      <div className="text-center mb-4 pt-2">
        <h2 className="h3 fw-bold text-dark mb-1">
          {config.sectionTitle || DEFAULT_INICIO_CONFIG.sectionTitle}
        </h2>
        <p className="text-muted small mb-0">
          {config.sectionSubtitle || DEFAULT_INICIO_CONFIG.sectionSubtitle}
        </p>
      </div>

      <div className="bg-white rounded-4 shadow-sm px-3 py-4 mb-4">
        <div className="row g-3 justify-content-center">
          {CATEGORIAS_CIRCULARES.map((item, idx) => (
            <div
              key={idx}
              className="col-4 col-sm-3 col-md-2 col-lg text-center"
            >
              <Link
                to={item.to}
                className="text-decoration-none d-flex flex-column align-items-center gap-2"
              >
                <div
                  className="rounded-circle bg-danger text-white d-flex align-items-center justify-content-center shadow-sm fs-3"
                  style={{
                    width: "68px",
                    height: "68px",
                    transition: "transform 0.2s ease",
                  }}
                >
                  {item.icon}
                </div>
                <span className="small fw-semibold text-dark">
                  {item.label}
                </span>
              </Link>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default InicioView;