/**
 * ACUERDO DE USO CON LAS AGENCIAS Y AVISO AL CLIENTE FINAL — edítalos AQUÍ
 * ========================================================================
 * ⚠️ APAGADOS A PROPÓSITO. Los textos son un BORRADOR (docs/agencias-privacidad-y-acuerdo.md,
 * tarjeta 0.5) que un abogado debe revisar y completar antes de ponerse en uso. Obligar a
 * una agencia a aceptar —o mostrarle al cliente— un texto sin revisar sería peor que no
 * tenerlo. Cuando el texto esté aprobado y SIN llaves {…}:
 *   1. completa los campos entre llaves de abajo;
 *   2. sube VERSION_ACUERDO (cada cambio pide aceptar de nuevo);
 *   3. cambia ACUERDO_REQUERIDO y/o AVISO_CLIENTE_ACTIVO a true.
 * Una prueba impide encenderlos mientras queden llaves sin completar.
 */

/** ¿La agencia tiene que aceptar el acuerdo para entrar a su portal? */
export const ACUERDO_REQUERIDO = false;

/** ¿Se le muestra al cliente final el aviso de que la agencia verá el avance de su pedido? */
export const AVISO_CLIENTE_ACTIVO = false;

/** Sube este número cada vez que cambie el texto: las agencias deberán aceptar de nuevo. */
export const VERSION_ACUERDO = "0.1-borrador";

/** {agencia} se reemplaza por el nombre de la agencia. */
export const CLAUSULAS_ACUERDO: { titulo: string; texto: string }[] = [
  { titulo: "1. Qué es", texto: "Invifty Studio le da a {agencia} («la Agencia») acceso a un portal para ver y controlar las invitaciones digitales que vende con apoyo de Invifty Studio («Invifty»)." },
  { titulo: "2. Cupos y precios", texto: "La Agencia compra paquetes de invitaciones por plan al precio acordado con Invifty. Cada invitación gasta un cupo del plan correspondiente cuando Invifty confirma el pago del cliente y envía el formulario. La Agencia fija libremente el precio al que vende a sus clientes; Invifty lo registra solo para calcular sus ganancias. Los cupos no caducan. Un cupo se devuelve solo si el pedido se cancela antes de que Invifty empiece el diseño." },
  { titulo: "3. Datos de los clientes finales", texto: "La Agencia solo verá los datos indicados en el portal (nombre, evento, fecha, plan, estado y enlace de la invitación). Se compromete a usarlos únicamente para atender a sus propios clientes de Invifty; a no copiarlos, venderlos ni cederlos; a no contactar, para ofrecerles servicios propios o de terceros, a clientes que llegaron por otra agencia o directamente a Invifty; y a no intentar acceder a datos de otras agencias ni a información que el portal no le muestre." },
  { titulo: "4. Confidencialidad", texto: "Los precios, condiciones comerciales, informes y cualquier información del portal son confidenciales, también después de terminar la relación." },
  { titulo: "5. Accesos", texto: "Las credenciales son personales. La Agencia responde por el uso que hagan sus colaboradores y debe avisar de inmediato si sospecha que alguien ajeno entró a su cuenta. Invifty puede suspender un acceso por seguridad." },
  { titulo: "6. Soporte", texto: "Para ayudarla, el equipo de Invifty puede ver el portal tal como lo ve la Agencia, en solo lectura. Estos accesos quedan registrados." },
  { titulo: "7. Aviso a los clientes", texto: "La Agencia entiende que Invifty informa a cada cliente final que la Agencia verá el avance de su pedido." },
  { titulo: "8. Terminación", texto: "Cualquiera de las partes puede terminar la relación con aviso por escrito. Al terminar: el acceso al portal se desactiva en la fecha acordada; la Agencia deja de ver datos de clientes; los cupos pagados y no usados se resuelven según lo que las partes acuerden por escrito {completar: devolución, uso durante X días o pérdida}; y los pedidos en curso se terminan y entregan." },
  { titulo: "9. Cambios", texto: "Invifty puede actualizar este acuerdo avisando por escrito con anticipación; seguir usando el portal significa aceptar la nueva versión." },
  { titulo: "10. Ley aplicable", texto: "República Dominicana. {completar tribunales o arbitraje con el abogado}." },
];

/** Aviso corto que ve el cliente final cuando llegó por una agencia. {agencia} = su nombre. */
export const AVISO_CLIENTE =
  "Esta invitación la gestiona Invifty Studio para {agencia}. Tu agencia podrá ver el nombre, la fecha y el avance de tu pedido, pero no tus fotos, las respuestas de tu formulario ni tus pagos a Invifty. Si quieres ver, corregir o eliminar tus datos, escríbenos a {correo de contacto de Invifty}.";
