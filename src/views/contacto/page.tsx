import React, { useEffect, useState } from "react";
import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import { db } from "../../firebase/config";
import { useAuth } from "../../context/AuthContext";

export const ContactoView: React.FC = () => {
  const { user, userData } = useAuth();

  const [nombre, setNombre] = useState<string>("");
  const [correo, setCorreo] = useState<string>("");
  const [mensaje, setMensaje] = useState<string>("");
  const [mensajeEnviado, setMensajeEnviado] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [enviando, setEnviando] = useState<boolean>(false);

  useEffect(() => {
    if (userData?.nombre && !nombre) {
      setNombre(userData.nombre);
    }
    const correoActual = userData?.correo || user?.email || "";
    if (correoActual && !correo) {
      setCorreo(correoActual);
    }
  }, [user, userData]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setMensajeEnviado(false);

    if (!nombre.trim() || !correo.trim() || !mensaje.trim()) {
      setErrorMsg("Por favor completa todos los campos del formulario.");
      return;
    }

    try {
      setEnviando(true);
      await addDoc(collection(db, "mensajes"), {
        nombre: nombre.trim(),
        correo: correo.trim().toLowerCase(),
        mensaje: mensaje.trim(),
        uid: user?.uid ?? null,
        estado: "PENDIENTE",
        creadoEn: serverTimestamp(),
      });

      setMensajeEnviado(true);
      setMensaje("");
    } catch (err) {
      console.error("Error al enviar mensaje a Firestore:", err);
      setErrorMsg("No se pudo enviar tu consulta. Intenta nuevamente.");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="row justify-content-center py-3">
      <div className="col-md-7">
        <div className="card shadow-sm p-4 bg-white border-0">
          <h2 className="h4 fw-bold mb-3">📩 Contáctanos</h2>

          {mensajeEnviado && (
            <div className="alert alert-success">
              ¡Mensaje enviado con éxito! Nos pondremos en contacto pronto.
            </div>
          )}

          {errorMsg && (
            <div className="alert alert-danger" role="alert">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <div className="mb-3">
              <label className="form-label fw-semibold">Nombre</label>
              <input
                type="text"
                className="form-control"
                required
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                placeholder="Tu nombre completo"
              />
            </div>

            <div className="mb-3">
              <label className="form-label fw-semibold">Correo Electrónico</label>
              <input
                type="email"
                className="form-control"
                required
                value={correo}
                onChange={(e) => setCorreo(e.target.value)}
                placeholder="correo@ejemplo.cl"
              />
            </div>

            <div className="mb-3">
              <label className="form-label fw-semibold">Mensaje o Consulta</label>
              <textarea
                className="form-control"
                rows={4}
                required
                value={mensaje}
                onChange={(e) => setMensaje(e.target.value)}
                placeholder="Escribe tu consulta sobre componentes, stock o pedidos..."
              ></textarea>
            </div>

            <button
              type="submit"
              className="btn btn-danger w-100 fw-bold"
              disabled={enviando}
            >
              {enviando ? "Enviando..." : "Enviar Consulta"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

export default ContactoView;
