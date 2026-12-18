import { act, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { http } from "msw";
import { afterEach, describe, expect, it } from "vitest";
import IssuesView from "../src/views/user/issues/IssuesView.jsx";
import { useAuthStore } from "../src/stores/authStore.js";
import { useCommunityStore } from "../src/stores/communityStore.js";
import { envelope, server } from "./server.js";

/**
 * Presupuesto de tiempo de render para la vista con
 * más carga (cola larga). El umbral es generoso a propósito:
 * detecta regresiones groseras (bucles, refetchs en cadena) sin
 * volverse inestable en máquinas lentas.
 */

const ISSUE = {
  id_issue: 1,
  id_community: 1,
  id_user: 7,
  title: "Incidencia de prueba",
  description: "Descripción de prueba.",
  category: "PLUMBING",
  priority: "MEDIUM",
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

describe("rendimiento (presupuesto de render)", () => {
  it("la cola de100 incidencias se pinta en menos de2 segundos", async () => {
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
    const incidencias = Array.from({ length: 100 }, (_, index) => ({
      ...ISSUE,
      id_issue: index + 1,
      title: `Incidencia ${index + 1}`,
    }));
    server.use(
      http.get("*/api/v1/issues/communities/1", () =>
        envelope({
          issues: incidencias,
          page: 1,
          limit: 100,
          total: 100,
          total_pages: 1,
        }),
      ),
    );

    const inicio = performance.now();
    render(
      <MemoryRouter initialEntries={["/issues"]}>
        <IssuesView />
      </MemoryRouter>,
    );
    await screen.findByRole("list", { name: "Cola priorizada de incidencias" });
    const transcurrido = performance.now() - inicio;

    expect(transcurrido).toBeLessThan(2000);
  });
});
