import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http } from "msw";
import { afterEach, describe, expect, it } from "vitest";
import App from "../src/App.jsx";
import { useAuthStore } from "../src/stores/authStore.js";
import { useCommunityStore } from "../src/stores/communityStore.js";
import { envelope, server } from "./server.js";

/**
 * Al cambiar solo la búsqueda de la URL a
 * el armazón no debe mandar el scroll al principio. El efecto
 * de restauración solo salta con cambio de ruta o en un `POP`.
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

const SECOND = { ...ISSUE, id_issue: 12, title: "Portal sin cerradura" };

function seed() {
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
}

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

describe("regresión: scroll del maestro-detalles", () => {
  it("seleccionar en la cola no reinicia el scroll de la página", async () => {
    const user = userEvent.setup();
    seed();
    server.use(
      http.get("*/api/v1/issues/communities/1", () =>
        envelope({
          issues: [ISSUE, SECOND],
          page: 1,
          limit: 20,
          total: 2,
          total_pages: 1,
        }),
      ),
    );
    window.history.pushState({}, "", "/issues");
    render(<App />);

    const queue = await screen.findByRole("list", {
      name: "Cola priorizada de incidencias",
    });
    // El montaje ya puede haber tocado el scroll: se limpia el mock
    // para medir solo lo que provoca la selección.
    window.scrollTo.mockClear();

    await user.click(within(queue).getByRole("link", { name: /Portal sin cerradura/ }));

    expect(window.location.search).toContain("issue=12");
    expect(window.scrollTo).not.toHaveBeenCalledWith(0, 0);
    expect(
      await screen.findByRole("heading", { level: 2, name: "Portal sin cerradura" }),
    ).toBeInTheDocument();
  });
});
