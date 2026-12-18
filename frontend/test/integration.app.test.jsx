import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http } from "msw";
import { afterEach, describe, expect, it } from "vitest";
import App from "../src/App.jsx";
import ToastHost from "../src/components/layout/ToastHost.jsx";
import { useAuthStore } from "../src/stores/authStore.js";
import { useCommunityStore } from "../src/stores/communityStore.js";
import { envelope, server } from "./server.js";

/**
 * La aplicación completa con sus guards, su
 * armazón y la navegación real hasta la cola de incidencias.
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

describe("integración: arranque y navegación", () => {
  it("con sesión el armazón navega hasta la cola de incidencias", async () => {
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
        name: "Comunidad de prueba",
      });
    });
    server.use(
      http.get("*/api/v1/issues/communities/1", () =>
        envelope({ issues: [ISSUE], page: 1, limit: 20, total: 1, total_pages: 1 }),
      ),
    );
    window.history.pushState({}, "", "/");
    render(
      <>
        <App />
        <ToastHost />
      </>,
    );

    expect(
      await screen.findByRole("heading", { level: 1, name: /Hola, Ana/ }),
    ).toBeInTheDocument();

    const nav = screen.getByRole("navigation", { name: "Navegación principal" });
    await user.click(within(nav).getByRole("link", { name: "Incidencias" }));

    expect(
      await screen.findByRole("list", { name: "Cola priorizada de incidencias" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 1, name: "Gestión de Incidencias y Averías" }),
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe("/issues");
  });
});
