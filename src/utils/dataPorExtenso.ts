/** "2026-12-13" → "Domingo, 13 de dezembro de 2026". */
export function dataPorExtenso(data: string): string {
  // Meio-dia evita que o fuso horário empurre a data para o dia anterior
  const texto = new Date(`${data}T12:00:00`).toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}
