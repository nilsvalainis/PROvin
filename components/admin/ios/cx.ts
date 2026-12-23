import s from "./ios.module.css";

export const cx = (...a: Array<string | false | null | undefined>) => a.filter(Boolean).join(" ");
export { s as iosStyles };
