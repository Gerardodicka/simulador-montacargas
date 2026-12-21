// DICKA · Clave de administración compartida por las funciones con datos personales (CURP, fotos, matriz).
// Vale la contraseña del tablero (TABLERO_EJECUTIVO_CLAVE) o la de administrador (ADMIN_MATRIZ_KEY), configuradas en Netlify.
// Si ninguna existe, todo se rechaza (falla cerrado): los datos personales nunca quedan abiertos por falta de configuración.
import { createHash, timingSafeEqual } from "node:crypto";

const h = s => createHash("sha256").update(String(s)).digest();
const igual = (a, b) => timingSafeEqual(h(a), h(b));

// La clave llega en el cuerpo ({ clave }) o en la cabecera x-dicka-clave (para GET, sin ponerla en la URL)
export function claveRecibida(req, body) {
  return (body && typeof body.clave === "string" && body.clave) || req.headers.get("x-dicka-clave") || "";
}

// → "ok" | "sin_clave_configurada" | "clave_incorrecta"
export function revisarClave(env, dada) {
  const validas = [env.TABLERO_EJECUTIVO_CLAVE, env.ADMIN_MATRIZ_KEY].filter(Boolean);
  if (!validas.length) return "sin_clave_configurada";
  if (!dada) return "clave_incorrecta";
  return validas.some(v => igual(v, dada)) ? "ok" : "clave_incorrecta";
}

export const estadoClave = r => (r === "sin_clave_configurada" ? 503 : 401);
