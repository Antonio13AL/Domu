import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http } from "msw";
import { afterEach, describe, expect, it } from "vitest";
import App from "../src/App.jsx";
import ToastHost from "../src/components/layout/ToastHost.jsx";
import { useAuthStore } from "../src/stores/authStore.js";
import { useCommunityStore } from "../src/stores/communityStore.js";
import { envelope, server } from "./server.js";

/**
 * El alta de incidencias de punta a punta —
 * validación, llamada a la API, toast de confirmación y vuelta al
 * listado con la cola cargada.
 */

const ISSUE = {
  id_issue: 11,
  id_community: 1,
  id_user: 7,
  title: "Fuga en el rellano",
  description: "Gotera junto al portal.",
  category: "PLUMBING",
  priority: "HIGH",
  status: "PENDING",
  location: null,
  assigned_technician: null,
  resolved_at: null,
  created_at: "2026-12-01T10:00:00",
  updated_at: "2026-12-01T10:00:00",
};

afterEach(() => {
  act(() => {
    useAuthStore.setState({
      token: null,
      user: null,
      status: "idle",
      error: null,
    });
    useCommunityStore.getState().reset();
  });
  localStorage.clear();
});

describe("integración: alta de incidencias", () => {
  it("da de alta una incidencia y vuelve a la cola con el aviso", async () => {
    const user = userEvent.setup();
    act(() => {
      useAuthStore.setState({
        token: "token-de-prueba",
        user: { id_user: 7, name: "Ana", surname: "Prueba", role: "NEIGHBOR" },
        status: "authenticated",
        error: null,
      });
      useCommunityStore.getState().setMembership({
        id_community: 1,
        housing: "3-B",
        role: "NEIGHBOR",
      });
    });
    server.use(
      http.post("*/api/v1/issues/communities/1", () =>
        envelope({ issue: { id_issue: 42, status: "PENDING" } }, 201),
      ),
      http.get("*/api/v1/issues/communities/1", () =>
        envelope({ issues: [ISSUE], page: 1, limit: 20, total: 1, total_pages: 1 }),
      ),
    );
    window.history.pushState({}, "", "/issues/new");
    render(
      <>
        <App />
        <ToastHost />
      </>,
    );

    await user.type(await screen.findByLabelText(/^Título/), "Fuga en el rellano");
    await user.type(screen.getByLabelText(/^Descripción/), "Gotera junto al portal.");
    await user.click(screen.getByRole("button", { name: "Crear incidencia" }));

    expect(await screen.findByText("Incidencia #42 creada")).toBeInTheDocument();
    expect(
      await screen.findByRole("list", { name: "Cola priorizada de incidencias" }),
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe("/issues");
  });
});
