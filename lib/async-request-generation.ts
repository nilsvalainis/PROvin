/** Vai async atbilde ir novecojusi (ja ģenerācija ir mainījusies pēc pieprasījuma sākuma). */
export function isStaleAsyncGeneration(requestGen: number, liveGen: number): boolean {
  return requestGen !== liveGen;
}