import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { doc, setDoc } from "firebase/firestore";
import { useAuth, UserRole } from "../../context/AuthContext";
import { db } from "../../firebase/config";

// Calcula el Dígito Verificador chileno (Algoritmo Módulo 11)
const calcularDv = (cuerpo: string): string => {
  const cuerpoLimpio = cuerpo.replace(/\D/g, "").trim();
  let suma = 0;
  let multiplo = 2;

  for (let i = cuerpoLimpio.length - 1; i >= 0; i--) {
    suma += parseInt(cuerpoLimpio.charAt(i), 10) * multiplo;
    multiplo = multiplo === 7 ? 2 : multiplo + 1;
  }

  const dvEsperadoNum = 11 - (suma % 11);
  return dvEsperadoNum === 11
    ? "0"
    : dvEsperadoNum === 10
    ? "K"
    : dvEsperadoNum.toString();
};

// Validación de RUT Chileno (Algoritmo Módulo 11)
const validarRut = (cuerpo: string, dv: string): boolean => {
  const cuerpoLimpio = cuerpo.replace(/\D/g, "").trim();
  if (!/^[0-9]+$/.test(cuerpoLimpio) || cuerpoLimpio.length < 7) return false;

  const dvIngresado = dv.trim().toUpperCase();
  if (!/^[0-9K]$/.test(dvIngresado)) return false;

  return calcularDv(cuerpoLimpio) === dvIngresado;
};

// Generador de ID Único: Iniciales del Nombre/Apellido + Cuerpo del RUT
const generarIdUsuario = (nombreCompleto: string, cuerpoRut: string): string => {
  const partesNombre = nombreCompleto.trim().split(/\s+/).filter(Boolean);
  const primerNombre = partesNombre[0] || "";
  const primerApellido = partesNombre[1] || "";

  const iniciales = (
    (primerNombre.charAt(0) || "") + (primerApellido.charAt(0) || "")
  ).toUpperCase();

  const cuerpoLimpio = cuerpoRut.replace(/\D/g, "").trim();
  return `${iniciales}${cuerpoLimpio}`;
};

