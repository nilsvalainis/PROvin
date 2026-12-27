/** Pārslēdz darba vidi (sīkdatne kā galvenes slēdzī AdminWorkspaceSwitch) un atgriež tās sākumu. */
export function switchAdminWorkspace(target: "pro" | "iriss"): string {
  document.cookie = `admin_ws=${target}; Path=/admin; Max-Age=31536000; SameSite=Lax`;
  return target === "pro" ? "/admin/pro" : "/admin/iriss";
}
