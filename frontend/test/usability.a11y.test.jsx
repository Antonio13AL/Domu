import axe from "axe-core";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http } from "msw";
import { afterEach, describe, expect, it } from "vitest";
import App from "../src/App.jsx";
import ToastHost from "../src/components/layout/ToastHost.jsx";
import { useAuthStore } from "../src/stores/authStore.js";
import { useCommunityStore } from "../src/stores/communityStore.js";
import { envelope, server } from "./server.js";

/**
 * La vista principal del módulo debe ser accesible
 * y navegable con el teclado.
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

describe("usabilidad del listado", () => {
  it("no tiene violaciones axe y se navega con el teclado", async () => {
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
      http.get("*/api/v1/issues/communities/1", () =>
        envelope({ issues: [ISSUE], page: 1, limit: 20, total: 1, total_pages: 1 }),
      ),
    );
    window.history.pushState({}, "", "/issues");
    const { container } = render(
      <>
        <App />
        <ToastHost />
      </>,
    );
    await screen.findByRole("list", { name: "Cola priorizada de incidencias" });

    // Accesibilidad: cero violaciones (reglas de página fuera).
    document.documentElement.lang = "es";
    const { violations } = await axe.run(container, {
      resultTypes: ["violations"],
      rules: {
        "landmark-one-main": { enabled: false },
        "meta-viewport": { enabled: false },
      },
    });
    expect(violations).toEqual([]);

    // Tabulador y atajos.
    await user.tab();
    expect(document.activeElement).toHaveTextContent(
      "Saltar al contenido principal",
    );
    fireEvent.keyDown(document, { key: "f", metaKey: true });
    expect(document.activeElement).toHaveAttribute("id", "issues-search");
  });
});
