import CalendarIcon from "../../../assets/calendar.svg?react";
import GymIcon from "../../../assets/spaces/gym.svg?react";
import KitchenIcon from "../../../assets/spaces/kitchen.svg?react";
import PadellIcon from "../../../assets/spaces/padel.svg?react";
import PoolIcon from "../../../assets/spaces/pool.svg?react";
import RoomIcon from "../../../assets/spaces/room.svg?react";

/**
 * Icono local de un espacio del catálogo.
 *
 * El catálogo de la API no trae icono: se deduce del nombre y, si no
 * hay coincidencia, se usa el genérico de sala. Sin fuentes externas.
 *
 * @param {string} [name] - Nombre del espacio.
 * @returns {typeof PadellIcon} Componente SVG del icono.
 */
export function getSpaceIcon(name) {
  const key = String(name ?? "").toLowerCase();
  if (key.includes("pádel") || key.includes("padel") || key.includes("tenis")) {
    return PadellIcon;
  }
  if (key.includes("gourmet") || key.includes("cocina") || key.includes("sala")) {
    return KitchenIcon;
  }
  if (key.includes("piscina") || key.includes("pool")) return PoolIcon;
  if (
    key.includes("gimnasio") ||
    key.includes("sauna") ||
    key.includes("fitness")
  ) {
    return GymIcon;
  }
  return RoomIcon;
}

/**
 * Icono del encabezado de la sección de espacios.
 *
 * @returns {typeof CalendarIcon} Componente SVG del calendario.
 */
export function getCalendarIcon() {
  return CalendarIcon;
}
