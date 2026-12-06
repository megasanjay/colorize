/**
 * Details about the player's device, sent with a score. Only the browser
 * knows these, so the server stores them as reported.
 */
export const getDeviceInfo = () => ({
  screenWidth: window.screen.width,
  screenHeight: window.screen.height,
  viewportWidth: window.innerWidth,
  viewportHeight: window.innerHeight,
  pixelRatio: window.devicePixelRatio,
  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  language: navigator.language,
  touchPoints: navigator.maxTouchPoints,
  coarsePointer: window.matchMedia("(pointer: coarse)").matches,
});
