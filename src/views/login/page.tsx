import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";

export const LoginView: React.FC = () => {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [emailInput, setEmailInput] = useState("");
  const [passwordInput, setPasswordInput] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    const email = emailInput.trim().toLowerCase();
    const password = passwordInput.trim();

    if (!email || !password) {
      setErrorMsg("Debes ingresar tu correo electrónico y contraseña.");
      return;
    }

    try {
      setLoading(true);
      await login(email, password);
      navigate("/productos");
    } catch (err: any) {
      if (
        err?.code === "auth/invalid-credential" ||
        err?.code === "auth/user-not-found" ||
        err?.code === "auth/wrong-password"
      ) {
        setErrorMsg("Correo electrónico o contraseña incorrectos. Inténtalo nuevamente.");
      } else if (err?.code === "auth/invalid-email") {
        setErrorMsg("El formato del correo electrónico no es válido.");
      } else {
        setErrorMsg("No se pudo iniciar sesión. Intenta nuevamente.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="row justify-content-center py-4">
      <div className="col-md-5">
        <div className="card shadow-sm p-4 bg-white border-0">
          <h2 className="h4 fw-bold text-center mb-4">🔐 Iniciar Sesión en Nika Gamer</h2>

          {errorMsg && <div className="alert alert-danger text-center">{errorMsg}</div>}

          <form onSubmit={handleLogin}>
            <div className="mb-3">
              <label className="form-label fw-semibold">Correo electrónico</label>
              <input
                type="email"
                className="form-control"
                required
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="Ej: usuario@correo.cl"
              />
              <div className="form-text">Ingresa el correo registrado en tu cuenta de Nika Gamer.</div>
            </div>

            <div className="mb-3">
              <label className="form-label fw-semibold">Contraseña</label>
              <input
                type="password"
                className="form-control"
                required
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="Ingresa tu contraseña"
              />
            </div>

            <button
              type="submit"
              className="btn btn-danger w-100 fw-bold mt-2"
              disabled={loading}
            >
              {loading ? "Ingresando..." : "Ingresar"}
            </button>
          </form>

          <div className="text-center mt-3">
            <small className="text-muted">
              ¿No tienes cuenta?{" "}
              <Link
                to="/registro"
                className="btn btn-link p-0 text-danger text-decoration-none fw-semibold"
              >
                Regístrate aquí
              </Link>
            </small>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LoginView;