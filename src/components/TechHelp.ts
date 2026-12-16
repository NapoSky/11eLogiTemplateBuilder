import { getBaseUrl } from '../config';

export function techScreenshotGuide({ collapsible = true, language = 'en' }: { collapsible?: boolean; language?: 'en' | 'fr' } = {}): string {
  const example = `${getBaseUrl()}assets/tech/research-screenshot-example.webp`;
  const fr = language === 'fr';
  const mod = '<a href="https://ashdeuzofr.itch.io/foxhole-clean-icons-essential" target="_blank" rel="noopener noreferrer">Clean Icons Essential</a>';
  const title = fr ? 'Conseils pour une capture lisible' : 'Tips for a clear screenshot';
  const content = `<p>${fr ? `Gardez ${mod} à jour. Cadrez les lignes de Research en entier, avec leurs icônes de statut à droite.`
      : `Keep ${mod} up to date. Capture the full Research rows with their status icons on the right.`}</p>
    <a href="${example}" target="_blank" rel="noopener">
      <img src="${example}" loading="lazy"
        alt="${fr ? 'Ouvrir en grand l’exemple avec trois lignes de Research et leurs icônes de statut à droite.'
          : 'Open the full-size example of three Research rows with their status icons on the right.'}">
    </a>
    <p>${fr ? 'Cadenas ouvert pour une ligne débloquée, feuille pour une recherche en cours et cadenas fermé pour une ligne verrouillée.'
      : 'Open padlock means unlocked. Document means in progress. Closed padlock means locked.'}</p>
    <p>${fr ? 'Les icônes vanilla et les notifications de déblocage en anglais peuvent aussi être lues, avec des résultats moins fiables.'
      : 'Vanilla icons and English unlock notifications can also be read, with less reliable matches.'}</p>`;
  return collapsible
    ? `<details class="tech-import-guide"><summary>${title}</summary>${content}</details>`
    : `<section class="tech-import-guide" aria-labelledby="tech-screenshot-guide-title"><h4 id="tech-screenshot-guide-title" class="font-semibold">${title}</h4>${content}</section>`;
}

export function techTrackingStatus(active: boolean): string {
  return `<span class="tech-tracking-status" role="status"${active ? '' : ' hidden'}><span aria-hidden="true">✓</span> Tech Tracking activated</span>`;
}
