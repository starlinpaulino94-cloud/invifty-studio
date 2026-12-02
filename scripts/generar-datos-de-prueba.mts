/**
 * GENERA supabase/datos-de-prueba.sql
 * ====================================
 * El SQL con los datos inventados del entorno de pruebas sale del código
 * (src/lib/datos-de-prueba.ts) para que nunca se quede viejo respecto a los
 * formularios y las invitaciones. Se ejecuta en la terminal, dentro de la
 * carpeta del proyecto:
 *
 *   npm run datos-de-prueba
 *
 * y deja el archivo escrito. Una prueba automática falla si el archivo
 * commiteado no coincide con lo que genera el código: si cambias algo que lo
 * afecte, regenera y commitea. Requiere Node 22.6 o superior.
 */
import { writeFileSync } from "node:fs";
import { sqlDatosDePrueba } from "../src/lib/datos-de-prueba.ts";

const destino = new URL("../supabase/datos-de-prueba.sql", import.meta.url);
writeFileSync(destino, sqlDatosDePrueba());
console.log("✅ supabase/datos-de-prueba.sql actualizado.");
