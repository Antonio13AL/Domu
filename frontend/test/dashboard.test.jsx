import { MemoryRouter } from "react-router-dom";
import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import Dashboard from "../src/views/user/Dashboard.jsx";
import CommunityMetrics from "../src/views/user/dashboard/CommunityMetrics.jsx";
import KpiGrid from "../src/views/user/dashboard/KpiGrid.jsx";
import NextEvent from "../src/views/user/dashboard/NextEvent.jsx";
import QuickActions from "../src/views/user/dashboard/QuickActions.jsx";
import Welcome from "../src/views/user/dashboard/Welcome.jsx";
import { useAuthStore } from "../src/stores/authStore.js";

/**
 * Descomposición del panel: subcomponentes presentacionales
 * con props propias y `Dashboard` como orquestador delgado.
 */

const ANONYMOUS = { token: null, user: null, status: "idle", error: null };

const MEETING = {
  id_meeting: 7,
  date: "2026-12-15",
  start_time: "18:00:00",
  end_time: "19:30:00",
  title: "Asamblea vecinal",
};

const BOOKING = {
  id_booking: 3,
  space_name: "Salón de actos",
  booking_date: "2026-12-20",
  start_time: "10:00:00",
  end_time: "12:00:00",
};

const PRESIDENT_METRICS = {
  active_members: { total: 12, by_role: { NEIGHBOR: 10, PRESIDENT: 2 } },
  issues_by_status: { PENDING: 3, IN_PROGRESS: 2, RESOLVED: 5, REJECTED: 1 },
  bookings_by_status: { PENDING: 2, CONFIRMED: 4, CANCELLED: 1, REJECTED: 0 },
};

/** Fija una sesión de prueba para el orquestador (patrón de routes.test). */
function authenticate() {
  act(() => {
    useAuthStore.setState({
      token: "token-de-prueba",
      user: {
        id_user: 1,
        name: "Ana",
        surname: "Prueba",
        email: "ana@prueba.es",
        role: "NEIGHBOR",
      },
      status: "authenticated",
      error: null,
    });
  });
}

afterEach(() => {
  act(() => {
    useAuthStore.setState(ANONYMOUS);
  });
  localStorage.clear();
});

describe("Welcome", () => {
  // El bloque aporta el único h1 de la vista y la etiqueta de rol.
  it("muestra el saludo con el nombre y la etiqueta de rol", () => {
    render(<Welcome name="Ana" userRole="NEIGHBOR" />);

    expect(
      screen.getByRole("heading", { level: 1, name: "Hola, Ana" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Vecino")).toBeInTheDocument();
  });

  // Sin nombre (sesión sin `name`) la etiqueta de rol no se pinta.
  it("saluda en genérico sin nombre de usuario", () => {
    render(<Welcome userRole="PRESIDENT" />);

    expect(screen.getByRole("heading", { level: 1, name: "Hola" })).toBeInTheDocument();
    expect(screen.getByText("Presidente")).toBeInTheDocument();
  });
});

describe("KpiGrid", () => {
  // Rejilla de StatCards con los indicadores recibidos.
  it("renderiza una StatCard por indicador", () => {
    render(
      <KpiGrid
        items={[
          { id: "open", label: "Incidencias abiertas", value: 4 },
          { id: "votes", label: "Votaciones pendientes", value: 2, context: "sin responder" },
        ]}
      />,
    );

    expect(
      screen.getByRole("heading", { level: 2, name: "Indicadores" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Incidencias abiertas")).toBeInTheDocument();
    expect(screen.getByText("4")).toBeInTheDocument();
    expect(screen.getByText("sin responder")).toBeInTheDocument();
  });

  // Sin datos no hay sección (evita huecos en pantalla).
  it("no se renderiza sin indicadores", () => {
    const { container } = render(<KpiGrid items={[]} />);

    expect(container).toBeEmptyDOMElement();
  });
});

describe("NextEvent", () => {
  // Fechas formateadas con formatters.js (dd/MM/yyyy · HH:mm).
  it("muestra la próxima reunión y la próxima reserva con fechas formateadas", () => {
    render(<NextEvent meeting={MEETING} booking={BOOKING} />);

    expect(
      screen.getByRole("heading", { level: 2, name: "A continuación" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Asamblea vecinal")).toBeInTheDocument();
    expect(screen.getByText("15/12/2026 · 18:00 – 19:30")).toBeInTheDocument();
    expect(screen.getByText("Salón de actos")).toBeInTheDocument();
    expect(screen.getByText("20/12/2026 · 10:00 – 12:00")).toBeInTheDocument();
  });

  // Con ninguno de los dos eventos, la sección no se pinta.
  it("no se renderiza sin eventos", () => {
    const { container } = render(<NextEvent />);

    expect(container).toBeEmptyDOMElement();
  });
});

describe("CommunityMetrics", () => {
  // Estados y roles etiquetados en español (formatters.js).
  it("desglosa miembros, incidencias y reservas con etiquetas en español", () => {
    render(<CommunityMetrics metrics={PRESIDENT_METRICS} />);

    expect(
      screen.getByRole("heading", { level: 2, name: "Comunidad" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3, name: "Miembros activos" })).toBeInTheDocument();
    expect(screen.getByText("12")).toBeInTheDocument();
    expect(screen.getByText("Vecino: 10")).toBeInTheDocument();
    expect(screen.getByText("Presidente: 2")).toBeInTheDocument();
    expect(screen.getByText("Pendiente: 3")).toBeInTheDocument();
    expect(screen.getByText("Confirmada: 4")).toBeInTheDocument();
  });

  // Sin métricas (vecino o sin datos) no hay sección.
  it("no se renderiza sin métricas", () => {
    const { container } = render(<CommunityMetrics />);

    expect(container).toBeEmptyDOMElement();
  });
});

describe("QuickActions", () => {
  // Enlaces con su destino.
  it("renderiza un enlace por cada acción con su destino", () => {
    render(
      <MemoryRouter>
        <QuickActions
          actions={[
            { to: "/issues/new", label: "Reportar incidencia" },
            { to: "/bookings/new", label: "Reservar espacio" },
          ]}
        />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole("navigation", { name: "Accesos rápidos" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Reportar incidencia" }),
    ).toHaveAttribute("href", "/issues/new");
    expect(
      screen.getByRole("link", { name: "Reservar espacio" }),
    ).toHaveAttribute("href", "/bookings/new");
  });

  // Sin acciones no hay navegación.
  it("no se renderiza sin acciones", () => {
    const { container } = render(<QuickActions />);

    expect(container).toBeEmptyDOMElement();
  });
});

describe("Dashboard (orquestador)", () => {
  // La vista compone los bloques y conserva su h1 con la sesión.
  it("compone la bienvenida con la sesión y no pinta bloques sin datos", () => {
    authenticate();
    render(
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole("heading", { level: 1, name: "Hola, Ana" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Vecino")).toBeInTheDocument();
    // Sin datos de dashboardApi: ningún bloque intermedio.
    expect(screen.queryByRole("heading", { name: "Indicadores" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "A continuación" })).toBeNull();
    expect(screen.queryByRole("navigation", { name: "Accesos rápidos" })).toBeNull();
  });
});