export const RegistroView: React.FC = () => {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    nombre: "",
    rutCuerpo: "",
    rutDv: "0",
    correo: "",
    password: "",
    confirmPassword: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [idGenerado, setIdGenerado] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setIdGenerado(null);

    const cuerpoLimpio = formData.rutCuerpo.replace(/\D/g, "").trim();
    const dvLimpio = formData.rutDv.trim().toUpperCase();

    if (!validarRut(cuerpoLimpio, dvLimpio)) {
      if (cuerpoLimpio.length < 7) {
        setErrorMsg("El cuerpo del RUT debe tener al menos 7 dígitos.");
      } else {
        const dvEsperado = calcularDv(cuerpoLimpio);
        setErrorMsg(
          `El RUT ${cuerpoLimpio}-${dvLimpio} no es válido (para ese número el DV correcto es "${dvEsperado}").`
        );
      }
      return;
    }

    if (formData.password.length < 6) {
      setErrorMsg("La contraseña debe tener al menos 6 caracteres.");
      return;
    }

    if (formData.password !== formData.confirmPassword) {
      setErrorMsg("La contraseña y su confirmación no coinciden.");
      return;
    }

    const correoLimpio = formData.correo.trim().toLowerCase();
    const nombreLimpio = formData.nombre.trim();
    const rutCompleto = `${cuerpoLimpio}-${dvLimpio}`;
    const userId = generarIdUsuario(nombreLimpio, cuerpoLimpio);

    // ADMINISTRADOR ÚNICO DESIGNADO: HH20059232
    const ID_ADMIN_DESIGNADO = "HH20059232";
    const rolUsuario: UserRole =
      userId === ID_ADMIN_DESIGNADO ? "ADMIN1" : "CLIENTE";

    try {
      setLoading(true);
      const cred = await register(
        correoLimpio,
        formData.password,
        nombreLimpio,
        rutCompleto,
        rolUsuario
      );

      await setDoc(
        doc(db, "usuarios", cred.user.uid),
        {
          codigoUsuario: userId,
        },
        { merge: true }
      );

      setIdGenerado(userId);
      setTimeout(() => {
        navigate("/productos");
      }, 1200);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === "auth/email-already-in-use") {
        setErrorMsg("Ese correo electrónico ya está registrado.");
      } else if (code === "auth/invalid-email") {
        setErrorMsg("El formato del correo electrónico no es válido.");
      } else if (code === "auth/weak-password") {
        setErrorMsg("La contraseña debe tener al menos 6 caracteres.");
      } else {
        setErrorMsg("No se pudo registrar la cuenta. Intenta nuevamente.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="row justify-content-center py-4">
      <div className="col-md-6">
        <div className="card shadow-sm p-4 bg-white border-0">
          <h2 className="h4 fw-bold text-center mb-4">
            📝 Crear Cuenta en Nika Gamer
          </h2>

          {idGenerado && (
            <div className="alert alert-success text-center">
              ¡Cuenta creada! Tu ID asignado es <strong>{idGenerado}</strong>.
              Redirigiendo...
            </div>
          )}

          {errorMsg && (
            <div className="alert alert-danger text-center">{errorMsg}</div>
          )}

          <form onSubmit={handleSubmit}>
            <div className="mb-3">
              <label className="form-label fw-semibold">Nombre Completo</label>
              <input
                type="text"
                className="form-control"
                required
                value={formData.nombre}
                onChange={(e) =>
                  setFormData({ ...formData, nombre: e.target.value })
                }
                placeholder="Ej: Nombre Apellido"
              />
            </div>

            {/* RUT con Selector Desplegable de DV */}
            <div className="mb-3">
              <label className="form-label fw-semibold">
                RUT (Sin puntos ni guion)
              </label>
              <div className="input-group">
                <input
                  type="text"
                  className="form-control"
                  required
                  maxLength={8}
                  value={formData.rutCuerpo}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      rutCuerpo: e.target.value.replace(/\D/g, ""),
                    })
                  }
                  placeholder="Ej: 12345678"
                />
                <span className="input-group-text fw-bold">-</span>
                <select
                  className="form-select text-center fw-bold"
                  style={{ maxWidth: "80px" }}
                  value={formData.rutDv}
                  onChange={(e) =>
                    setFormData({ ...formData, rutDv: e.target.value })
                  }
                >
                  <option value="0">0</option>
                  <option value="1">1</option>
                  <option value="2">2</option>
                  <option value="3">3</option>
                  <option value="4">4</option>
                  <option value="5">5</option>
                  <option value="6">6</option>
                  <option value="7">7</option>
                  <option value="8">8</option>
                  <option value="9">9</option>
                  <option value="K">K</option>
                </select>
              </div>
              <div className="form-text">
                Selecciona tu dígito verificador en la casilla pequeña (0-9 o K).
              </div>
            </div>

            <div className="mb-3">
              <label className="form-label fw-semibold">
                Correo Electrónico
              </label>
              <input
                type="email"
                className="form-control"
                required
                value={formData.correo}
                onChange={(e) =>
                  setFormData({ ...formData, correo: e.target.value })
                }
                placeholder="correo@ejemplo.cl"
              />
              <div className="form-text">
                Este correo será tu credencial de inicio de sesión.
              </div>
            </div>

            {/* Contraseña */}
            <div className="mb-3">
              <label className="form-label fw-semibold">Contraseña</label>
              <div className="input-group">
                <input
                  type={showPassword ? "text" : "password"}
                  className="form-control"
                  required
                  minLength={6}
                  value={formData.password}
                  onChange={(e) =>
                    setFormData({ ...formData, password: e.target.value })
                  }
                  placeholder="Mínimo 6 caracteres"
                />
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={
                    showPassword ? "Ocultar contraseña" : "Mostrar contraseña"
                  }
                  title={
                    showPassword ? "Ocultar contraseña" : "Mostrar contraseña"
                  }
                >
                  {showPassword ? "👁" : "︶"}
                </button>
              </div>
            </div>

            {/* Confirmar Contraseña */}
            <div className="mb-3">
              <label className="form-label fw-semibold">
                Confirmar Contraseña
              </label>
              <div className="input-group">
                <input
                  type={showConfirmPassword ? "text" : "password"}
                  className={`form-control ${
                    formData.confirmPassword.length > 0 &&
                    formData.password !== formData.confirmPassword
                      ? "is-invalid"
                      : ""
                  }`}
                  required
                  minLength={6}
                  value={formData.confirmPassword}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      confirmPassword: e.target.value,
                    })
                  }
                  placeholder="Repite tu contraseña"
                />
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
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
                  {showConfirmPassword ? "👁" : "︶"}
                </button>
              </div>
              {formData.confirmPassword.length > 0 &&
                formData.password !== formData.confirmPassword && (
                  <div className="invalid-feedback d-block">
                    Las contraseñas no coinciden.
                  </div>
                )}
            </div>

            <button
              type="submit"
              className="btn btn-danger w-100 fw-bold mt-2"
              disabled={
                loading ||
                (formData.confirmPassword.length > 0 &&
                  formData.password !== formData.confirmPassword)
              }
            >
              {loading ? "Creando cuenta..." : "Registrarse"}
            </button>
          </form>

          <div className="text-center mt-3">
            <small className="text-muted">
              ¿Ya tienes cuenta?{" "}
              <Link
                to="/login"
                className="btn btn-link p-0 text-danger text-decoration-none fw-semibold"
              >
                Inicia sesión aquí
              </Link>
            </small>
          </div>
        </div>
      </div>
    </div>
  );
};

export default RegistroView;