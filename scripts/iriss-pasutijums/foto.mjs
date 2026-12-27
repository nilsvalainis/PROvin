/** Zīmēti auto foto (SVG) ekrānu uzņēmumiem - nekādu īstu attēlu un ārēju pieprasījumu. */
export function foto(n) {
  const h = (n * 47) % 360;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480"><rect width="640" height="300" fill="hsl(${(h + 200) % 360} 18% 82%)"/><rect y="300" width="640" height="180" fill="#8d9096"/><path d="M70 330q5-60 70-70l70-70q15-15 40-15h150q25 0 42 18l58 62q70 8 78 45l4 45q0 15-16 15H84q-14 0-14-30z" fill="hsl(${h} 32% 42%)"/><path d="M225 200h90v58h-148zM330 200h72q12 0 20 9l46 49H330z" fill="#dfe7ee"/><g fill="#1d1f23"><circle cx="180" cy="358" r="46"/><circle cx="470" cy="358" r="46"/></g><g fill="#b9bdc4"><circle cx="180" cy="358" r="22"/><circle cx="470" cy="358" r="22"/></g></svg>`;
}
/** Playwright: visi foto.example.test pieprasījumi saņem zīmējumu, pārējie ārējie - bloķēti. */
export async function drawPhotos(ctx) {
  await ctx.route((u) => !["localhost", "127.0.0.1"].includes(u.hostname), (r) => {
    const m = r.request().url().match(/foto\.example\.test(?:\/|%2F)(\d+)-(\d)/i);
    return m ? r.fulfill({ contentType: "image/svg+xml", body: foto(Number(m[1]) + Number(m[2]) * 3) }) : r.abort();
  });
}
