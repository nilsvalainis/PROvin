# Production deploy / rollback

## Pazīmes

- Pēc squash merge uz `main`: GitHub Actions CI sarkans vai Vercel production **Error**.
- `https://provin.lv` 5xx, admin `/admin` nestrādā, Stripe webhook 5xx.
- Klienti redz veco versiju, bet jaunais deploy "Ready" ar kļūdām runtime logā.

## Pirmās 5 min

1. GitHub → pēdējais commit uz `main` (kas tikko sapludināts).
2. Vercel → **Deployments** → production saistīts ar `main` HEAD.
3. **Nedarīt** atkārtotu merge, kamēr nav skaidrs, vai problēma ir būvē vai runtime.

## Diagnoze

| Temats | Avots repozitorijā |
| --- | --- |
| Deploy plūsma (jauns darbs → PR → squash) | `.cursor/rules/git-branch-pr-merge.mdc` |
| Vercel būvē tikai `main` un `pakete/*` | `scripts/vercel-ignore-build.sh`, noteikums 19.11.2026 tajā pašā rule |
| PR pārbaude bez Vercel preview uz `feat/` | tas pats rule (CI: vitest + `next build`) |
| Env pēc deploy | `DEPLOY.md` Redeploy |
| Relay / listings | Ja mainīts `relay/` vai `provin-listings` - atsevišķs releja deploy (rule: `VAJAG RELEJA DEPLOY`) |

**Nav** detalizēta "Instant Rollback" SOP markdown repozitorijā - tikai Vercel UI un git revert.

## Labošana

1. **Ātra kļūda kodā:** jauns zars no `origin/main`, minimāls fix, PR, squash (`.cursor/rules/git-branch-pr-merge.mdc`).
2. **Atgriezties pie vecās versijas:** Vercel → Deployments → iepriekšējais **production** deploy → Promote/Rollback (Vercel produkts) - **NEZINĀMS - jāpārbauda Nils**, vai komanda lieto tikai šo vai arī `git revert` + jauns merge.
3. **Git revert:** `git revert <squash-sha>` uz jauna zara, PR uz `main` - drošs audits trail.

## Pārbaude pēc labošanas

No `.cursor/rules/git-branch-pr-merge.mdc` un `CLAUDE.md`:

1. GitHub Checks uz `main` - CI zaļš (vitest, `next build`).
2. Vercel **production** deploy statuss **Ready** / success (ne tikai preview).
3. HTTP probes (no komandas prakses):
   - `https://provin.lv/lv` - 200
   - `https://demo.provin.lv` - 200 (B2B)
   - `https://provin.lv/admin` - ielādes lapa (ar auth)
4. Ja mainīts maksājumu ceļš: Stripe webhook test notikums (`DEPLOY.md:69`).

Cloud aģents **nedrīkst** pats sapludināt vai rollback bez operatora (rule: aģents atver PR, Nils merge).

## Ko nedrīkst

- Push uz jau sapludinātu `feat/…` zaru (`git-branch-pr-merge.mdc`).
- Mainīt Production env "uz minūti" bez ieraksta, kas jāatgriež.
- Ignorēt relay deploy, ja kļūda ir `csdd-relay.provin.lv`, bet mainīts tikai `relay/`.

## Atvērtie jautājumi

- Vai ir obligāts `pakete/YYYY-MM-DD` kopplūsmas deploy? Rule apraksta modeli - **Nils** izlemj katru reizi.
- Vai `request_rollback` API ir komandā lietots? **Nav dokumentēts** repozitorijā - NEZINĀMS.