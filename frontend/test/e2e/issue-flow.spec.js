import { expect, test } from "@playwright/test";

/**
 * E2E del flujo de incidencias contra el backend real.
 */

test("login → cola → selección → ficha completa", async ({ page, baseURL }) => {
  const disponible = await page.request
    .get(`${baseURL}/api/v1/health`)
    .then((response) => response.ok())
    .catch(() => false);
  test.skip(!disponible, `el backend no responde en ${baseURL}`);

  await page.goto("/login");
  await page.fill("#login-email", "vecino1@domu.es");
  await page.fill("#login-password", "Vecino1234!");
  await page.click('button[type="submit"]');
  await page.waitForURL((url) => !url.pathname.includes("/login"));

  await page.goto("/issues");
  const cola = page.getByRole("list", { name: "Cola priorizada de incidencias" });
  await expect(cola).toBeVisible();

  // Selecciona un registro distinto del primero.
  const segunda = cola.locator("li a").nth(1);
  await segunda.click();
  await expect(page).toHaveURL(/issue=\d+/);

  // La cabecera de la ficha lleva a la ruta de detalle completa.
  await page.getByRole("link", { name: "Ver ficha completa" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Detalle de incidencia" }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/issues\/\d+/);
  await expect(page.getByText("ID INCIDENCIA")).toBeVisible();
});
