// V3: the default dashboard shows 4 numbers + "needs action". Suites that check the section cards switch every card on
// for a user first (restoreDefaults() clears it again at the end).
export async function showAllDashboard(service, username) {
  const { data } = await service.from("users").select("id").eq("username", username).single();
  await service.from("user_prefs").upsert({ user_id: data.id, dashboard: { order: [], hidden: [], collapsed: [], bottom: [] }, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
}
