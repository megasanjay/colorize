/** One saved game with its rounds, pointer input and device details */
export default defineEventHandler(async (event): Promise<AdminGameDetail> => {
  requireAdmin(event);
  const id = getRouterParam(event, "id");

  const db = await useDb("read");
  const { rows } = await db.execute({
    sql: `SELECT ${ADMIN_GAME_COLUMNS}, accept_language, device, rounds, input
          FROM games WHERE id = ?`,
    args: [id ?? ""],
  });
  const row = rows[0];
  if (!row) {
    throw createError({ statusCode: 404, statusMessage: "Game not found" });
  }

  return {
    ...toAdminGame(row),
    acceptLanguage: textOrNull(row.accept_language),
    device: parseJson<Record<string, unknown>>(row.device),
    rounds: parseJson<AdminGameDetail["rounds"]>(row.rounds) ?? [],
    input: parseJson<AdminGameDetail["input"]>(row.input),
  };
});
