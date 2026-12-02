import test from "node:test";
import assert from "node:assert/strict";

import { analizarRegalo } from "@/lib/bancos";
import { COLORES_VESTIMENTA, nombreDeColor, sanearColoresVestimenta } from "@/config/vestimenta";

/**
 * LA MESA DE REGALOS Y LA VESTIMENTA
 * ===================================
 * El cliente escribe lo de siempre; la invitación lo enseña mejor. Si el
 * análisis se equivoca, el invitado copia un número cortado: por eso lo que
 * no se entiende se deja como texto y nunca se inventa.
 */

test("una cuenta bancaria se reconoce: banco, número y titular", () => {
  const r = analizarRegalo({ titulo: "Cuenta Banreservas", detalle: "9600000000 · María Pérez" });
  assert.equal(r.tipo, "cuenta");
  assert.equal(r.banco?.id, "banreservas");
  assert.equal(r.numero, "9600000000");
  assert.equal(r.titular, "María Pérez");
});

test("el titular se entiende con «a nombre de» y con la cuenta delante o detrás", () => {
  assert.equal(analizarRegalo({ titulo: "Banco Popular", detalle: "Cuenta de ahorros 000-123456-7 a nombre de Lucas Herrera" }).titular, "Lucas Herrera");
  const r = analizarRegalo({ titulo: "BHD", detalle: "Camila Rodríguez - 31200000000" });
  assert.equal(r.numero, "31200000000");
  assert.equal(r.titular, "Camila Rodríguez");
  assert.equal(r.banco?.id, "bhd");
});

test("el número con guiones o espacios se conserva tal como se escribió", () => {
  assert.equal(analizarRegalo({ titulo: "Popular", detalle: "000-123456-7" }).numero, "000-123456-7");
  assert.equal(analizarRegalo({ titulo: "Popular", detalle: "9601 2345 67" }).numero, "9601 2345 67");
});

test("APAP no se confunde con Banco Popular", () => {
  assert.equal(analizarRegalo({ titulo: "Asociación Popular de Ahorros y Préstamos", detalle: "1234567890" }).banco?.id, "apap");
  assert.equal(analizarRegalo({ titulo: "APAP", detalle: "1234567890" }).banco?.id, "apap");
  assert.equal(analizarRegalo({ titulo: "Banco Popular Dominicano", detalle: "1234567890" }).banco?.id, "popular");
});

test("Zelle usa correo o teléfono como «número»", () => {
  const r = analizarRegalo({ titulo: "Zelle", detalle: "camila@correo.com" });
  assert.equal(r.banco?.id, "zelle");
  assert.equal(r.tipo, "cuenta");
  assert.equal(r.numero, "camila@correo.com");
});

test("una lista de regalos en la web es un enlace", () => {
  const r = analizarRegalo({ titulo: "Lista de regalos", detalle: "https://www.amazon.com/wedding/registry" });
  assert.equal(r.tipo, "enlace");
  assert.equal(r.url, "https://www.amazon.com/wedding/registry");
  assert.equal(r.banco?.id, "amazon");
});

test("lo que no se entiende se deja como texto: nada se inventa", () => {
  assert.equal(analizarRegalo({ titulo: "Sobres", detalle: "Habrá un buzón en la entrada" }).tipo, "texto");
  assert.equal(analizarRegalo({ titulo: "Algo", detalle: "12345" }).tipo, "texto", "5 cifras no son una cuenta");
  assert.equal(analizarRegalo({ titulo: "", detalle: "" }).tipo, "texto");
  assert.equal(analizarRegalo({ titulo: "Cuenta", detalle: "9600000000" }).banco, undefined, "sin pista no hay banco");
});

test("el tipo de cuenta se detecta", () => {
  assert.equal(analizarRegalo({ titulo: "Banreservas", detalle: "Ahorros 9600000000" }).tipoCuenta, "Ahorros");
  assert.equal(analizarRegalo({ titulo: "BHD corriente", detalle: "31200000000" }).tipoCuenta, "Corriente");
});

test("los colores de vestimenta se sanean: válidos, sin repetir y con tope", () => {
  assert.deepEqual(sanearColoresVestimenta(["#ffffff", "#FFFFFF", "rojo", "#12345", 5, "#c9a24a"]), ["#FFFFFF", "#C9A24A"]);
  assert.deepEqual(sanearColoresVestimenta("no"), []);
  const muchos = Array.from({ length: 30 }, (_, i) => `#${(i + 16).toString(16).padStart(2, "0")}0000`);
  assert.equal(sanearColoresVestimenta(muchos).length, 10);
});

test("la paleta de vestimenta tiene colores válidos y con nombre", () => {
  for (const c of COLORES_VESTIMENTA) assert.match(c.hex, /^#[0-9A-F]{6}$/);
  assert.equal(nombreDeColor("#c9a24a"), "Dorado");
  assert.equal(nombreDeColor("#123456"), "#123456");
});

// ---- El detalle de la vestimenta en el formulario y en la invitación

import { derivarDatosInvitacion } from "@/lib/invitacion";
import { construirFormulario } from "@/config/formularios";
import type { TipoEvento } from "@/lib/tipos";

test("la vestimenta se pregunta en todos los eventos que preguntan el código, justo después del estilo", () => {
  const eventos: TipoEvento[] = ["boda", "xv_anos", "cumpleanos", "baby_shower", "bautizo", "graduacion", "empresarial", "otro"];
  for (const e of eventos) {
    const bloques = construirFormulario(e, "esencial");
    const conCodigo = bloques.findIndex((b) => b.preguntas.some((p) => p.id === "dress_code"));
    const ves = bloques.findIndex((b) => b.id === "vestimenta");
    if (conCodigo < 0) {
      assert.equal(ves, -1, `${e} no pregunta el código, no debe preguntar los colores`);
    } else {
      assert.equal(ves, conCodigo + 1, `${e}: «Qué ponerse» va después del estilo`);
      const colores = bloques[ves].preguntas.find((p) => p.id === "vestimenta_colores");
      assert.ok(colores?.multiple);
      assert.equal(colores?.opciones?.length, COLORES_VESTIMENTA.length);
    }
  }
});

test("los colores, el que se evita y la nota llegan a la invitación; un hex roto se descarta", () => {
  const { datos } = derivarDatosInvitacion(
    "boda",
    { vestimenta_colores: ["#c9a24a", "rojo", "#C9A24A", "#1F2F54"], vestimenta_evitar: "blanco", vestimenta_nota: "Calzado cómodo" },
    "18090000000",
    null
  );
  assert.deepEqual(datos.dressCodeDetalle, { colores: ["#C9A24A", "#1F2F54"], evitar: "blanco", nota: "Calzado cómodo" });
});

test("sin nada de vestimenta no se inventa el detalle", () => {
  const { datos } = derivarDatosInvitacion("boda", {}, "18090000000", null);
  assert.equal(datos.dressCodeDetalle, undefined);
});
