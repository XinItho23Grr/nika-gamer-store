import React from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Navbar({ cartCount }: { cartCount: number }) {
  const { user, userData, role, logout } = useAuth();
  const navigate = useNavigate();

  const hasAdmin1Role = (r?: string | null) => r === "ADMIN1" || r === "ADMIN";
  const hasAdmin2Role = (r?: string | null) => r === "ADMIN2" || r === "VENDEDOR";

  const isAdmin1 = hasAdmin1Role(role);
  const isAdmin2 = hasAdmin2Role(role);
  const hasAdminPanel = isAdmin1 || isAdmin2;

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <nav className="navbar navbar-expand-lg navbar-dark bg-black border-bottom border-secondary sticky-top">
      <div className="container">
        <Link className="navbar-brand fw-bold text-white" to="/">
          NIKA GAMER STORE
        </Link>

        <button
          className="navbar-toggler"
          type="button"
          data-bs-toggle="collapse"
          data-bs-target="#navbarNav"
          aria-controls="navbarNav"
          aria-expanded="false"
          aria-label="Toggle navigation"
        >
          <span className="navbar-toggler-icon"></span>
        </button>

        <div className="collapse navbar-collapse" id="navbarNav">
          <ul className="navbar-nav me-auto gap-2 my-2 my-lg-0">
            <li className="nav-item">
              <NavLink
                to="/"
                className={({ isActive }) =>
                  `btn btn-sm ${isActive ? 'btn-danger' : 'btn-outline-light'}`
                }
              >
                Inicio
              </NavLink>
            </li>
            <li className="nav-item">
              <NavLink
                to="/productos"
                className={({ isActive }) =>
                  `btn btn-sm ${isActive ? 'btn-danger' : 'btn-outline-light'}`
                }
              >
                Productos
              </NavLink>
            </li>
            <li className="nav-item">
              <NavLink
                to="/contacto"
                className={({ isActive }) =>
                  `btn btn-sm ${isActive ? 'btn-danger' : 'btn-outline-light'}`
                }
              >
                Contacto
              </NavLink>
            </li>
            {hasAdminPanel && (
              <li className="nav-item">
                <NavLink
                  to="/admin"
                  className={({ isActive }) =>
                    `btn btn-sm fw-bold ${isActive ? 'btn-warning text-dark' : 'btn-outline-warning'}`
                  }
                >
                  {isAdmin1 ? 'Panel Admin1' : 'Panel Admin2'}
                </NavLink>
              </li>
            )}
          </ul>

          <ul className="navbar-nav ms-auto align-items-lg-center gap-2">
            <li className="nav-item">
              <Link
                to="/carrito"
                className="btn btn-outline-light btn-sm position-relative"
              >
                🛒 Carrito
                {cartCount > 0 && (
                  <span className="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-danger">
                    {cartCount}
                  </span>
                )}
              </Link>
            </li>

            {user ? (
              <li className="nav-item dropdown ms-lg-2">
                <button
                  className="btn btn-secondary btn-sm dropdown-toggle fw-bold"
                  type="button"
                  data-bs-toggle="dropdown"
                  aria-expanded="false"
                >
                  👤 {userData?.nombre || user.email} ({role})
                </button>
                <ul className="dropdown-menu dropdown-menu-end shadow">
                  <li className="dropdown-header fw-bold text-dark">
                    Correo: {user.email}
                  </li>
                  {userData?.run && (
                    <li className="dropdown-header text-muted small">
                      RUN: {userData.run}
                    </li>
                  )}
                  <li><hr className="dropdown-divider" /></li>
                  <li>
                    <button
                      className="dropdown-item text-danger fw-bold d-flex align-items-center gap-2"
                      onClick={handleLogout}
                    >
                      🚪 Cerrar Sesión
                    </button>
                  </li>
                </ul>
              </li>
            ) : (
              <li className="nav-item d-flex gap-2">
                <NavLink
                  to="/login"
                  className={({ isActive }) =>
                    `btn btn-sm ${isActive ? 'btn-danger' : 'btn-outline-light'}`
                  }
                >
                  Iniciar Sesión
                </NavLink>
                <NavLink
                  to="/registro"
                  className={({ isActive }) =>
                    `btn btn-sm ${isActive ? 'btn-danger' : 'btn-light text-dark fw-bold'}`
                  }
                >
                  Registro
                </NavLink>
              </li>
            )}
          </ul>
        </div>
      </div>
    </nav>
  );
}