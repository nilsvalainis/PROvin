import { describe, expect, it } from "vitest";
import { isAllowlistedPushEndpoint, isValidPushSubscriptionInput } from "@/lib/admin-push-endpoint-allowlist";

describe("push endpoint allowlist", () => {
  const keys = { p256dh: "k", auth: "a" };

  it("ļauj zināmos servisus un windows/apple apakšdomenus", () => {
    expect(isValidPushSubscriptionInput("https://fcm.googleapis.com/fcm/send/ZZ999", keys)).toBe(true);
    expect(isValidPushSubscriptionInput("https://updates.push.services.mozilla.com/wpush/v2/ZZ999", keys)).toBe(true);
    expect(isValidPushSubscriptionInput("https://bn1.notify.windows.com/w/?token=ZZ999", keys)).toBe(true);
    expect(isValidPushSubscriptionInput("https://web.push.apple.com/ZZ999", keys)).toBe(true);
    expect(isValidPushSubscriptionInput("https://push.apple.com/ZZ999", keys)).toBe(true);
  });

  it("noraida patvaļīgu https hostu", () => {
    expect(isAllowlistedPushEndpoint("https://evil.example/collect")).toBe(false);
    expect(isValidPushSubscriptionInput("https://evil.example/collect", keys)).toBe(false);
    expect(isValidPushSubscriptionInput("http://fcm.googleapis.com/x", keys)).toBe(false);
  });
});