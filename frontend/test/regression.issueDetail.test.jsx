import { act, render, screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it } from "vitest";
import App from "../src/App.jsx";
import { useAuthStore } from "../src/stores/authStore.js";
import { useCommunityStore } from "../src/stores/communityStore.js";
import { server } from "./server.js";

/**
 * El `403` de lectura de una incidencia sale a `/403`
 * (OwnerGuard) en lugar de pintar el detalle ni el ErrorState —
 * el backend sigue siendo la autoridad y la vista no debe mostrar
 * una ficha a la que el usuario no tiene acceso.
 */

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

describe("regresión: ficha de incidencia", () => {
  it("un 403 de lectura navega a /403 en lugar del detalle", async () => {
    act(() => {
      useAuthStore.setState({
        token: "token-de-prueba",
        user: { id_user: 99, name: "Ana", surname: "Prueba", role: "NEIGHBOR" },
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
      http.get("*/api/v1/issues/11", () =>
        HttpResponse.json(
          { status: "error", error: { code: "FORBIDDEN", message: "No autorizado." } },
          { status: 403 },
        ),
      ),
    );
    window.history.pushState({}, "", "/issues/11");
    render(<App />);

    expect(
      await screen.findByRole("heading", { level: 1, name: "Acceso denegado" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("ID INCIDENCIA")).toBeNull();
  });
});
