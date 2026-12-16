// Pure keyboard-navigation helpers for Navbar menus

/**
 * Computes the next focusable item index for vertical menu keyboard navigation.
 * Supports ArrowDown, ArrowUp, Home, and End.
 */
export function getNextMenuIndex(currentIndex, key, totalItems) {
  if (!totalItems || totalItems <= 0) return -1;

  switch (key) {
    case "ArrowDown":
      return currentIndex < 0 ? 0 : (currentIndex + 1) % totalItems;
    case "ArrowUp":
      return currentIndex <= 0 ? totalItems - 1 : currentIndex - 1;
    case "Home":
      return 0;
    case "End":
      return totalItems - 1;
    default:
      return currentIndex;
  }
}
