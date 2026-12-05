import type { Reporter } from "@playwright/test/reporter";

class AuditReporter implements Reporter {
  onEnd(): void {
    process.stdout.write(
      "[ios-axe] Pabeigts. Skatīt e2e/ios-axe/.artifacts/audit-results.json\n",
    );
  }
}

export default AuditReporter;