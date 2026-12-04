/**
 * Builds a public shareable link to a tournament's published fixtures & draw.
 */
export const getTournamentShareUrl = (
  tournamentId: string,
  category?: string,
  boardNumber?: number
): string => {
  if (typeof window === 'undefined') {
    const base = `?tournament=${encodeURIComponent(tournamentId)}`;
    return boardNumber ? `${base}&board=${boardNumber}` : base;
  }
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('tournament', tournamentId);
  if (category) {
    url.searchParams.set('category', category);
  }
  if (boardNumber && boardNumber > 0) {
    url.searchParams.set('board', String(boardNumber));
  }
  return url.toString();
};

/**
 * Copies text to clipboard with an iframe-safe fallback using execCommand.
 */
export const copyTextToClipboard = async (text: string): Promise<boolean> => {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below when Clipboard API is restricted inside an iframe
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    const copied = document.execCommand('copy');
    document.body.removeChild(textarea);
    return copied;
  } catch {
    return false;
  }
};
