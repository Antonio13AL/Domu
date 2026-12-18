import { StrictMode } from "react";
import { act, cleanup, render, screen } from "@testing-library/react";
import { http } from "msw";
import { afterEach, describe, expect, it } from "vitest";
import App from "../src/App.jsx";
import { useAuthStore } from "../src/stores/authStore.js";
import { useCommunityStore } from "../src/stores/communityStore.js";
import { envelope, server } from "./server.js";

/**
 * La sesión restaurada al arrancar debe reponer la membresía, o cualquier
 * carga directa de `/issues` caería en «Sin comunidad asignada».
 * Se monta en `StrictMode` para cubrir además el doble efecto del listado.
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

describe("regresión: sesión restaurada", () => {
  it("hydrate repone la membresía y la cola carga en StrictMode", async () => {
    // Estado que deja el arranque con un token persistido.
    act(() => {
      useAuthStore.setState({
        token: "token-restaurado",
        user: { id_user: 7, name: "Ana", surname: "Prueba", role: "NEIGHBOR" },
        status: "authenticated",
        error: null,
      });
    });
    server.use(
      http.get("*/api/v1/auth/me", () =>
        envelope({
          user: {
            id_user: 7,
            name: "Ana",
            surname: "Prueba",
            email: "ana@prueba.es",
            role: "NEIGHBOR",
            id_community: 1,
            housing: "3-B",
            is_active: true,
          },
          communities: [
            { id_community: 1, name: "Comunidad de prueba", city: "Madrid", housing: "3-B" },
          ],
        }),
      ),
      http.get("*/api/v1/issues/communities/1", () =>
        envelope({ issues: [ISSUE], page: 1, limit: 20, total: 1, total_pages: 1 }),
      ),
    );

    // Revalidación de arranque.
    await act(async () => {
      await useAuthStore.getState().hydrate();
    });
    expect(useCommunityStore.getState().membership?.id_community).toBe(1);

    window.history.pushState({}, "", "/issues");
    render(
      <StrictMode>
        <App />
      </StrictMode>,
    );

    expect(
      await screen.findByRole("list", { name: "Cola priorizada de incidencias" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Sin comunidad asignada")).toBeNull();

    // El resumen del panel también debe completarse en StrictMode: el
    // primer intento inmediato se cancela al remontar y, sin rearmar
    // el marcador, la fila de indicadores se quedaría eterna en el esqueleto.
    cleanup();
    window.history.pushState({}, "", "/");
    render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
    expect(
      await screen.findByRole("heading", { name: "Sin datos todavía" }),
    ).toBeInTheDocument();
  });
});
