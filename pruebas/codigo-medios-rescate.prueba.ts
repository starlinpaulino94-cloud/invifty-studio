import test from "node:test";
import assert from "node:assert/strict";

import { rescatarMediosDePlantilla } from "@/lib/codigo-medios-servidor";

/**
 * Un almacenamiento y una base de mentira, con lo justo para el rescate:
 * qué archivos hay (`archivos`), qué invitaciones/plantillas usan cada id
 * (`usos`) y un registro de las copias hechas.
 */
function falso(opciones: {
  archivos: string[];
  invitaciones?: Record<string, string[]>; // id de medio → pedidos que lo usan
  plantillas?: Record<string, string[]>; // id de medio → plantillas que lo usan
}) {
  const archivos = new Set(opciones.archivos);
  const copias: { desde: string; hacia: string }[] = [];

  const tabla = (usos: Record<string, string[]> | undefined, columna: string) => ({
    select: () => {
      let id = "";
      let excluir = "";
      const q = {
        like: (_c: string, patron: string) => {
          id = patron.replace(/%|MEDIO_/g, "");
          return q;
        },
        neq: (_c: string, valor: string) => {
          excluir = valor;
          return q;
        },
        limit: async () => ({
          data: (usos?.[id] ?? []).filter((x) => x !== excluir).map((x) => ({ [columna]: x })),
        }),
      };
      return q;
    },
  });

  const admin = {
    from: (nombre: string) =>
      nombre === "invitaciones" ? tabla(opciones.invitaciones, "pedido_id") : tabla(opciones.plantillas, "id"),
    storage: {
      from: () => ({
        list: async (carpeta: string) => ({
          data: [...archivos]
            .filter((r) => r.startsWith(`${carpeta}/`) && !r.slice(carpeta.length + 1).includes("/"))
            .map((r) => ({ name: r.slice(carpeta.length + 1) })),
        }),
        copy: async (desde: string, hacia: string) => {
          if (!archivos.has(desde)) return { error: { message: "Object not found" } };
          archivos.add(hacia);
          copias.push({ desde, hacia });
          return { error: null };
        },
      }),
    },
  };
  return { admin: admin as never, copias, archivos };
}

const A = "6CFC0277E0FECE26";
const B = "39627CD5F5265C25";
const PLANTILLA = "7db08cb6-ad85-4bed-a91b-043afbc31d27";
const PEDIDO = "eee369eb-a6e8-4f8a-b90c-0a62cb0bb57f";

test("rescate: trae de la carpeta del pedido los archivos que la plantilla no tiene", async () => {
  const { admin, copias } = falso({
    archivos: [`${PEDIDO}/codigo/${A}`, `${PEDIDO}/codigo/${B}`],
    invitaciones: { [A]: [PEDIDO], [B]: [PEDIDO] },
  });
  const r = await rescatarMediosDePlantilla(admin, PLANTILLA, [A, B]);
  assert.deepEqual(r.copiados.sort(), [A, B].sort());
  assert.deepEqual(r.sinOrigen, []);
  assert.deepEqual(copias.map((c) => c.hacia).sort(), [`plantillas/${PLANTILLA}/${A}`, `plantillas/${PLANTILLA}/${B}`].sort());
});

test("rescate: no vuelve a copiar lo que ya está en la carpeta de la plantilla", async () => {
  const { admin, copias } = falso({
    archivos: [`plantillas/${PLANTILLA}/${A}`, `${PEDIDO}/codigo/${A}`],
    invitaciones: { [A]: [PEDIDO] },
  });
  const r = await rescatarMediosDePlantilla(admin, PLANTILLA, [A]);
  assert.deepEqual(r, { copiados: [], sinOrigen: [] });
  assert.equal(copias.length, 0);
});

test("rescate: si nadie usa el archivo, lo reporta como sin origen y no falla", async () => {
  const { admin, copias } = falso({ archivos: [] });
  const r = await rescatarMediosDePlantilla(admin, PLANTILLA, [A]);
  assert.deepEqual(r, { copiados: [], sinOrigen: [A] });
  assert.equal(copias.length, 0);
});

test("rescate: prueba con otra plantilla cuando ningún pedido lo tiene", async () => {
  const OTRA = "11111111-2222-3333-4444-555555555555";
  const { admin, copias } = falso({
    archivos: [`plantillas/${OTRA}/${A}`],
    plantillas: { [A]: [OTRA] },
  });
  const r = await rescatarMediosDePlantilla(admin, PLANTILLA, [A]);
  assert.deepEqual(r.copiados, [A]);
  assert.equal(copias[0].desde, `plantillas/${OTRA}/${A}`);
});

test("rescate: ignora ids que no son de archivo y repetidos", async () => {
  const { admin } = falso({ archivos: [] });
  const r = await rescatarMediosDePlantilla(admin, PLANTILLA, ["no-es-un-id", "%", A, A]);
  assert.deepEqual(r, { copiados: [], sinOrigen: [A] });
});
